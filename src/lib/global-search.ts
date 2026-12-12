// ค้นหาทั้งระบบหลังบ้าน (A27, Ctrl+K หรือ /) — คำสั่งซื้อ เอกสารขาย ลูกค้า สินค้า ใบสั่งซื้อ + ทางลัดไปหน้าต่างๆ
// ตามสิทธิ์: พนักงานไม่เห็นหน้าเฉพาะเจ้าของร้าน/คำขอ PDPA และไม่มีข้อมูลต้นทุนในผลค้นหาเลย
import { STATUS_LABEL } from "@/lib/order-status";
import "server-only";
import type { CurrentAdmin } from "@/lib/auth";
import { phoneDigits } from "@/lib/format";
import { customerPhones, formatPhoneEntry } from "@/lib/phones";
import { prisma } from "@/lib/prisma";

export type SearchHit = { group: string; title: string; detail: string; href: string };

const ORDER_ST: Record<string, string> = STATUS_LABEL;
const DOC_TH: Record<string, string> = { QUOTATION: "ใบเสนอราคา", INVOICE: "ใบแจ้งหนี้", RECEIPT: "ใบเสร็จ", CREDIT_NOTE: "ใบลดหนี้", DELIVERY: "ใบส่งของ" };

/** หน้าหลังบ้านสำหรับ "ไปที่…" (ownerOnly = เฉพาะเจ้าของร้าน) */
const PAGES: { label: string; href: string; words: string; ownerOnly?: boolean }[] = [
  { label: "ภาพรวม", href: "/admin/dashboard", words: "dashboard ภาพรวม แดชบอร์ด" },
  { label: "คำสั่งซื้อ", href: "/admin", words: "orders คำสั่งซื้อ ออเดอร์ สลิป" },
  { label: "สร้างคำสั่งซื้อ", href: "/admin/orders/new", words: "new order สร้างคำสั่งซื้อ" },
  { label: "คำขอจากลูกค้า", href: "/admin/inquiries", words: "inquiries คำขอ ติดต่อ" },
  { label: "สินค้า", href: "/admin/products", words: "products สินค้า" },
  { label: "สต็อก", href: "/admin/stock", words: "stock สต็อก คลัง" },
  { label: "ใบสั่งซื้อ (PO)", href: "/admin/purchase-orders", words: "purchase order po ใบสั่งซื้อ ผู้ขาย รับของ" },
  { label: "ต้นทุนสินค้า", href: "/admin/purchase-orders/costs", words: "cost ต้นทุน", ownerOnly: true },
  { label: "ลูกค้า", href: "/admin/customers", words: "customers ลูกค้า แท็ก" },
  { label: "ใบเสนอราคา", href: "/admin/docs/QUOTATION", words: "quotation ใบเสนอราคา qt" },
  { label: "ใบแจ้งหนี้", href: "/admin/docs/INVOICE", words: "invoice ใบแจ้งหนี้ iv" },
  { label: "ใบเสร็จรับเงิน", href: "/admin/docs/RECEIPT", words: "receipt ใบเสร็จ rc" },
  { label: "ใบลดหนี้ / คืนเงิน", href: "/admin/docs/CREDIT_NOTE", words: "credit note ใบลดหนี้ คืนเงิน cn refund" },
  { label: "ใบส่งของ / ใบรับสินค้า", href: "/admin/docs/DELIVERY", words: "delivery note ใบส่งของ ใบรับสินค้า do ส่งมอบ" },
  { label: "ค่าใช้จ่ายร้าน", href: "/admin/expenses", words: "expense ค่าใช้จ่าย รายจ่าย บิล" },
  { label: "เมนูหน้าร้าน (Navbar)", href: "/admin/home/nav", words: "navbar menu เมนู แถบเมนู หัวเว็บ" },
  { label: "เมนูหมวดสินค้า (กล่องแนะนำ)", href: "/admin/home/mega", words: "mega menu เมนูหมวดสินค้า ตัวช่วยเลือกไฟ สินค้าแนะนำ ขายดีอันดับ 1 กล่องแนะนำ" },
  { label: "โลโก้ลูกค้าองค์กร", href: "/admin/home/clients", words: "logo client ลูกค้า องค์กร โรงแรม ความน่าเชื่อถือ trust marquee เลื่อน" },
  { label: "โลโก้และชื่อร้าน", href: "/admin/home/brand", words: "logo brand โลโก้ ชื่อร้าน ตราสินค้า แบรนด์ หัวเว็บ header" },
  { label: "ท้ายเว็บ (Footer)", href: "/admin/home/footer", words: "footer ท้ายเว็บ ส่วนท้าย ลิขสิทธิ์ ลิงก์ช่วยเหลือ หมวดยอดนิยม นโยบาย" },
  { label: "ภาษีถูกหัก ณ ที่จ่าย", href: "/admin/reports/wht", words: "wht withholding หัก ณ ที่จ่าย 50 ทวิ" },
  { label: "ลูกหนี้ค้างชำระ", href: "/admin/reports/receivables", words: "receivable ลูกหนี้ ค้างชำระ ทวง aging" },
  { label: "ปิดยอดประจำวัน", href: "/admin/reports/daily", words: "daily close ปิดยอด รับเงิน" },
  { label: "ผู้ขาย (ซัพพลายเออร์)", href: "/admin/suppliers", words: "supplier vendor ผู้ขาย ซัพพลายเออร์", ownerOnly: true },
  { label: "นับสต็อกทั้งร้าน", href: "/admin/stock/count", words: "stock count นับสต็อก ตรวจนับ" },
  { label: "หมวดยอดนิยม (หน้าแรก)", href: "/admin/home/popular", words: "popular categories หมวดยอดนิยม หน้าแรก การ์ดหมวด" },
  { label: "คู่มือการใช้งาน", href: "/admin/help", words: "help manual คู่มือ วิธีใช้" },
  { label: "รายงานยอดขาย", href: "/admin/reports", words: "reports รายงาน ยอดขาย" },
  { label: "รายงานกำไร", href: "/admin/reports/profit", words: "profit กำไร", ownerOnly: true },
  { label: "งานที่ต้องทำ", href: "/admin/tasks", words: "tasks งาน todo" },
  { label: "การแจ้งเตือน", href: "/admin/notifications", words: "notifications แจ้งเตือน" },
  { label: "บันทึกการใช้งาน", href: "/admin/log", words: "log บันทึก ประวัติ" },
  { label: "ตรวจรูปภาพ", href: "/admin/media", words: "media images รูป รูปย่อ" },
  { label: "ตั้งค่าร้าน", href: "/admin/settings", words: "settings ตั้งค่า", ownerOnly: true },
  { label: "ซื้อคู่กัน (สินค้าแนะนำคู่กัน)", href: "/admin/products/pairs", words: "pairs bundle upsell ซื้อคู่กัน ใช้คู่กัน หม้อแปลง อุปกรณ์เสริม สินค้าหมวดเดียวกัน related" },
  { label: "ขนส่ง & ลิงก์ติดตามพัสดุ", href: "/admin/settings/carriers", words: "carrier tracking ขนส่ง เลขพัสดุ ลิงก์ติดตาม kerry flash ems j&t", ownerOnly: true },
  { label: "สำรองข้อมูล", href: "/admin/backups", words: "backup สำรองข้อมูล", ownerOnly: true },
  { label: "คำขอข้อมูลส่วนบุคคล (PDPA)", href: "/admin/data-requests", words: "pdpa ข้อมูลส่วนบุคคล คำขอ ลบข้อมูล", ownerOnly: true },
  { label: "ผู้ใช้หลังบ้าน", href: "/admin/users", words: "users ผู้ใช้", ownerOnly: true },
];

const money = (s: number) => `฿${(s / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}`;

export async function globalSearch(qRaw: string, admin: CurrentAdmin, per = 5): Promise<SearchHit[]> {
  const q = qRaw.trim().slice(0, 80);
  if (q.length < 2) return [];
  const owner = admin.role === "OWNER";
  const d = phoneDigits(q);
  const phone = d.length >= 4 ? d : null;
  const ci = { contains: q, mode: "insensitive" as const };
  const [orders, docs, customers, products, pos] = await Promise.all([
    prisma.order.findMany({
      where: { OR: [{ orderNo: ci }, { customerName: ci }, ...(phone ? [{ phone: { contains: phone } }] : []), { trackingNo: ci }] },
      orderBy: { createdAt: "desc" }, take: per, select: { orderNo: true, customerName: true, totalSatang: true, status: true },
    }),
    prisma.$queryRaw<{ id: string; type: string; docNo: string | null; name: string | null; grandSatang: number }[]>`
      SELECT "id", "type"::text AS "type", "docNo", "customerSnapshot"->>'name' AS "name", "grandSatang" FROM "SalesDocument"
      WHERE "docNo" ILIKE ${`%${q}%`} OR "customerSnapshot"->>'name' ILIKE ${`%${q}%`}
      ORDER BY "createdAt" DESC LIMIT ${per}`,
    prisma.customer.findMany({
      where: { OR: [{ name: ci }, { code: q }, { contactName: ci }, { email: ci }, { tags: { has: q } }, ...(phone ? [{ phone: { contains: phone } }, { taxId: { contains: phone } }] : []), ...(phone && phone.length >= 9 ? [{ phones: { has: phone } }, { fax: { contains: phone } }] : [])] },
      orderBy: { code: "desc" }, take: per, select: { id: true, code: true, name: true, phone: true, phones: true },
    }),
    prisma.product.findMany({
      where: { OR: [{ sku: ci }, { name: ci }] }, orderBy: [{ isActive: "desc" }, { name: "asc" }], take: per,
      select: { id: true, sku: true, name: true, isActive: true, trackStock: true, stock: true },
    }),
    prisma.purchaseOrder.findMany({ where: { OR: [{ poNo: ci }, { supplierName: ci }] }, orderBy: { createdAt: "desc" }, take: per, select: { id: true, poNo: true, supplierName: true, status: true } }),
  ]);
  const ql = q.toLowerCase();
  const hits: SearchHit[] = [
    ...orders.map((o) => ({ group: "คำสั่งซื้อ", title: o.orderNo, detail: `${o.customerName} · ${money(o.totalSatang)} · ${ORDER_ST[o.status] ?? o.status}`, href: `/admin?tab=ALL&open=${encodeURIComponent(o.orderNo)}` })),
    ...docs.map((x) => ({ group: "เอกสารขาย", title: `${DOC_TH[x.type] ?? x.type} ${x.docNo ?? "ฉบับร่าง"}`, detail: `${x.name ?? "—"} · ${money(Number(x.grandSatang))}`, href: `/admin/docs/${x.type}/${x.id}` })),
    ...customers.map((c) => ({ group: "ลูกค้า", title: `${c.code} · ${c.name}`, detail: customerPhones(c).map(formatPhoneEntry).join(", ") || "ไม่มีเบอร์", href: `/admin/customers/${c.id}` })),
    ...products.map((p) => ({ group: "สินค้า", title: p.name, detail: `${p.sku}${p.isActive ? "" : " · ปิดขาย"}${p.trackStock ? ` · คงเหลือ ${p.stock}` : ""}`, href: `/admin/products/${p.id}` })),
    ...pos.map((p) => ({ group: "ใบสั่งซื้อ", title: p.poNo ?? "ใบสั่งซื้อฉบับร่าง", detail: p.supplierName, href: `/admin/purchase-orders/${p.id}` })),
    ...PAGES.filter((p) => (owner || !p.ownerOnly) && (p.label.toLowerCase().includes(ql) || p.words.toLowerCase().includes(ql)))
      .slice(0, per)
      .map((p) => ({ group: "ไปที่หน้า", title: p.label, detail: p.href, href: p.href })),
  ];
  if (owner) {
    const reqs = await prisma.dataRequest.findMany({ where: { OR: [{ name: ci }, ...(phone ? [{ phone: { contains: phone } }] : []), { email: ci }] }, orderBy: { createdAt: "desc" }, take: 3, select: { id: true, name: true, kind: true } });
    hits.push(...reqs.map((r) => ({ group: "คำขอ PDPA", title: r.name, detail: r.kind, href: `/admin/data-requests/${r.id}` })));
  }
  return hits;
}
