"use server";
// เอกสารขาย: บันทึก/ออกเอกสาร, ตอบรับ/ไม่ตอบรับ, แปลง QT→IV, ฉบับแก้ไข, รับชำระ→ออกใบเสร็จอัตโนมัติ, ยกเลิก, ออกจากคำสั่งซื้อเว็บ
// ยอดเงินคำนวณใหม่ที่ server ทุกครั้ง · เลขที่เอกสารจองใน transaction · ทุกการเปลี่ยนแปลงเก็บ event + บันทึกการใช้งาน
import { PAID_STATES } from "@/lib/order-status";
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import type { DocEventType, DocStatus, Prisma, VatMode } from "../../../../../generated/prisma/client";
import { ISSUER_MAX, issuerError, issuerKey, parseIssuer, parseSavedIssuers, type Issuer, type SavedIssuer } from "@/lib/doc-issuer";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { moveStock } from "@/lib/stock";
import { requireAdmin } from "@/lib/auth";
import { fromYmd, money, ymdBkk, type DocTypeT } from "@/lib/doc-calc";
import { DOC_META } from "@/lib/doc-render";
import { LINKED_WHERE, LOST_REASONS, issuerData, copyBlock, lockQuoteForEdit, custSnapshot, customerFromOrder, defaultTerms, docPath, isDocType, todayYmd, totalsFor, ymdOf, type Tx } from "@/lib/docs";
import { DocUserError, issueDocTx, recordDepositTx, recordInvoicePaymentTx } from "@/lib/doc-payments";
import { customerForTaxInvoice, parseTaxInvoice } from "@/lib/admin-orders";
import { formatPhone, isValidThaiTaxId } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { WORK_META, WORK_NOTE_MAX, parseWorkState, workEventNote } from "@/lib/doc-work";
import { getSettings } from "@/lib/settings";
import { afterOrderPaid, type ConfirmResult } from "@/lib/order-confirm";
import { whtError } from "@/lib/wht";
import { QT_LINKED_BLOCK, canReopenType, invoiceAmountError, invoiceStatusAfter, makeSnapshot, reopenAmountError, reopenBlock } from "@/lib/doc-reopen";

/** ชื่อรายการ: หลายบรรทัดได้ — ตัดช่องว่างซ้ำในแต่ละบรรทัด ไม่เก็บบรรทัดว่าง สูงสุด 5 บรรทัด / 250 ตัวอักษร */
const normLineName = (v: unknown) =>
  String(v ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim()).filter(Boolean).slice(0, 5).join("\n").slice(0, 250).trim();

export type DocState = { error?: string; fields?: string[]; ok?: string };
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
const isInt = (n: unknown, min: number, max: number) => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
const MAX_SAT = 100_000_000_00; // 100 ล้านบาท

const QT_EDITING = "ใบเสนอราคานี้กำลังแก้ไข (ยกเลิกเพื่อแก้ไข) — กด “ออกใบเสนอราคาอีกครั้ง” ก่อน";
async function event(tx: Tx, documentId: string, type: DocEventType, adminId: string, note?: string) {
  await tx.salesDocumentEvent.create({ data: { documentId, type, adminId, note: note?.slice(0, 500) } });
}

// ---------------------------------------------------------------------------
// บันทึกจากตัวแก้ไข (ฉบับร่างเท่านั้น) + ออกเอกสาร
// ---------------------------------------------------------------------------
type Payload = {
  id?: string; type: DocTypeT; customerId: string; issueDate: string; validUntil: string; dueDate: string;
  items: { productId?: string | null; sku: string; name: string; detail: string; unit: string; qtyMilli: number; priceSatang: number; discountSatang: number; image?: string | null }[];
  signDate?: string;
  /** ใส่ลายเซ็น/ตราอิเล็กทรอนิกส์ · แสดงเลขบัญชี (ใบเสนอราคา) — ไม่ส่ง = true */
  signImage?: boolean; showBank?: boolean;
  discountSatang: number; vatMode: VatMode; paymentMethod: string; paymentTerms: string; carrier: string; note: string; internalNote: string;
  sourceId?: string | null; orderId?: string | null;
  creditReason?: string;
  /** ผู้ออกเอกสาร (null/ไม่ส่ง = ข้อมูลร้าน) · saveIssuer = บันทึกไว้ในรายชื่อใช้ครั้งหน้า */
  issuer?: unknown; saveIssuer?: boolean;
};

/** รูปหน้ารายการจากตัวแก้ไข: null = ใช้รูปสินค้า · "" = ไม่แสดง · key ของรูปที่อัปโหลดในร้านเท่านั้น */
const docImage = (v: unknown): string | null => (v === "" ? "" : typeof v === "string" && /^products\/[\w/.-]+\.webp$/.test(v) && !v.includes("..") ? v : null);

/** แก้วันที่ในช่องลงนามฝั่งร้าน (ใช้ได้ทั้งฉบับร่างและเอกสารที่ออกแล้ว — ไม่กระทบยอด/เลขที่) */
export async function setSignDate(f: FormData) {
  const admin = await requireAdmin();
  const id = String(f.get("id") ?? "").slice(0, 40);
  const ymd = String(f.get("signDate") ?? "");
  // signMode: sign = ลายเซ็น/ชื่อ/วันที่ฝั่งร้าน · blank = เว้นว่างให้เซ็นด้วยมือภายหลัง (ไม่ส่ง = คงเดิม)
  const mode = String(f.get("signMode") ?? "");
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { id: true, type: true, docNo: true, issueDate: true, signBlank: true } });
  if (!d) return;
  const v = ymdRe.test(ymd) ? fromYmd(ymd) : null;
  const signBlank = mode === "blank" ? true : mode === "sign" ? false : d.signBlank;
  await prisma.salesDocument.update({ where: { id }, data: { signDate: v && ymd !== ymdOf(d.issueDate) ? v : null, signBlank, ...(mode === "sign" ? { signImage: true } : {}) } });
  await logAdmin(admin.id, "DOC", `ช่องลงนาม ${d.docNo ?? "ฉบับร่าง"}: ${signBlank ? "เว้นว่างไว้เซ็นภายหลัง" : `ลายเซ็น/ชื่อ วันที่ ${ymd || "ตามวันที่เอกสาร"}`}`);
  refresh();
}

/** ใบแจ้งหนี้: แสดง/ซ่อน เงื่อนไขการชำระเงิน และกล่องช่องทางชำระเงิน (QR + บัญชี) บนเอกสาร — ไม่กระทบยอด/เลขที่ */
export async function setInvoiceBoxes(f: FormData) {
  const admin = await requireAdmin();
  const id = String(f.get("id") ?? "").slice(0, 40);
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { id: true, type: true, docNo: true, showTerms: true, showPayBox: true } });
  if (!d || d.type !== "INVOICE") return;
  const pick = (k: string, cur: boolean) => (f.get(k) === "show" ? true : f.get(k) === "hide" ? false : cur);
  const showTerms = pick("showTerms", d.showTerms), showPayBox = pick("showPayBox", d.showPayBox);
  await prisma.salesDocument.update({ where: { id }, data: { showTerms, showPayBox } });
  if (showTerms !== d.showTerms || showPayBox !== d.showPayBox)
    await logAdmin(admin.id, "DOC", `ใบแจ้งหนี้ ${d.docNo ?? "ฉบับร่าง"}: เงื่อนไขการชำระเงิน ${showTerms ? "แสดง" : "ซ่อน"} · ช่องทางชำระเงิน ${showPayBox ? "แสดง" : "ซ่อน"}`, {
      diff: { showTerms: [d.showTerms, showTerms], showPayBox: [d.showPayBox, showPayBox] },
    });
  refresh();
}

export async function saveDoc(_prev: DocState, f: FormData): Promise<DocState> {
  const admin = await requireAdmin();
  let p: Payload;
  try {
    p = JSON.parse(String(f.get("payload") ?? ""));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const intent = String(f.get("intent") ?? "save");
  const issue = intent === "issue";
  // update = แก้ใบเสนอราคาที่ออกแล้ว (เลขที่เดิม) · overwrite = นำฉบับร่างแก้ไขไปบันทึกทับใบเดิม (เลขที่เดิม) แล้วลบฉบับร่าง
  const inPlace = intent === "update" || intent === "overwrite";
  // RECEIPT/INVOICE: เฉพาะใบที่ "ยกเลิกเพื่อแก้ไข" ไว้ (editingAt) — ตรวจซ้ำใน transaction
  if (inPlace && (!p?.id || !(p.type === "QUOTATION" || (canReopenType(p.type) && intent === "update")))) return { error: "แก้ไขเลขที่เดิมได้เฉพาะใบเสนอราคา และใบเสร็จ/ใบแจ้งหนี้ที่ยกเลิกเพื่อแก้ไข" };
  if (!p || !isDocType(String(p.type))) return { error: "ชนิดเอกสารไม่ถูกต้อง" };
  if (p.type === "CREDIT_NOTE" && !p.id) return { error: "ใบลดหนี้สร้างจากหน้าใบเสร็จรับเงิน (ปุ่ม \"ออกใบลดหนี้ / คืนเงิน\")" };
  const s = await getSettings();
  const bad: string[] = [];
  const msgs: string[] = [];

  const customer = p.customerId ? await prisma.customer.findUnique({ where: { id: String(p.customerId) } }) : null;
  if (!customer) { bad.push("customer"); msgs.push("กรุณาเลือกลูกค้า"); }
  if (!Array.isArray(p.items) || !p.items.length) { bad.push("items"); msgs.push("ต้องมีรายการอย่างน้อย 1 รายการ"); }
  const items = (Array.isArray(p.items) ? p.items : []).slice(0, 300).map((it, i) => {
    const name = normLineName(it.name);
    const ok = name && isInt(it.qtyMilli, 1, 1_000_000_000) && isInt(it.priceSatang, 0, MAX_SAT) && isInt(it.discountSatang, 0, MAX_SAT) &&
      it.discountSatang <= Math.round((it.qtyMilli * it.priceSatang) / 1000);
    if (!ok) bad.push(`line${i}`);
    return {
      sortOrder: i + 1, productId: it.productId ? String(it.productId) : null, sku: String(it.sku ?? "").trim().slice(0, 60) || null, name,
      detail: String(it.detail ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 1000) || null, unit: String(it.unit ?? "").trim().slice(0, 20) || "ชิ้น",
      qtyMilli: Number(it.qtyMilli) || 0, priceSatang: Number(it.priceSatang) || 0, discountSatang: Number(it.discountSatang) || 0,
      image: docImage(it.image),
    };
  });
  if (bad.some((b) => b.startsWith("line"))) msgs.push("ตรวจรายการที่มีกรอบสีแดง: ต้องมีชื่อ จำนวนมากกว่า 0 ราคาไม่ติดลบ และส่วนลดไม่เกินราคารวม");
  // productId ที่ส่งมาต้องมีอยู่จริง
  const pids = items.map((i) => i.productId).filter((x): x is string => !!x);
  if (pids.length) {
    const found = new Set((await prisma.product.findMany({ where: { id: { in: pids } }, select: { id: true } })).map((x) => x.id));
    items.forEach((i) => { if (i.productId && !found.has(i.productId)) i.productId = null; });
  }
  const issueYmd = ymdRe.test(p.issueDate) ? p.issueDate : todayYmd();
  const validUntil = p.type === "QUOTATION" && ymdRe.test(p.validUntil) ? p.validUntil : "";
  const dueDate = p.type === "INVOICE" && ymdRe.test(p.dueDate) ? p.dueDate : "";
  if (validUntil && validUntil < issueYmd) { bad.push("validUntil"); msgs.push("วันยืนราคาต้องไม่ก่อนวันที่เอกสาร"); }
  if (dueDate && dueDate < issueYmd) { bad.push("dueDate"); msgs.push("วันครบกำหนดต้องไม่ก่อนวันที่เอกสาร"); }
  const vatMode: VatMode = s.vatEnabled && ["EXCLUSIVE", "INCLUSIVE", "NONE"].includes(p.vatMode) ? p.vatMode : "NONE";
  const creditReason = p.type === "CREDIT_NOTE" ? String(p.creditReason ?? "").trim().slice(0, 300) : "";
  const issuer = parseIssuer(p.issuer);
  const issuerBad = issuer ? issuerError(issuer, isValidThaiTaxId) : null;
  if (issuerBad) { bad.push(issuerBad.field); msgs.push(issuerBad.msg); }
  if (p.type === "CREDIT_NOTE" && issue && creditReason.length < 3) { bad.push("creditReason"); msgs.push("กรุณาระบุเหตุผลการลดหนี้"); }
  if (vatMode !== "NONE" && (p.type === "RECEIPT" || p.type === "CREDIT_NOTE") && customer?.kind === "COMPANY" && !(customer.taxId && isValidThaiTaxId(customer.taxId))) {
    bad.push("customer");
    msgs.push("ใบกำกับภาษีของนิติบุคคลต้องมีเลขประจำตัวผู้เสียภาษีของลูกค้า — แก้ไขข้อมูลลูกค้าก่อน");
  }
  const discount = isInt(p.discountSatang, 0, MAX_SAT) ? p.discountSatang : -1;
  if (discount < 0) { bad.push("discount"); msgs.push("ส่วนลดท้ายบิลไม่ถูกต้อง"); }
  const totals = totalsFor(items, Math.max(0, discount), vatMode, s.vatRateBp);
  if (discount > totals.subtotalSatang + totals.discountSatang) { bad.push("discount"); msgs.push("ส่วนลดท้ายบิลมากกว่ายอดรวม"); }
  if (issue && p.type !== "QUOTATION" && totals.grandSatang <= 0) { bad.push("items"); msgs.push("ยอดรวมต้องมากกว่า 0 บาท"); }
  if (bad.length) return { error: msgs.join(" · ") || "กรุณาตรวจข้อมูล", fields: bad };

  const signYmd = typeof p.signDate === "string" && ymdRe.test(p.signDate) ? p.signDate : "";
  const data = {
    customerId: customer!.id, customerSnapshot: custSnapshot(customer!),
    issueDate: fromYmd(issueYmd), signDate: signYmd && signYmd !== issueYmd ? fromYmd(signYmd) : null, validUntil: validUntil ? fromYmd(validUntil) : null, dueDate: dueDate ? fromYmd(dueDate) : null,
    ...totals, vatMode, vatRateBp: vatMode === "NONE" ? 0 : s.vatRateBp,
    paymentMethod: String(p.paymentMethod ?? "").trim().slice(0, 60) || null, paymentTerms: String(p.paymentTerms ?? "").trim().slice(0, 2000) || null,
    carrier: String(p.carrier ?? "").trim().slice(0, 60) || null, note: String(p.note ?? "").trim().slice(0, 2000) || null,
    internalNote: String(p.internalNote ?? "").trim().slice(0, 2000) || null,
    ...(p.type === "CREDIT_NOTE" ? { creditReason: creditReason || null } : {}),
    signImage: p.signImage !== false, showBank: p.showBank !== false,
    issuer: issuerData(issuer),
  };

  let id = p.id ? String(p.id) : "";
  let docNo: string | null = null;
  let edited: { no: string; before: number; rev?: number } | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      if (inPlace && p.type === "RECEIPT") {
        edited = await reissueReceiptTx(tx, id, admin.id, { data, items, issueYmd, grand: totals.grandSatang });
        return;
      }
      if (inPlace && p.type === "INVOICE") {
        edited = await reissueInvoiceTx(tx, id, admin.id, { data, items, issueYmd, grand: totals.grandSatang });
        return;
      }
      // ใบเสนอราคาที่ "ยกเลิกเพื่อแก้ไข" ไว้ → ออกใหม่เลขที่เดิม (revision + 1) · ไม่ได้เปิดแก้ = แก้เลขที่เดิมแบบเดิม (ด้านล่าง)
      if (inPlace && p.type === "QUOTATION" && intent === "update" && (await tx.salesDocument.findUnique({ where: { id }, select: { editingAt: true } }))?.editingAt) {
        edited = await reissueQuoteTx(tx, id, admin.id, { data, items, issueYmd, grand: totals.grandSatang });
        return;
      }
      if (inPlace) {
        const cur = await tx.salesDocument.findUnique({ where: { id }, select: { id: true, type: true, status: true, sourceId: true } });
        if (!cur || cur.type !== "QUOTATION") throw new UserError("ไม่พบเอกสาร");
        if (intent === "overwrite" && (cur.status !== "DRAFT" || !cur.sourceId)) throw new UserError("ฉบับร่างนี้ไม่ได้แก้ไขจากใบเสนอราคาเดิม — ใช้ “บันทึกและออกเอกสาร”");
        const targetId = intent === "overwrite" ? cur.sourceId! : cur.id;
        const { q, err } = await lockQuoteForEdit(tx, targetId);
        if (!q || err) throw new UserError(err ?? "ไม่พบเอกสาร");
        // เลขที่มีเดือนที่ออก (QT2611-…) → วันที่เอกสารต้องอยู่ในเดือนเดิม
        const ym = ymdOf(q.issueDate).slice(0, 7);
        if (ym && issueYmd.slice(0, 7) !== ym) throw new UserError(`วันที่เอกสารต้องอยู่ในเดือนเดียวกับเลขที่ ${q.docNo} (${ym.slice(5)}/${ym.slice(0, 4)}) — ถ้าต้องการวันที่ใหม่ ให้สร้างฉบับแก้ไข`);
        await tx.salesDocument.update({ where: { id: targetId }, data });
        await tx.salesDocumentItem.deleteMany({ where: { documentId: targetId } });
        await tx.salesDocumentItem.createMany({ data: items.map((i) => ({ ...i, documentId: targetId })) });
        if (intent === "overwrite") await tx.salesDocument.delete({ where: { id: cur.id } });
        await event(tx, targetId, "EDITED", admin.id, `แก้ไขเลขที่เดิม${intent === "overwrite" ? " (จากฉบับร่างแก้ไข)" : ""} · ยอด ฿${money(q.grandSatang)} → ฿${money(totals.grandSatang)}`);
        id = targetId;
        edited = { no: q.docNo ?? "", before: q.grandSatang };
        return;
      }
      if (id) {
        const cur = await tx.salesDocument.findUnique({ where: { id } });
        if (!cur || cur.type !== p.type) throw new UserError("ไม่พบเอกสาร");
        if (cur.status !== "DRAFT") throw new UserError(cur.type === "QUOTATION" ? "เอกสารนี้ออกแล้ว — ใช้ปุ่ม “บันทึกเอกสาร” เพื่อแก้ไขเลขที่เดิม" : "เอกสารนี้ออกแล้ว แก้ไขไม่ได้ — ยกเลิกแล้วออกใหม่");
        await tx.salesDocument.update({ where: { id }, data });
        await tx.salesDocumentItem.deleteMany({ where: { documentId: id } });
      } else {
        // แหล่งที่มา (QT ฉบับเดิม / QT ที่แปลง / คำสั่งซื้อ) ส่งมาจากตัวแก้ไขของเอกสารใหม่เท่านั้น
        const source = p.sourceId ? await tx.salesDocument.findUnique({ where: { id: String(p.sourceId) }, select: { id: true } }) : null;
        const order = p.orderId ? await tx.order.findUnique({ where: { id: String(p.orderId) }, select: { id: true } }) : null;
        const created = await tx.salesDocument.create({ data: { ...data, type: p.type, status: "DRAFT", sourceId: source?.id ?? null, orderId: order?.id ?? null } });
        id = created.id;
        await event(tx, id, "CREATED", admin.id, "สร้างฉบับร่าง");
      }
      await tx.salesDocumentItem.createMany({ data: items.map((i) => ({ ...i, documentId: id })) });
      if (issue) docNo = await issueInTx(tx, id, admin.id, s);
    });
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  if (issuer && p.saveIssuer) await rememberIssuer(issuer);
  if (edited) {
    const e = edited as { no: string; before: number; rev?: number };
    await logAdmin(admin.id, "DOC", e.rev !== undefined
      ? `ออก${DOC_META[p.type].th.split(" /")[0]} ${e.no} อีกครั้ง (เลขที่เดิม · แก้ไขครั้งที่ ${e.rev ?? 1}) · ${customer!.name} · ฿${money(e.before)} → ฿${money(totals.grandSatang)}`
      : `แก้ไข${DOC_META[p.type].th} ${e.no} (เลขที่เดิม) · ${customer!.name} · ฿${money(e.before)} → ฿${money(totals.grandSatang)}`);
    redirect(`${docPath({ type: p.type, id })}?edited=1`);
  }
  await logAdmin(admin.id, "DOC", docNo ? `ออก${DOC_META[p.type].th} ${docNo} · ${customer!.name} · ฿${money(totals.grandSatang)}` : `บันทึกฉบับร่าง${DOC_META[p.type].th} · ${customer!.name}`);
  redirect(`${docPath({ type: p.type, id })}?${docNo ? "issued=1" : "saved=1"}`);
}

class UserError extends Error {}

/** เพิ่มผู้ออกเอกสารลงรายชื่อที่บันทึกไว้ (ข้อมูลซ้ำ = ไม่เพิ่ม · เต็ม = ตัดอันเก่าสุด) */
async function rememberIssuer(i: Issuer) {
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { docIssuers: true } });
  const list = parseSavedIssuers(s?.docIssuers);
  if (list.some((x) => issuerKey(x) === issuerKey(i))) return;
  const next = [...list, { ...i, id: `i${Date.now().toString(36)}` }].slice(-ISSUER_MAX);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { docIssuers: next as unknown as Prisma.InputJsonArray } });
}

/** ลบผู้ออกเอกสารออกจากรายชื่อ (เอกสารที่ใช้ไปแล้วไม่เปลี่ยน เพราะเก็บเป็นสำเนา) */
export async function deleteDocIssuer(id: string): Promise<{ ok: boolean; list: SavedIssuer[] }> {
  const admin = await requireAdmin();
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { docIssuers: true } });
  const list = parseSavedIssuers(s?.docIssuers);
  const gone = list.find((x) => x.id === id);
  if (!gone) return { ok: false, list };
  const next = list.filter((x) => x.id !== id);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { docIssuers: next as unknown as Prisma.InputJsonArray } });
  await logAdmin(admin.id, "SETTINGS", `ลบผู้ออกเอกสาร "${gone.name}" ออกจากรายชื่อ`);
  return { ok: true, list: next };
}

/** ออกเลขที่ + เปลี่ยนสถานะ (เรียกภายใน transaction) — ตัวจริงอยู่ที่ src/lib/doc-payments.ts (ใช้ร่วมกับการอนุมัติสลิปใบแจ้งหนี้) */
async function issueInTx(tx: Tx, id: string, adminId: string, s: Awaited<ReturnType<typeof getSettings>>) {
  try {
    return await issueDocTx(tx, id, adminId, s);
  } catch (e) {
    if (e instanceof DocUserError) throw new UserError(e.message);
    throw e;
  }
}

export async function issueDoc(f: FormData) {
  const admin = await requireAdmin();
  const s = await getSettings();
  const id = str(f, "id", 40);
  let no = "";
  let err = "";
  try {
    no = await prisma.$transaction((tx) => issueInTx(tx, id, admin.id, s));
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    err = e.message;
  }
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { id: true, type: true } });
  if (!d) redirect("/admin/docs/QUOTATION");
  if (no) await logAdmin(admin.id, "DOC", `ออก${DOC_META[d.type].th} ${no}`);
  redirect(`${docPath(d)}?${no ? "issued=1" : `err=${encodeURIComponent(err)}`}`);
}

// ---------------------------------------------------------------------------
// ใบเสนอราคา
// ---------------------------------------------------------------------------
async function setQuoteStatus(f: FormData, to: DocStatus, label: string, ev: DocEventType) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  // ระหว่าง "ยกเลิกเพื่อแก้ไข" เปลี่ยนสถานะไม่ได้ (ต้องออกใหม่ก่อน)
  const r = await prisma.salesDocument.updateMany({ where: { id, type: "QUOTATION", status: { in: ["ISSUED", "ACCEPTED", "REJECTED"] }, editingAt: null }, data: { status: to } });
  if (r.count) {
    const d = await prisma.salesDocument.findUniqueOrThrow({ where: { id } });
    await prisma.salesDocumentEvent.create({ data: { documentId: id, type: ev, adminId: admin.id, note: label } });
    await logAdmin(admin.id, "DOC", `${d.docNo} ${label}`);
  }
  refresh();
}
export async function acceptQuote(f: FormData) { await setQuoteStatus(f, "ACCEPTED", "ลูกค้าตอบรับ", "ACCEPTED"); }
/** ลูกค้าไม่ตอบรับ + เหตุผล (เลือกจากรายการ หรือพิมพ์เพิ่ม) — ใช้ดูว่าเสียงานเพราะอะไร */
export async function rejectQuote(f: FormData) {
  const pick = str(f, "reason", 60);
  const more = str(f, "reasonNote", 200);
  const reason = [LOST_REASONS.includes(pick) ? pick : "", more].filter(Boolean).join(" — ").slice(0, 240);
  await setQuoteStatus(f, "REJECTED", reason ? `ลูกค้าไม่ตอบรับ: ${reason}` : "ลูกค้าไม่ตอบรับ", "REJECTED");
  await prisma.salesDocument.updateMany({ where: { id: str(f, "id", 40), type: "QUOTATION", status: "REJECTED" }, data: { lostReason: reason || null, followUpAt: null } });
}
export async function reopenQuote(f: FormData) {
  await setQuoteStatus(f, "ISSUED", "กลับเป็นรอตอบรับ", "NOTE");
  await prisma.salesDocument.updateMany({ where: { id: str(f, "id", 40), type: "QUOTATION", status: "ISSUED" }, data: { lostReason: null } });
}

/** ตั้งวันนัดติดตาม (ใบเสนอราคาที่รอตอบรับ): days = +n วันจากวันนี้ · date = วันที่เลือก · clear = ล้าง · note = บันทึกการคุยกับลูกค้า (ไม่บังคับ) */
export async function setFollowUp(f: FormData) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const days = Number(str(f, "days", 4));
  const date = str(f, "date", 10);
  const note = str(f, "note", 500);
  const clear = str(f, "clear", 2) === "1";
  const ymdOk = /^\d{4}-\d{2}-\d{2}$/;
  const target = clear ? null : Number.isInteger(days) && days >= 0 && days <= 365 && str(f, "days", 4) !== "" ? ymdBkk(new Date(fromYmd(todayYmd()).getTime() + days * 864e5)) : ymdOk.test(date) && date >= todayYmd() ? date : undefined;
  if (target === undefined && !note) return;
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { type: true, status: true, docNo: true } });
  if (!d || d.type !== "QUOTATION" || d.status !== "ISSUED") return;
  if (target !== undefined) await prisma.salesDocument.update({ where: { id }, data: { followUpAt: target ? fromYmd(target) : null } });
  const when = target ? `นัดติดตาม ${target.split("-").reverse().join("/")}` : target === null ? "ยกเลิกนัดติดตาม" : "";
  await prisma.salesDocumentEvent.create({
    data: { documentId: id, type: target !== undefined ? "FOLLOW_UP" : "NOTE", adminId: admin.id, note: [when, note].filter(Boolean).join(" · ").slice(0, 600) },
  });
  await logAdmin(admin.id, "DOC", `${d.docNo} ${[when, note && "บันทึกการติดตาม"].filter(Boolean).join(" · ")}`);
  refresh();
}

/** สร้างเอกสารใหม่ (ฉบับร่าง) โดยคัดลอกรายการจากเอกสารเดิม */
async function copyToDraft(srcId: string, type: DocTypeT, adminId: string, link: { sourceId?: string; orderId?: string | null }, note: string) {
  const s = await getSettings();
  const src = await prisma.salesDocument.findUniqueOrThrow({ where: { id: srcId }, include: { items: { orderBy: { sortOrder: "asc" } }, customer: true } });
  const today = todayYmd();
  const days = type === "QUOTATION" ? s.quoteValidDays : type === "INVOICE" ? s.invoiceDueDays : 0;
  const plus = (n: number) => ymdBkk(new Date(fromYmd(today).getTime() + n * 864e5));
  const vatMode = s.vatEnabled ? src.vatMode : "NONE";
  const items = src.items.map(({ productId, sku, name, detail, unit, qtyMilli, priceSatang, discountSatang, sortOrder, image }) => ({ productId, sku, name, detail, unit, qtyMilli, priceSatang, discountSatang, sortOrder, image }));
  const doc = await prisma.$transaction(async (tx) => {
    const d = await tx.salesDocument.create({
      data: {
        type, status: "DRAFT", customerId: src.customerId, customerSnapshot: src.customer ? custSnapshot(src.customer) : (src.customerSnapshot ?? {}),
        issueDate: fromYmd(today), validUntil: type === "QUOTATION" ? fromYmd(plus(days)) : null, dueDate: type === "INVOICE" ? fromYmd(plus(days)) : null,
        ...totalsFor(items, src.discountSatang, vatMode, s.vatRateBp), vatMode, vatRateBp: vatMode === "NONE" ? 0 : s.vatRateBp,
        paymentMethod: src.paymentMethod, paymentTerms: type === src.type ? src.paymentTerms : defaultTerms(s, type) || null, carrier: src.carrier, note: src.note,
        internalNote: src.internalNote, sourceId: link.sourceId ?? null, orderId: link.orderId ?? null,
        signImage: src.signImage, showBank: src.showBank, signBlank: src.signBlank, showTerms: src.showTerms, showPayBox: src.showPayBox, issuer: issuerData(src.issuer),
        items: { create: items },
      },
    });
    await event(tx, d.id, "CREATED", adminId, note);
    return d;
  });
  return doc;
}

export async function convertQuote(f: FormData) {
  const admin = await requireAdmin();
  const q = await prisma.salesDocument.findUnique({ where: { id: str(f, "id", 40) }, include: { derived: { where: { type: { in: ["INVOICE", "RECEIPT"] }, status: { not: "VOID" }, isDeposit: false } } } });
  if (!q || q.type !== "QUOTATION" || !["ISSUED", "ACCEPTED"].includes(q.status)) redirect("/admin/docs/QUOTATION");
  if (q.editingAt) redirect(`${docPath(q)}?err=${encodeURIComponent(QT_EDITING)}`);
  if (q.derived[0]) redirect(`${docPath(q.derived[0])}?exists=1`);
  const iv = await copyToDraft(q.id, "INVOICE", admin.id, { sourceId: q.id, orderId: q.orderId }, `แปลงจาก ${q.docNo}`);
  await prisma.$transaction([
    prisma.salesDocument.update({ where: { id: q.id }, data: { status: "ACCEPTED" } }),
    prisma.salesDocumentEvent.create({ data: { documentId: q.id, type: "CONVERTED", adminId: admin.id, note: "แปลงเป็นใบแจ้งหนี้ (ฉบับร่าง)" } }),
  ]);
  await logAdmin(admin.id, "DOC", `แปลง ${q.docNo} เป็นใบแจ้งหนี้`);
  redirect(`${docPath(iv)}/edit`);
}

/**
 * แปลงใบเสนอราคาเป็นใบเสร็จรับเงินโดยตรง (ลูกค้าจ่ายเต็มจำนวนแล้ว เช่น ขายเงินสด/โอนก่อนส่ง — ไม่ต้องผ่านใบแจ้งหนี้)
 * คัดลอกรายการ/ส่วนลด/VAT · วันที่ใบเสร็จ = วันที่รับเงิน · ออกเลขที่ทันที หรือเก็บเป็นฉบับร่างให้ตรวจก่อน
 * กันซ้ำ: ใบเสนอราคาที่มีใบแจ้งหนี้/ใบเสร็จ (ยังไม่ยกเลิก) อยู่แล้วแปลงซ้ำไม่ได้
 */
export async function convertQuoteToReceipt(_prev: DocState, f: FormData): Promise<DocState> {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const issue = f.get("intent") !== "draft";
  const paidYmd = str(f, "paidDate", 10);
  const method = str(f, "method", 60);
  const reference = str(f, "reference", 120);
  const s = await getSettings();
  if (!ymdRe.test(paidYmd) || paidYmd > todayYmd()) return { error: "วันที่รับเงินไม่ถูกต้อง (ห้ามเป็นวันในอนาคต)", fields: ["paidDate"] };
  if (!method) return { error: "กรุณาเลือกวิธีชำระเงิน", fields: ["method"] };
  let rc: { id: string; type: DocTypeT } | null = null;
  let no: string | null = null;
  let qNo = "";
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
      const q = await tx.salesDocument.findUnique({
        where: { id },
        include: { items: { orderBy: { sortOrder: "asc" } }, customer: true, derived: { where: { type: { in: ["INVOICE", "RECEIPT"] }, status: { not: "VOID" } }, select: { docNo: true, type: true, isDeposit: true } } },
      });
      if (!q || q.type !== "QUOTATION") throw new UserError("ไม่พบใบเสนอราคา");
      if (!["ISSUED", "ACCEPTED"].includes(q.status)) throw new UserError("แปลงได้เฉพาะใบเสนอราคาที่ออกแล้ว (รอตอบรับ/ตอบรับแล้ว)");
      if (q.editingAt) throw new UserError(QT_EDITING);
      if (q.derived.some((x) => x.isDeposit)) throw new UserError("ใบเสนอราคานี้รับเงินมัดจำแล้ว — แปลงเป็นใบแจ้งหนี้เพื่อหักเงินมัดจำ แล้วบันทึกรับชำระส่วนที่เหลือ");
      const done = q.derived[0];
      if (done) throw new UserError(`ใบเสนอราคานี้แปลงเป็น${DOC_META[done.type].th.split(" /")[0]} ${done.docNo ?? "(ฉบับร่าง)"} แล้ว`);
      if (paidYmd < ymdOf(q.issueDate)) throw new UserError("วันที่รับเงินต้องไม่ก่อนวันที่ใบเสนอราคา");
      if (!q.customerId || !q.items.length) throw new UserError("ใบเสนอราคาต้องมีลูกค้าและรายการ");
      const vatMode = s.vatEnabled ? q.vatMode : "NONE";
      // ใบกำกับภาษีของนิติบุคคลต้องมีเลขผู้เสียภาษีที่ถูกต้อง (ออกทันทีเท่านั้น — ฉบับร่างแก้ลูกค้าก่อนออกได้)
      if (issue && vatMode !== "NONE" && q.customer?.kind === "COMPANY" && !(q.customer.taxId && isValidThaiTaxId(q.customer.taxId)))
        throw new UserError("ใบกำกับภาษีของนิติบุคคลต้องมีเลขประจำตัวผู้เสียภาษีของลูกค้า — แก้ข้อมูลลูกค้า หรือเลือก \"สร้างฉบับร่าง\" ก่อน");
      const items = q.items.map(({ productId, sku, name, detail, unit, qtyMilli, priceSatang, discountSatang, sortOrder, image }) => ({ productId, sku, name, detail, unit, qtyMilli, priceSatang, discountSatang, sortOrder, image }));
      const d = await tx.salesDocument.create({
        data: {
          type: "RECEIPT", status: "DRAFT", customerId: q.customerId, customerSnapshot: q.customer ? custSnapshot(q.customer) : (q.customerSnapshot ?? {}),
          issueDate: fromYmd(paidYmd), ...totalsFor(items, q.discountSatang, vatMode, s.vatRateBp), vatMode, vatRateBp: vatMode === "NONE" ? 0 : s.vatRateBp,
          paymentMethod: method, paymentTerms: defaultTerms(s, "RECEIPT") || null, carrier: q.carrier,
          note: reference ? `อ้างอิงการชำระเงิน: ${reference}` : null, internalNote: q.internalNote, sourceId: q.id, orderId: q.orderId, issuer: issuerData(q.issuer),
          items: { create: items },
        },
      });
      await event(tx, d.id, "CREATED", admin.id, `แปลงจาก ${q.docNo} · รับเงิน ${method}${reference ? ` (${reference})` : ""}`);
      if (issue) no = await issueDocTx(tx, d.id, admin.id, s);
      await tx.salesDocument.update({ where: { id: q.id }, data: { status: "ACCEPTED" } });
      await event(tx, q.id, "CONVERTED", admin.id, `แปลงเป็นใบเสร็จรับเงิน ${no ?? "(ฉบับร่าง)"}`);
      rc = { id: d.id, type: "RECEIPT" };
      qNo = q.docNo ?? "";
    });
  } catch (e) {
    if (e instanceof UserError || e instanceof DocUserError) return { error: e.message };
    throw e;
  }
  await logAdmin(admin.id, "DOC", `แปลง ${qNo} เป็นใบเสร็จรับเงิน ${no ?? "(ฉบับร่าง)"}`);
  redirect(no ? `${docPath(rc!)}?issued=1` : `${docPath(rc!)}/edit`);
}

export async function reviseQuote(f: FormData) {
  const admin = await requireAdmin();
  const q = await prisma.salesDocument.findUnique({ where: { id: str(f, "id", 40) } });
  if (!q || q.type !== "QUOTATION" || !["ISSUED", "REJECTED"].includes(q.status)) redirect("/admin/docs/QUOTATION");
  if (q.editingAt) redirect(`${docPath(q)}?err=${encodeURIComponent(QT_EDITING)}`);
  const pending = await prisma.salesDocument.findFirst({ where: { sourceId: q.id, type: "QUOTATION", status: "DRAFT" } });
  if (pending) redirect(`${docPath(pending)}/edit`);
  const n = await copyToDraft(q.id, "QUOTATION", admin.id, { sourceId: q.id, orderId: q.orderId }, `ฉบับแก้ไขของ ${q.docNo}`);
  await logAdmin(admin.id, "DOC", `สร้างฉบับแก้ไขของ ${q.docNo}`);
  redirect(`${docPath(n)}/edit`);
}

/**
 * สร้างใบส่งของจากใบเสนอราคา/ใบแจ้งหนี้/ใบเสร็จที่ออกแล้ว (คัดลอกรายการสินค้า ไม่รวมค่าส่ง/ค่าธรรมเนียม COD)
 * มีใบส่งของฉบับร่างของเอกสารนี้อยู่แล้ว → เปิดฉบับร่างเดิม (ส่งของหลายรอบได้ — ออกเลขแล้วสร้างใบใหม่ได้)
 */
export async function createDelivery(f: FormData) {
  const admin = await requireAdmin();
  const src = await prisma.salesDocument.findUnique({ where: { id: str(f, "id", 40) }, include: { derived: { where: { type: "DELIVERY", status: "DRAFT" }, select: { id: true } } } });
  const ok = src && ((src.type === "QUOTATION" && ["ISSUED", "ACCEPTED"].includes(src.status)) || (src.type === "INVOICE" && ["ISSUED", "PARTIAL", "PAID"].includes(src.status)) || (src.type === "RECEIPT" && src.status === "ISSUED"));
  if (!src || !ok) redirect(src ? docPath(src) : "/admin/docs/DELIVERY");
  if (src.editingAt) redirect(`${docPath(src)}?err=${encodeURIComponent("เอกสารนี้กำลังแก้ไข (ยกเลิกเพื่อแก้ไข) — ออกใหม่ก่อน แล้วจึงสร้างใบส่งของ")}`);
  if (src.derived[0]) redirect(`${docPath({ type: "DELIVERY", id: src.derived[0].id })}/edit`);
  const d = await copyToDraft(src.id, "DELIVERY", admin.id, { sourceId: src.id, orderId: src.orderId }, `สร้างจาก ${src.docNo}`);
  // ใบส่งของ: ตัดค่าธรรมเนียมเก็บเงินปลายทางออก · คงแถวค่าส่ง (พร้อมรูปรถขนส่ง) ไว้ — ลบแถว/รูปได้ในตัวแก้ไข
  await prisma.salesDocumentItem.deleteMany({ where: { documentId: d.id, sku: "COD" } });
  await logAdmin(admin.id, "DOC", `สร้างใบส่งของจาก ${src.docNo}`);
  redirect(`${docPath(d)}/edit`);
}

/** ใบส่งของ: บันทึกว่าลูกค้าเซ็นรับแล้ว (วันที่ + ชื่อผู้รับ) หรือยกเลิกการบันทึก */
export async function markDelivered(f: FormData) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const undo = f.get("undo") === "1";
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { type: true, status: true, docNo: true } });
  if (!d || d.type !== "DELIVERY") redirect("/admin/docs/DELIVERY");
  if (undo) {
    const r = await prisma.salesDocument.updateMany({ where: { id, type: "DELIVERY", status: "ACCEPTED" }, data: { status: "ISSUED", acceptedAt: null, acceptedBy: null } });
    if (r.count) await prisma.salesDocumentEvent.create({ data: { documentId: id, type: "NOTE", adminId: admin.id, note: "ยกเลิกการบันทึกเซ็นรับ" } });
    redirect(`${docPath({ type: "DELIVERY", id })}`);
  }
  const ymd = str(f, "date", 10);
  const who = str(f, "receiver", 120);
  if (!ymdRe.test(ymd) || ymd > todayYmd()) redirect(`${docPath({ type: "DELIVERY", id })}?err=${encodeURIComponent("วันที่รับของไม่ถูกต้อง")}`);
  if (who.length < 2) redirect(`${docPath({ type: "DELIVERY", id })}?err=${encodeURIComponent("กรุณาใส่ชื่อผู้รับของ")}`);
  const r = await prisma.salesDocument.updateMany({ where: { id, type: "DELIVERY", status: "ISSUED" }, data: { status: "ACCEPTED", acceptedAt: fromYmd(ymd), acceptedBy: who } });
  if (r.count) {
    await prisma.salesDocumentEvent.create({ data: { documentId: id, type: "ACCEPTED", adminId: admin.id, note: `ลูกค้าเซ็นรับของแล้ว · ${who}` } });
    await logAdmin(admin.id, "DOC", `ใบส่งของ ${d.docNo}: ลูกค้าเซ็นรับแล้ว (${who})`);
  }
  redirect(`${docPath({ type: "DELIVERY", id })}?delivered=1`);
}

/** รับเงินมัดจำจากใบเสนอราคา → ออกใบเสร็จรับเงินมัดจำ (ยอดเป็นบาท หรือ % ของยอดใบเสนอราคา) */
export async function recordDeposit(_prev: DocState, f: FormData): Promise<DocState> {
  const admin = await requireAdmin();
  const s = await getSettings();
  const id = str(f, "id", 40);
  const paidYmd = str(f, "paidAt", 10);
  const raw = str(f, "amount", 20).replace(/[,\s฿]/g, "");
  const method = str(f, "method", 60);
  const reference = str(f, "reference", 100);
  const q = await prisma.salesDocument.findUnique({ where: { id }, select: { grandSatang: true } });
  if (!q) return { error: "ไม่พบใบเสนอราคา" };
  const pct = /%$/.test(raw);
  const n = Number(raw.replace(/%$/, ""));
  const amount = pct ? Math.round((q.grandSatang * n) / 100) : Math.round(n * 100);
  if (!Number.isFinite(n) || n <= 0 || (pct && n > 100)) return { error: "กรุณาใส่ยอดเงินมัดจำ (บาท หรือ % เช่น 50%)", fields: ["amount"] };
  if (!method) return { error: "กรุณาเลือกวิธีชำระเงิน", fields: ["method"] };
  let r: Awaited<ReturnType<typeof recordDepositTx>>;
  try {
    r = await prisma.$transaction((tx) => recordDepositTx(tx, { quoteId: id, paidYmd, amountSatang: amount, method, reference: reference || null, adminId: admin.id }, s));
  } catch (e) {
    if (e instanceof DocUserError) return { error: e.message };
    throw e;
  }
  await logAdmin(admin.id, "DOC", `รับเงินมัดจำ ${r.qtNo} ฿${money(amount)} → ออกใบเสร็จ ${r.rcNo}`);
  redirect(`${docPath({ type: "QUOTATION", id })}?deposit=${encodeURIComponent(r.rcNo)}&rc=${r.rcId}`);
}

export async function duplicateDoc(f: FormData) {
  const admin = await requireAdmin();
  const d = await prisma.salesDocument.findUnique({ where: { id: str(f, "id", 40) } });
  if (!d) redirect("/admin/docs/QUOTATION");
  // ใบลดหนี้ต้องสร้างจากใบเสร็จ · ใบเสร็จมัดจำต้องรับจากใบเสนอราคา (สำเนาจะกลายเป็นใบเสร็จธรรมดาที่ไม่ผูกกับอะไร)
  const block = copyBlock(d);
  if (block) redirect(`/admin/docs/${d.type}?err=${encodeURIComponent(block)}`);
  const n = await copyToDraft(d.id, d.type, admin.id, {}, `ทำสำเนาจาก ${d.docNo ?? "ฉบับร่าง"}`);
  await logAdmin(admin.id, "DOC", `ทำสำเนา${DOC_META[d.type].th} ${d.docNo ?? "ฉบับร่าง"} → ฉบับร่างใหม่`);
  // ?copied= ให้ตัวแก้ไขแสดงแถบตรวจราคา/สินค้าเลิกขาย เทียบกับข้อมูลปัจจุบัน
  redirect(`${docPath(n)}/edit?copied=${encodeURIComponent(d.docNo ?? "ฉบับร่าง")}`);
}

export async function deleteDraft(f: FormData) {
  const admin = await requireAdmin();
  const d = await prisma.salesDocument.findUnique({ where: { id: str(f, "id", 40) } });
  if (!d) redirect("/admin/docs/QUOTATION");
  if (d.status === "DRAFT") {
    await prisma.salesDocument.delete({ where: { id: d.id } });
    await logAdmin(admin.id, "DOC", `ลบฉบับร่าง${DOC_META[d.type].th}`);
  }
  redirect(`/admin/docs/${d.type}?deleted=1`);
}

// ---------------------------------------------------------------------------
// รับชำระ → ใบเสร็จอัตโนมัติ (ชำระบางส่วนได้หลายงวด)
// ---------------------------------------------------------------------------
export async function recordPayment(_prev: DocState, f: FormData): Promise<DocState> {
  const admin = await requireAdmin();
  const s = await getSettings();
  const id = str(f, "id", 40);
  const paidYmd = str(f, "paidAt", 10);
  const amtRaw = Number(str(f, "amount", 20).replace(/[,\s฿]/g, ""));
  const amount = Math.round(amtRaw * 100);
  const method = str(f, "method", 60);
  const reference = str(f, "reference", 100);
  // ภาษีหัก ณ ที่จ่าย (ติ๊ก "ลูกค้าหัก ณ ที่จ่าย")
  const whtOn = f.get("whtOn") === "1";
  const whtRateBp = whtOn ? Number(str(f, "whtRate", 4)) : 0;
  const whtRaw = whtOn ? Number(str(f, "whtAmount", 20).replace(/[,\s฿]/g, "")) : 0;
  const whtSatang = Number.isFinite(whtRaw) ? Math.round(whtRaw * 100) : -1;
  const whtCertNo = whtOn ? str(f, "whtCertNo", 60) : "";
  const bad: string[] = [];
  if (!ymdRe.test(paidYmd) || paidYmd > todayYmd()) bad.push("paidAt");
  if (!Number.isFinite(amtRaw) || amount <= 0) bad.push("amount");
  if (!method) bad.push("method");
  if (bad.length) return { error: bad.includes("paidAt") ? "วันที่รับชำระไม่ถูกต้อง (ห้ามเป็นวันในอนาคต)" : bad.includes("amount") ? "กรุณาใส่ยอดเงินที่รับชำระ" : "กรุณาเลือกวิธีชำระเงิน", fields: bad };
  const whtErr = whtOn ? whtError(amount, whtRateBp, whtSatang) : null;
  if (whtErr) return { error: whtErr, fields: [whtErr.startsWith("เลือก") ? "whtRate" : "whtAmount"] };

  let rcId = "", rcNo = "", ivNo = "";
  let orderPaid: ConfirmResult | null = null;
  try {
    const r = await prisma.$transaction((tx) => recordInvoicePaymentTx(tx, { invoiceId: id, paidYmd, amountSatang: amount, method, reference: reference || null, adminId: admin.id, wht: whtOn ? { rateBp: whtRateBp, satang: whtSatang, certNo: whtCertNo || null } : null }, s));
    ({ rcId, rcNo, ivNo } = r);
    orderPaid = r.orderPaid;
  } catch (e) {
    if (e instanceof DocUserError) return { error: e.message };
    throw e;
  }
  afterOrderPaid(orderPaid);
  await logAdmin(admin.id, "DOC", `รับชำระ ${ivNo} ฿${money(amount)}${whtOn ? ` (หัก ณ ที่จ่าย ฿${money(whtSatang)})` : ""} → ออกใบเสร็จ ${rcNo}${orderPaid ? ` · คำสั่งซื้อ ${orderPaid.orderNo} ชำระแล้ว` : ""}`);
  redirect(`${docPath({ type: "INVOICE", id })}?paid=${encodeURIComponent(rcNo)}&rc=${rcId}`);
}

// ---------------------------------------------------------------------------
// ยกเลิก (เก็บเลขที่ไว้ ไม่ลบ)
// ---------------------------------------------------------------------------
export async function voidDoc(_prev: DocState, f: FormData): Promise<DocState> {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const reason = str(f, "reason", 200);
  if (reason.length < 3) return { error: "กรุณาระบุเหตุผลการยกเลิก", fields: ["reason"] };
  if (str(f, "mode", 10) === "edit") return reopenDoc(admin.id, id, reason);
  let label = "";
  let voided: { type: DocTypeT; id: string } | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
      const d = await tx.salesDocument.findUnique({ where: { id }, include: { payments: { where: { voided: false }, include: { receipt: { select: { isDeposit: true } } } }, derived: { where: { status: { not: "VOID" }, type: { in: ["INVOICE", "RECEIPT"] } } }, receiptFor: true } });
      if (!d) throw new UserError("ไม่พบเอกสาร");
      if (d.status === "DRAFT") throw new UserError("ฉบับร่างใช้ \"ลบฉบับร่าง\" แทน");
      if (d.status === "VOID") throw new UserError("เอกสารนี้ถูกยกเลิกแล้ว");
      if (d.type === "INVOICE" && d.payments.some((p) => !p.receipt?.isDeposit)) throw new UserError("ใบแจ้งหนี้นี้มีการรับชำระแล้ว — ยกเลิกใบเสร็จของทุกงวดก่อน");
      // มีแต่เงินมัดจำที่หักไว้ → ปลดมัดจำกลับไปที่ใบเสนอราคา (ใบเสร็จมัดจำยังใช้ได้ หักในใบแจ้งหนี้ใบใหม่)
      if (d.type === "INVOICE" && d.payments.length) {
        await tx.docPayment.deleteMany({ where: { id: { in: d.payments.map((p) => p.id) } } });
        await tx.salesDocument.update({ where: { id }, data: { paidSatang: 0 } });
        await event(tx, id, "NOTE", admin.id, `ปลดเงินมัดจำ ${money(d.payments.reduce((n, p) => n + p.amountSatang, 0))} บาท กลับไปที่ใบเสนอราคา`);
      }
      if (d.type === "QUOTATION" && d.derived.length) {
        const x = d.derived[0];
        const t = x.type === "RECEIPT" ? (x.isDeposit ? "ใบเสร็จรับเงินมัดจำ" : "ใบเสร็จรับเงิน") : "ใบแจ้งหนี้";
        throw new UserError(x.isDeposit ? `ใบเสนอราคานี้รับเงินมัดจำแล้ว (${x.docNo}) — ยกเลิกใบเสร็จมัดจำก่อน` : `ใบเสนอราคานี้แปลงเป็น${t} ${x.docNo ?? "(ฉบับร่าง)"} แล้ว — ยกเลิก${t}ก่อน`);
      }
      if (d.type === "RECEIPT") {
        const cn = await tx.salesDocument.findFirst({ where: { sourceId: d.id, type: "CREDIT_NOTE", status: "ISSUED" }, select: { docNo: true } });
        if (cn) throw new UserError(`ใบเสร็จนี้มีใบลดหนี้ ${cn.docNo} แล้ว — ยกเลิกใบลดหนี้ก่อน`);
      }
      if (d.type === "RECEIPT" && d.receiptFor && !d.receiptFor.voided) {
        const pay = d.receiptFor;
        await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${pay.invoiceId} FOR UPDATE`;
        const iv = await tx.salesDocument.findUniqueOrThrow({ where: { id: pay.invoiceId } });
        const paid = Math.max(0, iv.paidSatang - pay.amountSatang);
        await tx.docPayment.update({ where: { id: pay.id }, data: { voided: true } });
        await tx.salesDocument.update({ where: { id: iv.id }, data: { paidSatang: paid, status: iv.status === "VOID" ? "VOID" : paid <= 0 ? "ISSUED" : paid >= iv.grandSatang ? "PAID" : "PARTIAL" } });
        await event(tx, iv.id, "NOTE", admin.id, `ยกเลิกการรับชำระ ${money(pay.amountSatang)} บาท (ใบเสร็จ ${d.docNo} ถูกยกเลิก)`);
      }
      await tx.salesDocument.update({ where: { id }, data: { status: "VOID", voidReason: reason, editingAt: null, editReason: null } });
      await event(tx, id, "VOIDED", admin.id, reason);
      label = `ยกเลิก${DOC_META[d.type].th} ${d.docNo} · ${reason}`;
      voided = { type: d.type, id: d.id };
    });
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  await logAdmin(admin.id, "DOC", label);
  redirect(`${docPath(voided!)}?voided=1`);
}

// ---------------------------------------------------------------------------
// ใบเสร็จ/ใบแจ้งหนี้: ยกเลิกเพื่อกลับไปแก้ไข (ใช้เลขที่เดิม) — src/lib/doc-reopen.ts
// สถานะยังเป็น ISSUED ระหว่างแก้ (ยอดรับชำระ/รายงานไม่เปลี่ยนจนกว่าจะออกใหม่) · เก็บสำเนาฉบับเดิมใน event
// ---------------------------------------------------------------------------
const SNAP_SELECT = {
  id: true, type: true, status: true, docNo: true, vatMode: true, editingAt: true, revision: true, customerSnapshot: true, issueDate: true, signDate: true,
  dueDate: true, showTerms: true, showPayBox: true, paidSatang: true,
  subtotalSatang: true, discountSatang: true, vatRateBp: true, vatSatang: true, grandSatang: true, paymentMethod: true, paymentTerms: true,
  carrier: true, note: true, issuer: true, signImage: true, showBank: true,
} satisfies Prisma.SalesDocumentSelect;

async function reopenDoc(adminId: string, id: string, reason: string): Promise<DocState> {
  let no = "";
  let type: DocTypeT = "RECEIPT";
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
      const d = await tx.salesDocument.findUnique({ where: { id }, select: { ...SNAP_SELECT, items: { orderBy: { sortOrder: "asc" } } } });
      if (!d) throw new UserError("ไม่พบเอกสาร");
      const cn = d.type === "RECEIPT" ? await tx.salesDocument.count({ where: { sourceId: id, type: "CREDIT_NOTE", status: { in: ["DRAFT", "ISSUED"] } } }) : 0;
      const linked = d.type === "QUOTATION" ? await tx.salesDocument.count({ where: { sourceId: id, ...LINKED_WHERE } }) : 0;
      const block = reopenBlock({ ...d, creditNotes: cn, linked });
      if (block) throw new UserError(block);
      const { items, ...doc } = d;
      await tx.salesDocument.update({ where: { id }, data: { editingAt: new Date(), editReason: reason } });
      await tx.salesDocumentEvent.create({
        data: { documentId: id, type: "REOPENED", adminId, note: reason.slice(0, 500), snapshot: makeSnapshot(doc, items) as unknown as Prisma.InputJsonObject },
      });
      no = d.docNo ?? "";
      type = d.type;
    });
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  await logAdmin(adminId, "DOC", `ยกเลิก${DOC_META[type].th.split(" /")[0]} ${no} เพื่อแก้ไข (ใช้เลขที่เดิม) · ${reason}`);
  // ล้างแคชฝั่งเบราว์เซอร์: หน้าแก้ไขที่เคยถูกเด้งกลับ (ยังไม่เปิดแก้) อาจถูกจำไว้
  revalidatePath(`${docPath({ type, id })}/edit`);
  redirect(`${docPath({ type, id })}/edit?reopened=1`);
}

/** ยกเลิกการแก้ไข — เอกสารกลับเป็นฉบับเดิม (ไม่มีอะไรเปลี่ยนระหว่างแก้) */
export async function cancelReopen(f: FormData) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { type: true, docNo: true, editingAt: true } });
  if (!d || !canReopenType(d.type)) redirect("/admin/docs/RECEIPT");
  const type = d.type;
  if (d.editingAt) {
    const n = await prisma.salesDocument.updateMany({ where: { id, editingAt: { not: null } }, data: { editingAt: null, editReason: null } });
    if (n.count) {
      await prisma.salesDocumentEvent.create({ data: { documentId: id, type: "NOTE", adminId: admin.id, note: "ยกเลิกการแก้ไข — ใช้ฉบับเดิมต่อ" } });
      await logAdmin(admin.id, "DOC", `ยกเลิกการแก้ไข${DOC_META[type].th.split(" /")[0]} ${d.docNo} (คงฉบับเดิม)`);
    }
  }
  revalidatePath(`${docPath({ type, id })}/edit`);
  redirect(docPath({ type, id }));
}

/** บันทึกใบเสร็จที่เปิดแก้ = ออกใหม่เลขที่เดิม (revision + 1) · ปรับยอดรับชำระของใบแจ้งหนี้ตามยอดใหม่ */
async function reissueReceiptTx(
  tx: Tx, id: string, adminId: string,
  x: { data: Prisma.SalesDocumentUncheckedUpdateInput & { vatMode: VatMode }; items: Omit<Prisma.SalesDocumentItemCreateManyInput, "documentId">[]; issueYmd: string; grand: number },
) {
  await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
  const d = await tx.salesDocument.findUnique({ where: { id }, include: { receiptFor: true } });
  if (!d || d.type !== "RECEIPT") throw new UserError("ไม่พบเอกสาร");
  if (d.status !== "ISSUED" || !d.editingAt) throw new UserError("ใบเสร็จนี้ไม่ได้อยู่ระหว่างแก้ไข — กด “ยกเลิกใบเสร็จ” แล้วเลือก “ยกเลิกเพื่อแก้ไข” ก่อน");
  if (x.data.vatMode !== "NONE") throw new UserError("ใบเสร็จที่แก้ไขด้วยเลขที่เดิมต้องไม่มี VAT — ถ้าต้องออกใบกำกับภาษี ให้ยกเลิกถาวรแล้วออกใบใหม่");
  const ym = ymdOf(d.issueDate).slice(0, 7);
  if (ym && x.issueYmd.slice(0, 7) !== ym) throw new UserError(`วันที่เอกสารต้องอยู่ในเดือนเดียวกับเลขที่ ${d.docNo} (${ym.slice(5)}/${ym.slice(0, 4)}) — ถ้าต้องการเดือนอื่น ให้ยกเลิกถาวรแล้วออกใบใหม่`);
  const pay = d.receiptFor && !d.receiptFor.voided ? d.receiptFor : null;
  let iv: { id: string; status: DocStatus; paidSatang: number; grandSatang: number; docNo: string | null } | null = null;
  if (pay) {
    await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${pay.invoiceId} FOR UPDATE`;
    iv = await tx.salesDocument.findUniqueOrThrow({ where: { id: pay.invoiceId }, select: { id: true, status: true, paidSatang: true, grandSatang: true, docNo: true } });
  }
  const err = reopenAmountError(x.grand, {
    before: d.grandSatang, deposit: d.isDeposit, fromOrder: !!d.orderId,
    payment: pay && iv ? { whtSatang: pay.whtSatang, invoiceGrand: iv.grandSatang, invoicePaid: iv.paidSatang } : null,
  });
  if (err) throw new UserError(err);
  if (pay && iv && x.grand !== d.grandSatang) {
    const paid = Math.max(0, iv.paidSatang - d.grandSatang + x.grand);
    await tx.docPayment.update({ where: { id: pay.id }, data: { amountSatang: x.grand } });
    await tx.salesDocument.update({ where: { id: iv.id }, data: { paidSatang: paid, status: invoiceStatusAfter(iv.status, paid, iv.grandSatang) } });
    await event(tx, iv.id, "NOTE", adminId, `ยอดรับชำระตามใบเสร็จ ${d.docNo} (แก้ไขเลขที่เดิม) ฿${money(d.grandSatang)} → ฿${money(x.grand)}`);
  }
  const rev = d.revision + 1;
  await tx.salesDocument.update({ where: { id }, data: { ...x.data, revision: rev, editingAt: null, editReason: null } });
  await tx.salesDocumentItem.deleteMany({ where: { documentId: id } });
  await tx.salesDocumentItem.createMany({ data: x.items.map((i) => ({ ...i, documentId: id })) });
  await event(tx, id, "EDITED", adminId, `ออกใหม่เลขที่เดิม (แก้ไขครั้งที่ ${rev})${d.editReason ? ` · ${d.editReason}` : ""} · ยอด ฿${money(d.grandSatang)} → ฿${money(x.grand)}`);
  return { no: d.docNo ?? "", before: d.grandSatang, rev };
}

/** บันทึกใบแจ้งหนี้ที่เปิดแก้ = ออกใหม่เลขที่เดิม (revision + 1) · ยอดใหม่ ≥ ที่รับชำระแล้ว · สถานะคำนวณใหม่ · ใบเสร็จเดิมไม่เปลี่ยน */
async function reissueInvoiceTx(
  tx: Tx, id: string, adminId: string,
  x: { data: Prisma.SalesDocumentUncheckedUpdateInput; items: Omit<Prisma.SalesDocumentItemCreateManyInput, "documentId">[]; issueYmd: string; grand: number },
) {
  await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
  const d = await tx.salesDocument.findUnique({ where: { id } });
  if (!d || d.type !== "INVOICE") throw new UserError("ไม่พบเอกสาร");
  if (!["ISSUED", "PARTIAL"].includes(d.status) || !d.editingAt) throw new UserError("ใบแจ้งหนี้นี้ไม่ได้อยู่ระหว่างแก้ไข — กด “ยกเลิกใบแจ้งหนี้” แล้วเลือก “ยกเลิกเพื่อแก้ไข” ก่อน");
  const ym = ymdOf(d.issueDate).slice(0, 7);
  if (ym && x.issueYmd.slice(0, 7) !== ym) throw new UserError(`วันที่เอกสารต้องอยู่ในเดือนเดียวกับเลขที่ ${d.docNo} (${ym.slice(5)}/${ym.slice(0, 4)}) — ถ้าต้องการเดือนอื่น ให้ยกเลิกถาวรแล้วออกใบใหม่`);
  const err = invoiceAmountError(x.grand, d.paidSatang);
  if (err) throw new UserError(err);
  const rev = d.revision + 1;
  const status = invoiceStatusAfter(d.status, d.paidSatang, x.grand);
  await tx.salesDocument.update({ where: { id }, data: { ...x.data, status, revision: rev, editingAt: null, editReason: null } });
  await tx.salesDocumentItem.deleteMany({ where: { documentId: id } });
  await tx.salesDocumentItem.createMany({ data: x.items.map((i) => ({ ...i, documentId: id })) });
  await event(tx, id, "EDITED", adminId, `ออกใหม่เลขที่เดิม (แก้ไขครั้งที่ ${rev})${d.editReason ? ` · ${d.editReason}` : ""} · ยอด ฿${money(d.grandSatang)} → ฿${money(x.grand)}${d.paidSatang ? ` · รับชำระแล้ว ฿${money(d.paidSatang)}` : ""}`);
  return { no: d.docNo ?? "", before: d.grandSatang, rev };
}

/** บันทึกใบเสนอราคาที่เปิดแก้ = ออกใหม่เลขที่เดิม (revision + 1) · กลับเป็น "รอตอบรับ" (ลูกค้าต้องตอบรับฉบับใหม่) */
async function reissueQuoteTx(
  tx: Tx, id: string, adminId: string,
  x: { data: Prisma.SalesDocumentUncheckedUpdateInput; items: Omit<Prisma.SalesDocumentItemCreateManyInput, "documentId">[]; issueYmd: string; grand: number },
) {
  await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
  const d = await tx.salesDocument.findUnique({ where: { id } });
  if (!d || d.type !== "QUOTATION") throw new UserError("ไม่พบเอกสาร");
  if (!["ISSUED", "ACCEPTED", "REJECTED"].includes(d.status) || !d.editingAt) throw new UserError("ใบเสนอราคานี้ไม่ได้อยู่ระหว่างแก้ไข — กด “ยกเลิกใบเสนอราคา” แล้วเลือก “ยกเลิกเพื่อแก้ไข” ก่อน");
  if (await tx.salesDocument.count({ where: { sourceId: id, ...LINKED_WHERE } })) throw new UserError(QT_LINKED_BLOCK);
  const ym = ymdOf(d.issueDate).slice(0, 7);
  if (ym && x.issueYmd.slice(0, 7) !== ym) throw new UserError(`วันที่เอกสารต้องอยู่ในเดือนเดียวกับเลขที่ ${d.docNo} (${ym.slice(5)}/${ym.slice(0, 4)}) — ถ้าต้องการวันที่ใหม่ ให้สร้างฉบับแก้ไข (เลขที่ใหม่)`);
  if (x.grand <= 0) throw new UserError("ยอดรวมต้องมากกว่า 0 บาท");
  const rev = d.revision + 1;
  const was = d.status === "ACCEPTED" ? " · เดิมลูกค้าตอบรับแล้ว → กลับเป็นรอตอบรับ" : d.status === "REJECTED" ? " · เดิมไม่ตอบรับ → กลับเป็นรอตอบรับ" : "";
  await tx.salesDocument.update({ where: { id }, data: { ...x.data, status: "ISSUED", acceptedAt: null, acceptedBy: null, lostReason: null, revision: rev, editingAt: null, editReason: null } });
  await tx.salesDocumentItem.deleteMany({ where: { documentId: id } });
  await tx.salesDocumentItem.createMany({ data: x.items.map((i) => ({ ...i, documentId: id })) });
  await event(tx, id, "EDITED", adminId, `ออกใหม่เลขที่เดิม (แก้ไขครั้งที่ ${rev})${d.editReason ? ` · ${d.editReason}` : ""} · ยอด ฿${money(d.grandSatang)} → ฿${money(x.grand)}${was}`);
  return { no: d.docNo ?? "", before: d.grandSatang, rev };
}

// ---------------------------------------------------------------------------
// จากคำสั่งซื้อเว็บ → ใบเสร็จ (ชำระแล้ว) / ใบแจ้งหนี้ (ฉบับร่าง)
// ---------------------------------------------------------------------------
export async function docFromOrder(f: FormData) {
  const admin = await requireAdmin();
  const s = await getSettings();
  const type = f.get("type") === "INVOICE" ? "INVOICE" : "RECEIPT";
  const o = await prisma.order.findUnique({ where: { orderNo: str(f, "orderNo", 40) }, include: { items: { include: { product: { select: { sku: true, unit: true } } } }, slips: { orderBy: { uploadedAt: "desc" }, take: 1 } } });
  if (!o) redirect("/admin");
  const exist = await prisma.salesDocument.findFirst({ where: { orderId: o.id, type, status: { not: "VOID" } } });
  if (exist) redirect(`${docPath(exist)}?exists=1`);
  if (type === "RECEIPT" && !PAID_STATES.includes(o.status)) redirect(`/admin?tab=ALL&open=${o.orderNo}`);
  // คำสั่งซื้อที่ยกเลิกแล้ว: ห้ามออกใบแจ้งหนี้ (รับชำระไม่ได้ และจะไม่ถูกนับยอดขาย)
  if (o.status === "CANCELLED") redirect(`/admin?tab=ALL&open=${o.orderNo}&err=cancelled`);
  const items = [
    ...o.items.map((i, k) => ({ sortOrder: k + 1, productId: i.productId, sku: i.product?.sku ?? null, name: i.nameSnapshot, detail: null, unit: i.product?.unit ?? "ชิ้น", qtyMilli: i.qty * 1000, priceSatang: i.priceSatang, discountSatang: 0 })),
    ...(o.shippingSatang > 0 ? [{ sortOrder: o.items.length + 1, productId: null, sku: "Shipping", name: "ค่าส่งสินค้า", detail: o.remoteFeeSatang > 0 ? `${o.shippingName} (รวมค่าส่งพื้นที่ห่างไกล ${money(o.remoteFeeSatang)} บาท)` : o.shippingName, unit: "กล่อง", qtyMilli: 1000, priceSatang: o.shippingSatang, discountSatang: 0 }] : []),
    // รอบ 3: ค่าธรรมเนียมเก็บเงินปลายทาง (COD)
    ...(o.codFeeSatang > 0 ? [{ sortOrder: o.items.length + 2, productId: null, sku: "COD", name: "ค่าธรรมเนียมเก็บเงินปลายทาง", detail: null, unit: "ครั้ง", qtyMilli: 1000, priceSatang: o.codFeeSatang, discountSatang: 0 }] : []),
  ];
  // ส่วนลดคูปองเป็นส่วนลดท้ายบิล (ยอดรวมเอกสาร = ยอดคำสั่งซื้อ)
  const orderDiscount = Math.max(0, o.discountSatang);
  // ราคาหน้าเว็บรวม VAT แล้ว → ถ้าเปิด VAT ให้ถอดภาษีออกมาแสดง (ยอดรวมเท่ายอดที่ลูกค้าโอน)
  const vatMode: VatMode = s.vatEnabled ? "INCLUSIVE" : "NONE";
  const totals = totalsFor(items, orderDiscount, vatMode, s.vatRateBp);
  const today = todayYmd();
  const payYmd = o.paidAt ? ymdBkk(o.paidAt) : today;
  // ลูกค้าขอใบกำกับภาษีตอนสั่งซื้อ (A15) → ออกในนามผู้ขอ (เลขผู้เสียภาษี/สาขา/ที่อยู่ออกบิล) ส่งของถึงผู้รับในคำสั่งซื้อ
  const tax = parseTaxInvoice(o.taxInvoice);
  let id = "", no = "";
  try {
    await prisma.$transaction(async (tx) => {
      const c = await customerFromOrder(tx, o);
      if (!o.customerId) await tx.order.update({ where: { id: o.id }, data: { customerId: c.id } });
      const billTo = tax ? await customerForTaxInvoice(tx, tax, o) : c;
      const snap = custSnapshot(billTo);
      if (tax) {
        snap.address = { line: tax.address };
        snap.shipTo = {
          name: o.customerName, phone: formatPhone(o.phone),
          address: { line: o.addressLine, sub: o.subdistrict, dist: o.district, prov: o.province, zip: o.postalCode },
        };
      }
      const d = await tx.salesDocument.create({
        data: {
          type, status: "DRAFT", customerId: billTo.id, customerSnapshot: snap, orderId: o.id,
          issueDate: fromYmd(type === "RECEIPT" ? payYmd : today), dueDate: type === "INVOICE" ? fromYmd(ymdBkk(new Date(fromYmd(today).getTime() + s.invoiceDueDays * 864e5))) : null,
          ...totals, vatMode, vatRateBp: vatMode === "NONE" ? 0 : s.vatRateBp,
          paymentMethod: o.paymentMethod === "COD" ? "เก็บเงินปลายทาง" : "โอนเงินผ่านธนาคาร", carrier: o.carrier, paymentTerms: type === "INVOICE" ? defaultTerms(s, "INVOICE") : s.termsReceipt,
          note: [o.couponCode ? `ส่วนลดคูปอง ${o.couponCode}` : "", o.note ? `หมายเหตุลูกค้า: ${o.note}` : ""].filter(Boolean).join("\n") || null, items: { create: items },
        },
      });
      id = d.id;
      await event(tx, id, "CREATED", admin.id, `จากคำสั่งซื้อ ${o.orderNo}`);
      if (type === "RECEIPT") no = await issueInTx(tx, id, admin.id, s);
    });
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    redirect(`/admin?tab=ALL&open=${o.orderNo}`);
  }
  await logAdmin(admin.id, "DOC", type === "RECEIPT" ? `ออกใบเสร็จ ${no} จากคำสั่งซื้อ ${o.orderNo}` : `สร้างใบแจ้งหนี้ (ร่าง) จากคำสั่งซื้อ ${o.orderNo}`);
  redirect(type === "RECEIPT" ? `${docPath({ type, id })}?issued=1` : `${docPath({ type, id })}/edit`);
}

/** บันทึกว่าพิมพ์แล้ว / บันทึกเป็นรูปแล้ว (เรียกจากหน้าพิมพ์) — how = png|jpg|copy|share */
const SAVED_AS: Record<string, string> = { png: "บันทึกไฟล์ภาพ PNG", jpg: "บันทึกไฟล์ภาพ JPG", copy: "คัดลอกเป็นรูปภาพ", share: "แชร์เป็นรูปภาพ" };
export async function markPrinted(kind: "doc" | "label", ref: string, how?: string) {
  const admin = await requireAdmin();
  const r = ref.slice(0, 200);
  const img = how ? SAVED_AS[how] : undefined;
  if (kind === "doc") {
    const d = await prisma.salesDocument.findUnique({ where: { id: r }, select: { id: true, docNo: true } });
    if (d) await prisma.salesDocumentEvent.create({ data: { documentId: d.id, type: "PRINTED", adminId: admin.id, note: img ?? "พิมพ์/บันทึก PDF" } });
  } else await logAdmin(admin.id, "LABEL", img ? `${img}ใบปะหน้า ${r}` : `พิมพ์ใบปะหน้า ${r}`);
}

// ---------------------------------------------------------------------------
// ใบลดหนี้ / คืนเงิน (อ้างอิงใบเสร็จเดิม)
// ---------------------------------------------------------------------------
/** จากใบเสร็จ → ใบลดหนี้ฉบับร่าง (คัดลอกรายการ ให้แก้เหลือเฉพาะส่วนที่คืน/ลดราคา) — มีร่างค้างอยู่ = เปิดร่างเดิม */
export async function createCreditNote(f: FormData) {
  const admin = await requireAdmin();
  const rc = await prisma.salesDocument.findUnique({ where: { id: str(f, "id", 40) }, include: { derived: { where: { type: "CREDIT_NOTE", status: { not: "VOID" } }, select: { id: true, status: true, grandSatang: true } } } });
  if (!rc || rc.type !== "RECEIPT" || rc.status !== "ISSUED") redirect("/admin/docs/RECEIPT");
  const draft = rc.derived.find((x) => x.status === "DRAFT");
  if (draft) redirect(`${docPath({ type: "CREDIT_NOTE", id: draft.id })}/edit`);
  const used = rc.derived.reduce((sum, x) => sum + x.grandSatang, 0);
  if (used >= rc.grandSatang) redirect(`${docPath(rc)}?err=${encodeURIComponent("ใบเสร็จนี้ลดหนี้ครบยอดแล้ว")}`);
  const cn = await copyToDraft(rc.id, "CREDIT_NOTE", admin.id, { sourceId: rc.id, orderId: rc.orderId }, `ลดหนี้จากใบเสร็จ ${rc.docNo}`);
  const reason = str(f, "reason", 300);
  await prisma.salesDocument.update({ where: { id: cn.id }, data: { paymentTerms: null, note: null, carrier: null, ...(reason ? { creditReason: reason, internalNote: reason } : {}) } });
  await logAdmin(admin.id, "DOC", `สร้างใบลดหนี้ (ฉบับร่าง) จากใบเสร็จ ${rc.docNo}`);
  redirect(`${docPath(cn)}/edit`);
}

/** รับสินค้าตามใบลดหนี้คืนเข้าสต็อก (ครั้งเดียว) — เฉพาะรายการที่ผูกสินค้าที่นับสต็อก จำนวนเต็ม */
export async function returnCreditStock(f: FormData) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  let msg = "", done = "";
  try {
    done = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "SalesDocument" WHERE "id" = ${id} FOR UPDATE`;
      const d = await tx.salesDocument.findUnique({ where: { id }, include: { items: true } });
      if (!d || d.type !== "CREDIT_NOTE" || d.status !== "ISSUED") throw new UserError("รับคืนเข้าสต็อกได้เฉพาะใบลดหนี้ที่ออกแล้ว");
      if (d.stockReturnedAt) throw new UserError("ใบลดหนี้นี้รับสินค้าคืนเข้าสต็อกไปแล้ว");
      const lines = d.items.filter((i) => i.productId && i.qtyMilli % 1000 === 0).map((i) => ({ productId: i.productId!, delta: i.qtyMilli / 1000 }));
      const res = await moveStock(tx, lines, { reason: "CANCEL", ref: d.docNo, adminId: admin.id, note: `รับคืนตามใบลดหนี้ ${d.docNo}` });
      if (!res.length) throw new UserError("ไม่มีรายการที่นับสต็อกในใบลดหนี้นี้");
      await tx.salesDocument.update({ where: { id }, data: { stockReturnedAt: new Date() } });
      const text = res.map((r) => `${r.sku} +${r.change}`).join(", ");
      await event(tx, id, "STOCK_RETURNED", admin.id, `รับคืนเข้าสต็อก: ${text}`);
      return `${d.docNo}: ${text}`;
    });
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    msg = e.message;
  }
  if (done) {
    await logAdmin(admin.id, "STOCK", `รับสินค้าคืนเข้าสต็อกตามใบลดหนี้ ${done}`);
    refreshStorefront();
  }
  redirect(`${docPath({ type: "CREDIT_NOTE", id })}?${msg ? `err=${encodeURIComponent(msg)}` : "stock=1"}`);
}

/**
 * สถานะงานภายในร้าน (ต้องดำเนินการ / เสร็จสิ้น / ล้าง) — ใช้ได้ทุกประเภทเอกสาร ทุกสถานะ · พนักงานตั้งได้
 * ไม่กระทบเลขที่/ยอด/สถานะเอกสาร · บันทึกประวัติเอกสาร + บันทึกการใช้งาน · ค่าเดิมซ้ำ (สถานะ+หมายเหตุเดิม) ไม่บันทึกซ้ำ
 */
export async function setDocWork(f: FormData): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const state = parseWorkState(str(f, "state", 8));
  if (!id || state === undefined) return { error: "ข้อมูลไม่ถูกต้อง" };
  const note = state ? str(f, "note", WORK_NOTE_MAX).replace(/\s+/g, " ").trim() : "";
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { type: true, docNo: true, workState: true, workNote: true } });
  if (!d) return { error: "ไม่พบเอกสาร" };
  if (d.workState === state && (d.workNote ?? "") === note) return { ok: "ไม่มีการเปลี่ยนแปลง" };
  await prisma.$transaction([
    prisma.salesDocument.update({ where: { id }, data: { workState: state, workNote: note || null, workAt: state ? new Date() : null, workById: state ? admin.id : null } }),
    prisma.salesDocumentEvent.create({ data: { documentId: id, type: "WORK", adminId: admin.id, note: workEventNote(state, note) } }),
  ]);
  const name = `${DOC_META[d.type].th.split(" /")[0]} ${d.docNo ?? "(ฉบับร่าง)"}`;
  await logAdmin(admin.id, "DOC", `${name}: ${workEventNote(state, note)}`);
  refresh();
  return { ok: state ? `ตั้งเป็น "${WORK_META[state].label}" แล้ว` : "ล้างสถานะงานแล้ว" };
}

/** ปักหมุด / เลิกปักหมุด (ปุ่มในหน้ารายการ) — ใบที่ปักหมุดอยู่บนสุดของรายการ ใช้ร่วมกันทุกคน */
export async function toggleDocPin(f: FormData) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { type: true, docNo: true, pinnedAt: true } });
  if (!d) return;
  await prisma.salesDocument.update({ where: { id }, data: { pinnedAt: d.pinnedAt ? null : new Date() } });
  await logAdmin(admin.id, "DOC", `${DOC_META[d.type].th.split(" /")[0]} ${d.docNo ?? "(ฉบับร่าง)"}: ${d.pinnedAt ? "เลิกปักหมุด" : "ปักหมุด"}`);
  refresh();
}

/** โน้ตภายในร้าน (กระดาษโน้ตเหลืองในหน้าเอกสาร) — แก้ได้ทุกสถานะ ไม่พิมพ์บนเอกสาร ลูกค้าไม่เห็น */
const INTERNAL_NOTE_MAX = 2000;
export async function setInternalNote(f: FormData): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const raw = String(f.get("note") ?? "");
  if (!id) return { error: "ข้อมูลไม่ถูกต้อง" };
  if (raw.length > INTERNAL_NOTE_MAX) return { error: `โน้ตยาวเกิน ${INTERNAL_NOTE_MAX} ตัวอักษร` };
  const note = raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { type: true, docNo: true, internalNote: true } });
  if (!d) return { error: "ไม่พบเอกสาร" };
  if ((d.internalNote ?? "") === note) return { ok: "ไม่มีการเปลี่ยนแปลง" };
  const short = note.replace(/\s+/g, " ").slice(0, 120);
  await prisma.$transaction([
    prisma.salesDocument.update({ where: { id }, data: { internalNote: note || null } }),
    prisma.salesDocumentEvent.create({ data: { documentId: id, type: "NOTE", adminId: admin.id, note: note ? `โน้ตภายในร้าน: ${short}` : "ลบโน้ตภายในร้าน" } }),
  ]);
  await logAdmin(admin.id, "DOC", `${DOC_META[d.type].th.split(" /")[0]} ${d.docNo ?? "(ฉบับร่าง)"}: ${note ? "แก้โน้ตภายในร้าน" : "ลบโน้ตภายในร้าน"}`);
  refresh();
  return { ok: note ? "บันทึกโน้ตแล้ว" : "ลบโน้ตแล้ว" };
}
