// ใบเสร็จรับเงิน + ใบแจ้งหนี้: "ยกเลิกเพื่อกลับไปแก้ไข" โดยใช้เลขที่เดิม (เจ้าของร้านเลือกแบบ A 2026-12-10 · ใบแจ้งหนี้กฎ ก)
// - เปิดแก้ = ตั้ง editingAt + เหตุผล (สถานะยังเป็น ISSUED → รายงาน/ยอดรับชำระไม่หายระหว่างแก้)
// - บันทึกในตัวแก้ไข = ออกใหม่เลขที่เดิม revision + 1 · ประวัติเก็บสำเนาฉบับเดิมไว้ (event REOPENED.snapshot)
// - ใบเสร็จ/ใบกำกับภาษี (เปิด VAT) ใช้ไม่ได้: สรรพากรให้ยกเลิกแล้วออกใบใหม่เลขใหม่ (ใบแจ้งหนี้ไม่ใช่ใบกำกับภาษี → ได้)
// - ใบแจ้งหนี้: แก้ได้แม้รับชำระ/มีมัดจำแล้ว แต่ยอดใหม่ต้อง ≥ ยอดที่รับแล้ว · ชำระครบแล้วแก้ไม่ได้ · ระหว่างแก้รับชำระไม่ได้
// ไฟล์นี้ไม่แตะฐานข้อมูล (ใช้ได้ทั้ง server และเทสต์)

export const REOPEN_REASONS = ["ชื่อ/ที่อยู่ลูกค้าผิด", "รายการ/ราคาผิด", "วันที่ผิด", "เลขผู้เสียภาษี/สาขาผิด", "ช่องทางชำระเงินผิด"] as const;
export const REOPEN_REASONS_IV = ["ชื่อ/ที่อยู่ลูกค้าผิด", "รายการ/ราคาผิด", "วันครบกำหนดผิด", "เงื่อนไขชำระผิด", "เลขผู้เสียภาษี/สาขาผิด"] as const;
export const reopenReasons = (type: string) => (type === "INVOICE" ? REOPEN_REASONS_IV : REOPEN_REASONS);
/** ชนิดเอกสารที่ยกเลิกเพื่อแก้ไข (เลขเดิม) ได้ */
export const canReopenType = (type: string) => type === "RECEIPT" || type === "INVOICE";

export type ReopenCheck = {
  type: string; status: string; vatMode: string; editingAt?: Date | string | null;
  /** ใบลดหนี้ที่อ้างใบเสร็จนี้ (ออกแล้ว/ฉบับร่าง) */
  creditNotes: number;
  /** ใบแจ้งหนี้: ยอดรวม / รับชำระแล้ว (สตางค์) */
  grandSatang?: number; paidSatang?: number;
};

/** เหตุผลที่เปิดแก้ไม่ได้ (null = เปิดแก้ได้) */
export function reopenBlock(d: ReopenCheck): string | null {
  if (!canReopenType(d.type)) return "ยกเลิกเพื่อแก้ไขได้เฉพาะใบเสร็จรับเงินและใบแจ้งหนี้";
  const what = d.type === "INVOICE" ? "ใบแจ้งหนี้" : "ใบเสร็จ";
  if (d.status === "VOID") return `${what}นี้ยกเลิกแล้ว`;
  if (d.status === "DRAFT") return `${what}นี้ยังไม่ได้ออก — แก้ฉบับร่างได้เลย`;
  if (d.editingAt) return `${what}นี้อยู่ระหว่างแก้ไขแล้ว`;
  if (d.type === "INVOICE") {
    if (d.status === "PAID" || ((d.grandSatang ?? 0) > 0 && (d.paidSatang ?? 0) >= (d.grandSatang ?? 0))) return "ใบแจ้งหนี้นี้ชำระครบแล้ว — แก้ไม่ได้ (ยกเลิกใบเสร็จของงวดที่ต้องการแก้ก่อน)";
    if (d.status !== "ISSUED" && d.status !== "PARTIAL") return "สถานะนี้แก้ไขไม่ได้";
    return null;
  }
  if (d.status !== "ISSUED") return "ใบเสร็จนี้ยังไม่ได้ออก — แก้ฉบับร่างได้เลย";
  if (d.vatMode !== "NONE") return "ใบเสร็จนี้เป็นใบกำกับภาษี (มี VAT) — ตามกฎสรรพากรต้องยกเลิกแล้วออกใบใหม่เลขที่ใหม่ ใช้เลขเดิมไม่ได้";
  if (d.creditNotes > 0) return "ใบเสร็จนี้มีใบลดหนี้อ้างอิงอยู่ — ยกเลิก/ลบใบลดหนี้ก่อน";
  return null;
}

/** ใบแจ้งหนี้: ยอดใหม่ต้องไม่น้อยกว่ายอดที่รับชำระแล้ว (รวมมัดจำ) — null = ใช้ได้ */
export function invoiceAmountError(after: number, paid: number): string | null {
  if (after <= 0) return "ยอดรวมต้องมากกว่า 0 บาท";
  if (after < paid) return `ยอดใหม่ต้องไม่น้อยกว่ายอดที่รับชำระแล้ว ฿${(paid / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} — ถ้าต้องลดยอด ให้ยกเลิกใบเสร็จของงวดนั้นก่อน`;
  return null;
}

export type AmountCtx = {
  /** ยอดเดิมของใบเสร็จ (สตางค์) */
  before: number;
  /** ใบเสร็จจากการรับชำระใบแจ้งหนี้ (ยังไม่ยกเลิก) */
  payment?: { whtSatang: number; invoiceGrand: number; invoicePaid: number } | null;
  /** ใบเสร็จจากคำสั่งซื้อเว็บ (ยอดต้องเท่ายอดคำสั่งซื้อ) */
  fromOrder?: boolean;
  /** ใบเสร็จรับเงินมัดจำ */
  deposit?: boolean;
};

/** ตรวจยอดใหม่ของใบเสร็จที่แก้ไข — null = ใช้ได้ */
export function reopenAmountError(after: number, c: AmountCtx): string | null {
  if (after === c.before) return null;
  const baht = (n: number) => (n / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (after <= 0) return "ยอดรวมต้องมากกว่า 0 บาท";
  if (c.deposit) return `ใบเสร็จรับเงินมัดจำต้องมียอดเท่าเดิม (฿${baht(c.before)}) — ถ้ายอดมัดจำผิด ให้ยกเลิกถาวรแล้วรับมัดจำใหม่`;
  if (c.fromOrder && !c.payment) return `ใบเสร็จของคำสั่งซื้อเว็บต้องมียอดเท่ายอดที่ลูกค้าชำระ (฿${baht(c.before)}) — แก้ได้เฉพาะข้อมูลอื่น`;
  if (c.payment) {
    if (c.payment.whtSatang > 0) return `งวดนี้หักภาษี ณ ที่จ่ายไว้ — ยอดต้องเท่าเดิม (฿${baht(c.before)}) ถ้ายอดผิด ให้ยกเลิกถาวรแล้วรับชำระใหม่`;
    const room = c.payment.invoiceGrand - (c.payment.invoicePaid - c.before);
    if (after > room) return `ยอดใหม่เกินยอดค้างของใบแจ้งหนี้ (รับได้สูงสุด ฿${baht(room)})`;
  }
  return null;
}

/** สถานะใบแจ้งหนี้หลังปรับยอดรับชำระ */
export function invoiceStatusAfter(status: string, paid: number, grand: number) {
  if (status === "VOID") return "VOID" as const;
  return paid <= 0 ? ("ISSUED" as const) : paid >= grand ? ("PAID" as const) : ("PARTIAL" as const);
}

// ---------------------------------------------------------------------------
// สำเนาฉบับเดิม (เก็บใน event REOPENED.snapshot)
// ---------------------------------------------------------------------------
export const SNAP_FIELDS = [
  "customerSnapshot", "issueDate", "signDate", "dueDate", "showTerms", "showPayBox", "subtotalSatang", "discountSatang", "vatMode", "vatRateBp", "vatSatang", "grandSatang",
  "paymentMethod", "paymentTerms", "carrier", "note", "issuer", "signImage", "showBank", "revision",
] as const;
const DATE_FIELDS = new Set(["issueDate", "signDate", "dueDate"]);
export const SNAP_ITEM_FIELDS = ["sortOrder", "productId", "sku", "name", "detail", "unit", "qtyMilli", "priceSatang", "discountSatang", "image"] as const;

export type DocSnapshot = { v: 1; doc: Record<string, unknown>; items: Record<string, unknown>[] };

export function makeSnapshot(d: Record<string, unknown>, items: Record<string, unknown>[]): DocSnapshot {
  const doc: Record<string, unknown> = {};
  for (const k of SNAP_FIELDS) if (k in d) doc[k] = d[k] instanceof Date ? (d[k] as Date).toISOString() : d[k];
  return { v: 1, doc, items: items.map((i) => Object.fromEntries(SNAP_ITEM_FIELDS.filter((k) => k in i).map((k) => [k, i[k]]))) };
}

/** อ่านสำเนากลับ (วันที่เป็น Date) — ข้อมูลผิดรูปแบบ = null */
export function readSnapshot(v: unknown): { doc: Record<string, unknown>; items: Record<string, unknown>[] } | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const s = v as Partial<DocSnapshot>;
  if (s.v !== 1 || !s.doc || typeof s.doc !== "object" || !Array.isArray(s.items)) return null;
  const doc: Record<string, unknown> = {};
  for (const k of SNAP_FIELDS) {
    if (!(k in s.doc)) continue;
    const x = (s.doc as Record<string, unknown>)[k];
    doc[k] = DATE_FIELDS.has(k) && typeof x === "string" ? new Date(x) : x;
  }
  const items = s.items.filter((i) => i && typeof i === "object" && typeof (i as { name?: unknown }).name === "string").map((i) => ({ ...(i as Record<string, unknown>), product: null }));
  return { doc, items };
}
