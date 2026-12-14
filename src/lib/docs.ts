// เอกสารขาย (ฝั่ง server): เลขที่เอกสาร, สถานะ, แปลงข้อมูลเป็น DocView สำหรับแสดง/พิมพ์, ลูกค้า
import "server-only";
import QRCode from "qrcode";
import { Prisma, type Customer, type DocType, type SalesDocument, type ShopSetting } from "../../generated/prisma/client";
import { addrText, calcTotals, docDateTime, fromYmd, promptPayPayload, ymdBkk, type DocTypeT } from "@/lib/doc-calc";
import { applyIssuer, parseIssuer } from "@/lib/doc-issuer";
import { DOC_META, displayStatus, docFootWebOf, docTaglineOf, isPayBoxStyle, isTaglineStyle, type CustSnap, type DocLine, type DocSt, type DocView, type LabelData, type Sender, type ShopHead } from "@/lib/doc-render";
import { formatPhone } from "@/lib/format";
import { customerPhones, formatPhoneEntry } from "@/lib/phones";
import { mediaUrl } from "@/lib/media";
import { customerForOrder, nextCustomerCode as nextCode, type OrderForCustomer } from "@/lib/order-customer";
import { prisma } from "@/lib/prisma";
import { bankLabel, parseBankAccounts } from "@/lib/settings";
import { SHIP_LINE_IMG, isShipSku, shipImgUrl } from "./doc-ship-img";

export type Tx = Prisma.TransactionClient;
export const DOC_TYPES = ["QUOTATION", "INVOICE", "RECEIPT", "CREDIT_NOTE", "DELIVERY"] as const satisfies DocTypeT[];
export const isDocType = (t: string): t is DocTypeT => (DOC_TYPES as readonly string[]).includes(t);
export const PAY_METHODS = ["โอนเงินผ่านธนาคาร", "QR PromptPay", "เงินสด", "เช็ค", "บัตรเครดิต"];
export const DEFAULT_LOGO = "/img/doc-logo.png";
export const UNITS = ["ชิ้น", "อัน", "ชุด", "กล่อง", "ตัว", "ดวง", "เส้น", "เมตร", "ม้วน", "แพ็ค", "งาน"];

export const todayYmd = () => ymdBkk(new Date());
export const ymdOf = (d: Date | null | undefined) => (d ? ymdBkk(d) : "");

/** ค่าเริ่มต้นเงื่อนไขในเอกสาร (เมื่อยังไม่ได้ตั้งในหน้าตั้งค่า) */
export function defaultTerms(s: ShopSetting, type: DocTypeT) {
  if (type === "QUOTATION") return s.termsQuote ?? `ยืนราคา ${s.quoteValidDays} วัน\nจัดส่งภายใน 2–3 วันทำการหลังชำระเงิน\nรับประกันสินค้า 1 ปี`;
  if (type === "INVOICE") return s.termsInvoice ?? "กรุณาชำระภายในวันที่ครบกำหนด\nโอนแล้วแจ้งสลิปทาง LINE พร้อมเลขที่เอกสาร";
  if (type === "DELIVERY") return "กรุณาตรวจสอบสินค้าก่อนลงชื่อรับ\nหากสินค้าชำรุดหรือไม่ครบ แจ้งร้านภายใน 7 วัน";
  return s.termsReceipt ?? "";
}
export const prefixOf = (s: ShopSetting, t: DocTypeT) => (t === "QUOTATION" ? s.prefixQuote : t === "INVOICE" ? s.prefixInvoice : t === "CREDIT_NOTE" ? s.prefixCredit : t === "DELIVERY" ? s.prefixDelivery : s.prefixReceipt);
/** เหตุผลการลดหนี้ที่ใช้บ่อย (เลือกแล้วแก้ต่อได้) */
export const CREDIT_REASONS = ["รับคืนสินค้า", "สินค้าชำรุด/เสียหาย", "ลดราคาหลังการขาย", "คิดราคาผิด (เกินจริง)", "ส่งสินค้าไม่ครบ"];

/**
 * จองเลขที่เอกสาร PREFIX+YYMM-NNNNN ภายใน transaction เดียวกับการออกเอกสาร
 * ตัวนับ DocSequence เพิ่มแบบ atomic (UPDATE … next = next + 1) — ไม่นับจาก MAX, ไม่ใช้ซ้ำ, เอกสารยกเลิกยังถือเลขเดิม
 */
export async function allocDocNo(tx: Tx, type: DocType, issueYmd: string, prefix: string) {
  const period = issueYmd.slice(2, 4) + issueYmd.slice(5, 7);
  for (let guard = 0; guard < 50; guard++) {
    const rows = await tx.$queryRaw<{ n: number }[]>`
      INSERT INTO "DocSequence" ("type", "period", "next") VALUES (${type}::"DocType", ${period}, 2)
      ON CONFLICT ("type", "period") DO UPDATE SET "next" = "DocSequence"."next" + 1
      RETURNING "next" - 1 AS n`;
    const no = `${prefix}${period}-${String(Number(rows[0].n)).padStart(5, "0")}`;
    // กันกรณีเปลี่ยนคำนำหน้าแล้วชนกับเลขเก่า: ข้ามไปเลขถัดไป
    if (!(await tx.salesDocument.findUnique({ where: { docNo: no }, select: { id: true } }))) return no;
  }
  throw new Error("ไม่สามารถจองเลขที่เอกสารได้");
}

/** รหัสลูกค้า 4 หลักถัดไป ("0001") — ตัวจริงอยู่ที่ src/lib/order-customer.ts */
export const nextCustomerCode = (tx: Tx | typeof prisma = prisma) => nextCode(tx);

export function custSnapshot(c: Customer): CustSnap {
  const phones = customerPhones(c).map(formatPhoneEntry);
  const ship = c.shipTo && typeof c.shipTo === "object" && !Array.isArray(c.shipTo) ? (c.shipTo as CustSnap["shipTo"]) : null;
  return {
    code: c.code, kind: c.kind, name: c.name, taxId: c.taxId ?? "", branch: c.branch ?? "", contact: c.contactName ?? "",
    // phone = เบอร์หลัก (เอกสาร/การค้นหาเดิมใช้) · phones = ทุกเบอร์
    phone: phones[0] ?? "", phones, fax: c.fax ? formatPhoneEntry(c.fax) : "", email: c.email ?? "",
    address: { line: c.addressLine, sub: c.subdistrict, dist: c.district, prov: c.province, zip: c.postalCode },
    shipTo: ship?.name ? { ...ship, phone: ship.phone ? formatPhone(ship.phone) : "" } : null,
  };
}
export const asSnap = (v: unknown): CustSnap => (v && typeof v === "object" && !Array.isArray(v) ? (v as CustSnap) : {});

/** เหตุผลที่ลูกค้าไม่ตอบรับใบเสนอราคา (เก็บไว้ดูว่าเสียงานเพราะอะไร) */
export const LOST_REASONS = ["ราคาสูงกว่าคู่แข่ง", "ลูกค้าเลือกร้านอื่น", "งบประมาณไม่พอ / เลื่อนโครงการ", "โครงการยกเลิก", "ลูกค้าไม่ตอบกลับ", "สเปก/สินค้าไม่ตรงความต้องการ", "ระยะเวลาส่งของนานเกินไป", "อื่น ๆ"];

/** ผู้ออกเอกสารของเอกสารต้นทาง → ค่าที่เขียนลงเอกสารใหม่ (ไม่มี = ข้อมูลร้าน) */
export const issuerData = (v: unknown) => { const i = parseIssuer(v); return i ? (i as unknown as Prisma.InputJsonObject) : Prisma.DbNull; };

export function shopHead(s: ShopSetting): ShopHead {
  return {
    name: s.legalName, address: s.addressText, phone: s.phone, line: s.lineId ?? "", email: s.email ?? "", taxId: s.taxId ?? "", branch: s.branch ?? "",
    logo: (s.logoKey && mediaUrl(s.logoKey)) || DEFAULT_LOGO, era: s.dateEra, showSignature: s.showSignature,
    banks: parseBankAccounts(s.bankAccounts).map((b) => ({ code: b.bank, name: bankLabel(b.bank), account: b.account, holder: b.holder })),
    promptpayName: s.promptpayName,
    signature: (s.signatureKey && mediaUrl(s.signatureKey)) || "", stamp: (s.stampKey && mediaUrl(s.stampKey)) || "",
    signerName: s.signerName, signerTitle: s.signerTitle, quotePayInfo: s.quotePayInfo,
    shipImg: shipImgUrl(s.shipLineImg, (k) => mediaUrl(k)),
    tagline: docTaglineOf(s), taglineStyle: isTaglineStyle(s.docTaglineStyle) ? s.docTaglineStyle : "A",
    payBoxStyle: isPayBoxStyle(s.payBoxStyle) ? s.payBoxStyle : "A",
    footWeb: docFootWebOf(s),
  };
}
export const senderOf = (s: ShopSetting): Sender => ({ name: s.legalName, phone: s.phone, address: s.addressText, logo: (s.logoKey && mediaUrl(s.logoKey)) || DEFAULT_LOGO });

export const DOC_INCLUDE = {
  items: { orderBy: { sortOrder: "asc" }, include: { product: { select: { id: true, slug: true, images: true, isActive: true, isService: true, category: { select: { isActive: true } } } } } },
  payments: { orderBy: { paidAt: "asc" }, include: { receipt: { select: { id: true, docNo: true, status: true, isDeposit: true } } } },
  receiptFor: { include: { invoice: { select: { id: true, docNo: true } } } },
  source: { select: { id: true, docNo: true, type: true, status: true, grandSatang: true } },
  derived: { select: { id: true, docNo: true, type: true, status: true, grandSatang: true, isDeposit: true, issueDate: true, paymentMethod: true }, orderBy: { createdAt: "asc" } },
  order: { select: { orderNo: true } },
  customer: { select: { id: true, code: true, name: true } },
} satisfies Prisma.SalesDocumentInclude;
export type FullDoc = Prisma.SalesDocumentGetPayload<{ include: typeof DOC_INCLUDE }>;

export const statusOf = (d: Pick<SalesDocument, "type" | "status" | "validUntil" | "dueDate" | "paidSatang" | "grandSatang"> & { editingAt?: Date | null }, today = todayYmd()): DocSt =>
  displayStatus({ type: d.type, status: d.status, validUntil: ymdOf(d.validUntil), dueDate: ymdOf(d.dueDate), paidSatang: d.paidSatang, grandSatang: d.grandSatang, editing: !!d.editingAt }, today);

export function refLine(d: FullDoc) {
  const out: string[] = [];
  if (d.source?.docNo) out.push(d.type === "QUOTATION" ? `แก้ไขจาก ${d.source.docNo}` : d.type === "CREDIT_NOTE" ? `ใบเสร็จ ${d.source.docNo}` : d.source.docNo);
  if (d.order) out.push(`คำสั่งซื้อ ${d.order.orderNo}`);
  return out.join(", ");
}

/** PromptPay QR พร้อมยอดค้างชำระ (เฉพาะใบแจ้งหนี้ที่ยังค้าง) */
async function invoiceQr(s: ShopSetting, outstanding: number) {
  const pp = String(s.promptpayId ?? "").replace(/\D/g, "");
  if (![10, 13, 15].includes(pp.length) || outstanding <= 0) return null;
  return QRCode.toDataURL(promptPayPayload(pp, outstanding), { errorCorrectionLevel: "M", margin: 1, width: 300 });
}

export async function toView(d: FullDoc, s: ShopSetting): Promise<DocView> {
  const pay = d.type === "RECEIPT" ? d.receiptFor : null;
  return {
    type: d.type, no: d.docNo, status: d.status, issueDate: ymdOf(d.issueDate) || todayYmd(), validUntil: ymdOf(d.validUntil), dueDate: ymdOf(d.dueDate),
    customer: asSnap(d.customerSnapshot),
    items: d.items.map((i) => ({ sku: i.sku ?? "", name: i.name, detail: i.detail ?? "", unit: i.unit, qtyMilli: i.qtyMilli, priceSatang: i.priceSatang, discountSatang: i.discountSatang, img: docItemImg(i, shipImgUrl(s.shipLineImg, (k) => mediaUrl(k))), link: docLineLink(i.product) })),
    discountSatang: d.discountSatang, vatMode: d.vatMode, vatRateBp: d.vatRateBp || s.vatRateBp,
    paymentMethod: d.paymentMethod ?? "", paymentTerms: d.paymentTerms ?? "", carrier: d.carrier ?? "", note: d.note ?? "", ref: refLine(d), voidReason: d.voidReason ?? "",
    paidSatang: d.paidSatang, payRef: pay?.reference ?? "",
    deposits: d.type === "INVOICE" ? d.payments.filter((p) => !p.voided && p.receipt?.isDeposit).map((p) => ({ no: p.receipt?.docNo ?? "", amount: p.amountSatang })) : [],
    deposit: d.type === "RECEIPT" && d.isDeposit,
    wht: pay && !pay.voided && pay.whtSatang > 0 ? { rateBp: pay.whtRateBp, satang: pay.whtSatang, certNo: pay.whtCertNo ?? "" } : null,
    qr: d.type === "INVOICE" && d.status !== "VOID" && d.status !== "DRAFT" ? await invoiceQr(s, d.grandSatang - d.paidSatang) : null,
    printedAt: docDateTime(new Date(), s.dateEra), shop: applyIssuer(shopHead(s), parseIssuer(d.issuer)), signDate: ymdOf(d.signDate),
    credit: d.type === "CREDIT_NOTE" ? { reason: d.creditReason ?? "", original: d.source?.grandSatang ?? 0 } : null,
    signImage: d.signImage, showBank: d.showBank, signBlank: d.signBlank, showTerms: d.showTerms, showPayBox: d.showPayBox,
    revision: d.revision, editing: d.editingAt ? { reason: d.editReason ?? "" } : null,
  };
}

/** ลิงก์ของรายการ (หน้าดูเอกสารคลิกรหัส/ชื่อสินค้าได้) — ค่าส่ง/บริการ/พิมพ์เอง/สินค้าที่ถูกลบ = ไม่มีลิงก์
 *  view = หน้าสินค้าบนเว็บ (เฉพาะสินค้าที่เปิดขายในหมวดที่เปิดอยู่) · edit = หน้าแก้ไขสินค้าหลังบ้าน */
export function docLineLink(p: { id: string; slug: string; isActive: boolean; isService: boolean; category: { isActive: boolean } | null } | null | undefined): DocLine["link"] {
  if (!p || p.isService) return undefined;
  const open = p.isActive && p.category?.isActive !== false;
  return { ...(open ? { view: `/product/${p.slug}` } : {}), edit: `/admin/products/${p.id}`, ...(open ? {} : { off: true }) };
}

/** รูปหน้ารายการ: "" = ไม่แสดง · key ที่เลือกเอง · ไม่ได้เลือก = รูปแรกของสินค้า (ขนาดย่อ) · ค่าส่งไม่มีรูป = รถขนส่ง */
export function docItemImg(i: { image: string | null; sku?: string | null; product?: { images: string[] } | null }, shipImg: string = SHIP_LINE_IMG) {
  if (i.image === "") return "";
  const key = i.image ?? i.product?.images[0];
  if (!key) return i.image == null && isShipSku(i.sku) ? shipImg : "";
  return mediaUrl(key, "sm") ?? "";
}

/** ใบปะหน้าจากเอกสาร (ส่งของที่ ถ้ามี ไม่งั้นที่อยู่ลูกค้า) — ไม่รวมค่าส่ง/ค่าบริการ */
export function docLabel(d: FullDoc, services: Set<string>): LabelData {
  const c = asSnap(d.customerSnapshot), st = c.shipTo, a = st?.address ?? c.address ?? {};
  return {
    ref: d.docNo ?? "", name: (st?.name || c.name) ?? "", phone: (st?.phone || c.phone) ?? "", addr: addrText(a, { noZip: true }), zip: a.zip ?? "", carrier: d.carrier ?? "",
    items: d.items.filter((i) => !/^shipping$/i.test(i.sku ?? "") && !services.has(i.sku ?? "")).map((i) => ({ name: i.name, qtyMilli: i.qtyMilli })),
  };
}

/** where ของแท็บสถานะ (สถานะที่คำนวณจากวันที่ → แปลงเป็นเงื่อนไข SQL) */
export function statusWhere(st: DocSt | "all", today = todayYmd()): Prisma.SalesDocumentWhereInput {
  const t0 = fromYmd(today);
  const notPast = (k: "validUntil" | "dueDate") => ({ OR: [{ [k]: null }, { [k]: { gte: t0 } }] });
  switch (st) {
    case "draft": return { status: "DRAFT" };
    case "void": return { status: "VOID" };
    case "accepted": return { status: "ACCEPTED", editingAt: null };
    case "rejected": return { status: "REJECTED", editingAt: null };
    case "paid": return { status: "PAID" };
    case "issued": return { status: "ISSUED", editingAt: null };
    case "editing": return { status: { in: ["ISSUED", "PARTIAL", "ACCEPTED", "REJECTED"] }, editingAt: { not: null } };
    // ใบส่งของ: รอเซ็นรับ = ออกแล้ว · ส่งมอบแล้ว = ลูกค้าเซ็นรับ (ACCEPTED)
    case "shipping": return { status: "ISSUED" };
    case "delivered": return { status: "ACCEPTED" };
    case "open": return { status: "ISSUED", editingAt: null, ...notPast("validUntil") };
    case "expired": return { status: "ISSUED", editingAt: null, validUntil: { lt: t0 } };
    case "unpaid": return { status: "ISSUED", editingAt: null, ...notPast("dueDate") };
    case "partial": return { status: "PARTIAL", editingAt: null, ...notPast("dueDate") };
    case "overdue": return { status: { in: ["ISSUED", "PARTIAL"] }, editingAt: null, dueDate: { lt: t0 } };
    // ติดตาม: รอตอบรับที่ถึง/เลยวันนัดแล้ว
    case "follow": return { type: "QUOTATION", status: "ISSUED", editingAt: null, followUpAt: { lt: new Date(t0.getTime() + 864e5) } };
    // ใกล้หมดอายุ: รอตอบรับที่ยืนราคาเหลือ 0–7 วัน
    case "expiring": return { type: "QUOTATION", status: "ISSUED", editingAt: null, validUntil: { gte: t0, lt: new Date(t0.getTime() + 8 * 864e5) } };
    default: return {};
  }
}

/** ลูกค้าของคำสั่งซื้อ (ผูกไว้แล้ว / จับคู่ด้วยเบอร์โทร-อีเมล / สร้างใหม่) — ดู src/lib/order-customer.ts */
export const customerFromOrder = (tx: Tx, o: OrderForCustomer) => customerForOrder(tx, o);

/** คำนวณยอดเอกสารใหม่จากรายการ (ไม่เชื่อยอดจากเบราว์เซอร์) */
export function totalsFor(items: { qtyMilli: number; priceSatang: number; discountSatang: number }[], discountSatang: number, vatMode: SalesDocument["vatMode"], vatRateBp: number) {
  const t = calcTotals(items, discountSatang, vatMode, vatRateBp);
  return { subtotalSatang: t.subtotal, discountSatang: t.discount, vatSatang: t.vat, grandSatang: t.grand };
}

export const docPath = (d: { type: DocTypeT; id: string }) => `/admin/docs/${DOC_META[d.type].path}/${d.id}`;

// ---------------------------------------------------------------------------
// แก้ไขใบเสนอราคาที่ออกแล้วด้วยเลขที่เดิม (ไม่สร้างฉบับแก้ไข — ลดเอกสารขยะเมื่อแก้หลายรอบ)
// ได้เฉพาะ "รอตอบรับ" (รวมที่หมดอายุแล้ว) และยังไม่มีเอกสารต่อเนื่อง (ใบแจ้งหนี้/ใบเสร็จ/ใบมัดจำ/ใบส่งของ ที่ยังไม่ยกเลิก)
// ---------------------------------------------------------------------------
/** เอกสารที่สร้างต่อจากใบเสนอราคาแล้วทำให้แก้เลขเดิมไม่ได้ (ฉบับแก้ไขที่ยังเป็นร่างไม่นับ) */
export const LINKED_WHERE: Prisma.SalesDocumentWhereInput = { status: { not: "VOID" }, type: { not: "QUOTATION" } };

/** null = แก้เลขที่เดิมได้ · ข้อความ = เหตุผลที่แก้ไม่ได้ */
/** ทำสำเนาเป็นฉบับร่างใหม่ไม่ได้เพราะอะไร (null = ทำได้) — ใช้ทั้งปุ่มในรายการ หน้าเอกสาร และ server action */
export function copyBlock(d: { type: string; isDeposit?: boolean }): string | null {
  if (d.type === "CREDIT_NOTE") return "ใบลดหนี้ทำสำเนาไม่ได้ — สร้างจากหน้าใบเสร็จรับเงิน";
  if (d.isDeposit) return "ใบเสร็จรับเงินมัดจำทำสำเนาไม่ได้ — รับมัดจำจากหน้าใบเสนอราคา";
  return null;
}

export function quoteEditBlock(q: { type: string; status: string }, linked: number): string | null {
  if (q.type !== "QUOTATION") return "แก้ไขเลขที่เดิมได้เฉพาะใบเสนอราคา";
  if (q.status === "DRAFT") return null;
  if (q.status === "ACCEPTED") return "ลูกค้าตอบรับแล้ว — กด “ยกเลิกใบเสนอราคา” แล้วเลือก “ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม” ก่อน (ออกใหม่แล้วลูกค้าต้องตอบรับอีกครั้ง)";
  if (q.status === "REJECTED") return "ลูกค้าไม่ตอบรับแล้ว — กด “ยกเลิกใบเสนอราคา” แล้วเลือก “ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม” หรือสร้างฉบับแก้ไข";
  if (q.status === "VOID") return "ใบเสนอราคานี้ยกเลิกแล้ว";
  if (q.status !== "ISSUED") return "สถานะนี้แก้ไขไม่ได้";
  if (linked > 0) return "มีเอกสารที่สร้างต่อจากใบเสนอราคานี้แล้ว (ใบแจ้งหนี้/ใบเสร็จ/มัดจำ/ใบส่งของ) — ใช้สร้างฉบับแก้ไขแทน";
  return null;
}

/** ตรวจภายใน transaction (ล็อกแถวกันแก้พร้อมกับการแปลง/รับมัดจำ) */
export async function lockQuoteForEdit(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
  const q = await tx.salesDocument.findUnique({ where: { id }, select: { id: true, type: true, status: true, docNo: true, issueDate: true, grandSatang: true } });
  if (!q) return { q: null, err: "ไม่พบเอกสาร" };
  const linked = await tx.salesDocument.count({ where: { sourceId: id, ...LINKED_WHERE } });
  return { q, err: q.status === "DRAFT" ? "ใบนี้ยังเป็นฉบับร่าง" : quoteEditBlock(q, linked) };
}
