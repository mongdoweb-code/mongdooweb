"use server";
// การดำเนินการกับคำสั่งซื้อในหลังบ้าน — ทุก action ตรวจ session และตรวจสถานะปัจจุบันก่อนเปลี่ยน
// (updateMany + where status = สถานะที่คาดไว้ ภายใน transaction กันแอดมินสองคนกดพร้อมกัน)
// ทุกการเปลี่ยนแปลงบันทึก OrderEvent (ลูกค้า/ประวัติ) + AdminLog (บันทึกการใช้งาน) · สต็อกเปลี่ยนผ่าน src/lib/stock.ts เท่านั้น
import { redirect } from "next/navigation";
import { after } from "next/server";
import { activeCarrierNames } from "@/lib/carriers";
import { getCarriers } from "@/lib/carriers-db";
import { diffOf, logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireAdmin, requireOwner } from "@/lib/auth";
import {
  ADMIN_SOURCES, CANCEL_REASONS, CANCELLABLE, EDITABLE, REFUND_REASONS, REFUNDABLE, REJECT_REASONS, TRACKING_RE,
  checkShipRows, nextPending, normTracking, restockLines, type ShipRow,
} from "@/lib/admin-orders";
import { parseCsv } from "@/lib/csv";
import { releaseCouponTx } from "@/lib/coupons";
import { customerFromOrder } from "@/lib/docs";
import { sendOrderEmail } from "@/lib/email";
import { bahtText, phoneDigits } from "@/lib/format";
import { makeOrderNo, newPublicToken, validateAddress, validateTaxInvoice } from "@/lib/orders";
import { afterOrderPaid, confirmOrderPaidTx, type ConfirmResult } from "@/lib/order-confirm";
import { unitPriceSatang } from "@/lib/pricing";
import { quoteShipping } from "@/lib/shipping";
import { prisma } from "@/lib/prisma";
import { getSettings, shipConfig } from "@/lib/settings";
import { moveStock } from "@/lib/stock";
import { BULK_TARGETS, NEEDS_NOTE, STATUS_LABEL, TO_SHIP, canMoveDirect } from "@/lib/order-status";
import { Prisma, type OrderStatus } from "../../../../generated/prisma/client";

type Tx = Prisma.TransactionClient;
const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);

/** query string กลับไปหน้าเดิม — รับเฉพาะรูปแบบ ?a=b&c=d กัน redirect ไปเว็บอื่น */
function backTo(f: FormData, patch: Record<string, string | null> = {}) {
  const raw = str(f, "ret", 500);
  const qs = new URLSearchParams(/^\?[\w=&%.+\-]*$/.test(raw) ? raw.slice(1) : "");
  for (const k of ["mode", "err", "done", "refunded", "created", "edited"]) qs.delete(k);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) qs.delete(k);
    else qs.set(k, v);
  }
  const s = qs.toString();
  return `/admin${s ? `?${s}` : ""}`;
}

/** เปลี่ยนสถานะแบบมีเงื่อนไข (คืน id ของคำสั่งซื้อเมื่อสำเร็จ) */
async function transition(tx: Tx, orderNo: string, from: OrderStatus[], data: Prisma.OrderUpdateManyMutationInput) {
  const o = await tx.order.findUnique({ where: { orderNo }, select: { id: true } });
  if (!o) return null;
  const r = await tx.order.updateMany({ where: { id: o.id, status: { in: from } }, data });
  return r.count === 1 ? o.id : null;
}

/**
 * ยืนยันการรับเงิน: ตัวจริงอยู่ที่ src/lib/order-confirm.ts (ใช้ร่วมกับ COD และใบแจ้งหนี้ที่ชำระครบ)
 * สถานะ PAID + ตัดสต็อก + ผูกลูกค้า + บันทึกต้นทุน ใน transaction เดียว
 */
const confirmPaid = (tx: Tx, orderNo: string, from: OrderStatus[], adminId: string, note: string) =>
  confirmOrderPaidTx(tx, { orderNo, from, adminId, note });

// ---------------------------------------------------------------------------
// ตรวจสลิป
// ---------------------------------------------------------------------------

export async function approveOrder(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const done = await prisma.$transaction((tx) => confirmPaid(tx, orderNo, ["PENDING_VERIFICATION"], admin.id, "ยืนยันการชำระเงิน"));
  if (done) {
    afterOrderPaid(done);
    await logAdmin(admin.id, "ORDER", `อนุมัติการชำระเงิน ${orderNo}`);
  }
  // ไปคำสั่งซื้อที่รอตรวจถัดไปอัตโนมัติ (ลดคลิกตอนเคลียร์คิว)
  const next = await nextPending(orderNo);
  redirect(backTo(f, { open: next ?? orderNo, done: next ? null : "1" }));
}

export async function rejectOrder(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const reason = REJECT_REASONS.includes(str(f, "reason", 100)) ? str(f, "reason", 100) : REJECT_REASONS.at(-1)!;
  const extra = str(f, "note", 300);
  const full = reason + (extra ? ` — ${extra}` : "");
  const ok = await prisma.$transaction(async (tx) => {
    const id = await transition(tx, orderNo, ["PENDING_VERIFICATION"], { status: "REJECTED", rejectReason: full });
    if (!id) return false;
    await tx.paymentSlip.updateMany({ where: { orderId: id, status: "PENDING" }, data: { status: "REJECTED" } });
    await tx.orderEvent.create({ data: { orderId: id, type: "REJECTED", note: full, adminId: admin.id } });
    return true;
  });
  if (ok) await logAdmin(admin.id, "ORDER", `ปฏิเสธสลิป ${orderNo}: ${full}`);
  const next = await nextPending(orderNo);
  redirect(backTo(f, { open: next ?? orderNo, done: next ? null : "1" }));
}

export async function reopenOrder(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const ok = await prisma.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { orderNo }, select: { id: true } });
    const slip = o && (await tx.paymentSlip.findFirst({ where: { orderId: o.id }, orderBy: { uploadedAt: "desc" } }));
    if (!o || !slip) return false;
    const id = await transition(tx, orderNo, ["REJECTED"], { status: "PENDING_VERIFICATION", rejectReason: null });
    if (!id) return false;
    await tx.paymentSlip.update({ where: { id: slip.id }, data: { status: "PENDING" } });
    await tx.orderEvent.create({ data: { orderId: id, type: "REOPENED", note: "กลับมาตรวจสลิปอีกครั้ง", adminId: admin.id } });
    return true;
  });
  if (ok) await logAdmin(admin.id, "ORDER", `กลับมาตรวจสลิป ${orderNo} อีกครั้ง`);
  redirect(backTo(f, { open: orderNo }));
}

/** บันทึกรับชำระเอง (ลูกค้าโอน/จ่ายเงินสดโดยไม่แนบสลิปผ่านเว็บ) — ตัดสต็อกเหมือนอนุมัติ */
export async function markPaid(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const method = ["โอนเงินผ่านธนาคาร", "QR PromptPay", "เงินสด", "อื่นๆ"].includes(str(f, "method", 40)) ? str(f, "method", 40) : "อื่นๆ";
  const note = str(f, "note", 200);
  if (!note) redirect(backTo(f, { open: orderNo, mode: "pay", err: "paynote" }));
  const text = `บันทึกรับชำระโดยแอดมิน (${method}) — ${note}`;
  const done = await prisma.$transaction((tx) => confirmPaid(tx, orderNo, ["AWAITING_SLIP", "REJECTED"], admin.id, text));
  if (done) {
    afterOrderPaid(done);
    await logAdmin(admin.id, "ORDER", `${orderNo}: ${text}`);
  }
  redirect(backTo(f, { open: orderNo }));
}

// ---------------------------------------------------------------------------
// จัดส่ง
// ---------------------------------------------------------------------------

async function ship(tx: Tx, orderNo: string, carrier: string, trackingNo: string, adminId: string) {
  const id = await transition(tx, orderNo, TO_SHIP, { status: "SHIPPED", carrier, trackingNo, shippedAt: new Date() });
  if (id) await tx.orderEvent.create({ data: { orderId: id, type: "SHIPPED", note: `${carrier} · ${trackingNo}`, adminId } });
  return !!id;
}

export async function shipOrder(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const names = activeCarrierNames(await getCarriers());
  const carrier = names.includes(str(f, "carrier", 60)) ? str(f, "carrier", 60) : names[0];
  const trackingNo = normTracking(str(f, "trackingNo", 40));
  if (!TRACKING_RE.test(trackingNo)) redirect(backTo(f, { open: orderNo, err: "tracking" }));
  if (await prisma.$transaction((tx) => ship(tx, orderNo, carrier, trackingNo, admin.id))) {
    after(() => sendOrderEmail(orderNo, "SHIPPED"));
    await logAdmin(admin.id, "ORDER", `จัดส่ง ${orderNo} (${carrier} · ${trackingNo})`);
  }
  redirect(backTo(f, { open: orderNo }));
}

/** รับที่ร้าน: ลูกค้ามารับสินค้าแล้ว → ปิดคำสั่งซื้อเป็น "จัดส่งแล้ว" (ไม่มีขนส่ง/เลขพัสดุ) */
const PICKUP_CARRIER = "รับที่ร้าน";
export async function pickupOrder(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const note = str(f, "note", 200);
  const ok = await prisma.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { orderNo }, select: { id: true } });
    if (!o) return false;
    const r = await tx.order.updateMany({
      where: { id: o.id, status: { in: TO_SHIP }, shippingMethod: "pickup" },
      data: { status: "SHIPPED", carrier: PICKUP_CARRIER, trackingNo: null, shippedAt: new Date() },
    });
    if (r.count !== 1) return false;
    await tx.orderEvent.create({ data: { orderId: o.id, type: "SHIPPED", note: `ลูกค้ารับสินค้าที่ร้านแล้ว${note ? ` — ${note}` : ""}`, adminId: admin.id } });
    return true;
  });
  if (ok) {
    after(() => sendOrderEmail(orderNo, "SHIPPED"));
    await logAdmin(admin.id, "ORDER", `ลูกค้ารับสินค้าที่ร้าน ${orderNo}${note ? ` (${note})` : ""}`);
  }
  redirect(backTo(f, { open: orderNo }));
}

export type ShipCsvState = { error?: string; rows?: ShipRow[]; csv?: string; ok?: string };

async function readCsvInput(f: FormData) {
  const file = f.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 1024 * 1024) return { text: "", error: "ไฟล์ใหญ่เกิน 1 MB" };
    return { text: await file.text() };
  }
  return { text: str(f, "csv", 500_000) };
}

/** ขั้นที่ 1: อัปโหลด CSV เลขพัสดุ → ตรวจทุกแถวก่อนบันทึก */
export async function previewShipCsv(_prev: ShipCsvState, f: FormData): Promise<ShipCsvState> {
  await requireAdmin();
  const { text, error } = await readCsvInput(f);
  if (error) return { error };
  const { rows, error: perr } = parseCsv(text);
  if (perr) return { error: perr };
  if (!rows.length) return { error: "ไม่พบข้อมูลในไฟล์ — แถวแรกต้องเป็นหัวคอลัมน์ orderNo,carrier,trackingNo" };
  if (rows.length > 500) return { error: "นำเข้าได้ครั้งละไม่เกิน 500 แถว" };
  return { rows: await checkShipRows(rows), csv: text };
}

/** ขั้นที่ 2: ยืนยัน — ตรวจซ้ำอีกครั้ง แล้วบันทึกเฉพาะแถวที่ถูกต้อง (แต่ละรายการมีเงื่อนไขสถานะ "รอจัดส่ง") */
export async function applyShipCsv(_prev: ShipCsvState, f: FormData): Promise<ShipCsvState> {
  const admin = await requireAdmin();
  const text = str(f, "csv", 500_000);
  const { rows, error } = parseCsv(text);
  if (error || !rows.length) return { error: error ?? "ไม่พบข้อมูล" };
  const checked = await checkShipRows(rows);
  let done = 0;
  const shipped: string[] = [];
  for (const r of checked.filter((x) => !x.error)) {
    if (await prisma.$transaction((tx) => ship(tx, r.orderNo, r.carrier, r.trackingNo, admin.id))) {
      done++;
      shipped.push(r.orderNo);
    }
  }
  if (done) {
    after(async () => {
      for (const no of shipped) await sendOrderEmail(no, "SHIPPED");
    });
    await logAdmin(admin.id, "ORDER", `บันทึกเลขพัสดุจาก CSV ${done} รายการ: ${shipped.join(", ")}`);
  }
  const skipped = checked.length - done;
  return { ok: `บันทึกเลขพัสดุแล้ว ${done} รายการ${skipped ? ` · ข้าม ${skipped} แถวที่ไม่ผ่านการตรวจ` : ""}`, rows: checked, csv: text };
}

// ---------------------------------------------------------------------------
// ยกเลิก / คืนเงิน
// ---------------------------------------------------------------------------

function reasonOf(f: FormData, list: string[]) {
  const r = str(f, "reason", 100);
  const reason = list.includes(r) ? r : list.at(-1)!;
  const extra = str(f, "note", 300);
  return reason + (extra ? ` — ${extra}` : "");
}

/** ยกเลิกคำสั่งซื้อที่ยังไม่ได้รับเงิน (ไม่มีสต็อกต้องคืน) */
export async function cancelOrder(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const why = reasonOf(f, CANCEL_REASONS);
  const ok = await prisma.$transaction(async (tx) => {
    const id = await transition(tx, orderNo, CANCELLABLE, { status: "CANCELLED", cancelReason: why });
    if (!id) return false;
    // ยังไม่ได้รับเงิน → คืนสิทธิ์คูปองให้ลูกค้า
    const coupon = await releaseCouponTx(tx, id);
    await tx.orderEvent.create({ data: { orderId: id, type: "CANCELLED", note: `ยกเลิกคำสั่งซื้อ — ${why}${coupon ? ` · คืนสิทธิ์คูปอง ${coupon}` : ""}`, adminId: admin.id } });
    return true;
  });
  if (ok) await logAdmin(admin.id, "ORDER", `ยกเลิกคำสั่งซื้อ ${orderNo}: ${why}`);
  redirect(backTo(f, { open: orderNo }));
}

/**
 * ยกเลิกคำสั่งซื้อที่ชำระแล้ว/จัดส่งแล้ว + คืนเงิน (เจ้าของร้านเท่านั้น)
 * คืนสต็อกตามที่ตัดไปจริง (ติ๊กออกได้ เช่น ของเสียหาย/ไม่ได้คืน) · ใบเสร็จที่เกี่ยวข้องต้องยกเลิกเองในเอกสารขาย (ระบบแจ้งเตือนให้)
 */
export async function refundOrder(f: FormData) {
  const admin = await requireOwner();
  const orderNo = str(f, "orderNo", 40);
  const why = reasonOf(f, REFUND_REASONS);
  const restock = f.get("restock") === "on";
  const o = await prisma.order.findUnique({ where: { orderNo }, select: { totalSatang: true } });
  if (!o) redirect("/admin");
  const amt = Number(str(f, "amount", 20).replace(/[,\s฿]/g, ""));
  const amountSatang = Math.round(amt * 100);
  if (!(amountSatang >= 0 && amountSatang <= o.totalSatang)) redirect(backTo(f, { open: orderNo, mode: "refund", err: "amount" }));
  const ref = str(f, "ref", 100);
  const result = await prisma.$transaction(async (tx) => {
    const id = await transition(tx, orderNo, REFUNDABLE, { status: "CANCELLED", cancelReason: why, refundedAt: new Date(), holdReason: null });
    if (!id) return null;
    const moves = restock
      ? await moveStock(tx, await restockLines(tx, id, orderNo), { reason: "CANCEL", ref: orderNo, adminId: admin.id, note: `คืนสต็อกจากการยกเลิก — ${why}` })
      : [];
    const refundNote = `คืนเงิน ${bahtText(amountSatang)}${ref ? ` (อ้างอิง ${ref})` : ""} — ${why}`;
    await tx.orderEvent.create({ data: { orderId: id, type: "REFUNDED", note: refundNote, adminId: admin.id } });
    await tx.orderEvent.create({
      data: { orderId: id, type: "CANCELLED", note: `ยกเลิกคำสั่งซื้อหลังชำระเงิน${restock ? ` · คืนสต็อก ${moves.reduce((n, m) => n + m.change, 0)} ชิ้น` : " · ไม่คืนสต็อก"}`, adminId: admin.id },
    });
    return { moves, refundNote };
  });
  if (result) {
    if (result.moves.length) refreshStorefront();
    await logAdmin(admin.id, "ORDER", `ยกเลิก+คืนเงิน ${orderNo}: ${result.refundNote}`);
  }
  redirect(backTo(f, { open: orderNo, refunded: result ? "1" : null }));
}

// ---------------------------------------------------------------------------
// แก้ไขก่อนจัดส่ง / โน้ต
// ---------------------------------------------------------------------------

export type OrderFormState = { error?: string; fields?: string[] };

type TaxIn = { want?: boolean; kind?: string; name?: string; taxId?: string; branch?: string; address?: string };
const TAX_FIELD: Record<string, string> = { tiName: "tax.name", tiTaxId: "tax.taxId", tiBranch: "tax.branch", tiAddr: "tax.address" };
/** ตรวจข้อมูลใบกำกับภาษีด้วยกติกาเดียวกับหน้าชำระเงิน (validateTaxInvoice) — null = ไม่ขอ */
function checkTax(t: TaxIn | undefined): { value: Prisma.InputJsonValue | null; bad: string[]; messages: string[] } {
  if (!t?.want) return { value: null, bad: [], messages: [] };
  const v = validateTaxInvoice({ ...t, kind: t.kind === "PERSON" ? "PERSON" : "COMPANY" });
  if (!v.ok) return { value: null, bad: v.fields.map((k) => TAX_FIELD[k] ?? k), messages: Object.values(v.messages) };
  return { value: v.value as Prisma.InputJsonValue | null, bad: [], messages: [] };
}

const PICKUP_ADDR = "รับสินค้าที่ร้าน";
/**
 * ตรวจผู้รับด้วยกติกาเดียวกับหน้าชำระเงิน (validateAddress: เบอร์ไทย, 77 จังหวัด, รหัสไปรษณีย์ตรงจังหวัด)
 * รับที่ร้าน: บังคับเฉพาะชื่อ/เบอร์/อีเมล — ที่อยู่ไม่บังคับ แต่ถ้ากรอกจังหวัด/รหัสไปรษณีย์มาต้องถูกต้อง
 */
function checkRecipient(raw: Record<string, unknown>, pickup: boolean) {
  const s = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : "");
  const filled = { ...raw };
  if (pickup) {
    if (!s("addr")) filled.addr = PICKUP_ADDR;
    if (!s("sub")) filled.sub = "--";
    if (!s("dist")) filled.dist = "--";
  }
  const v = validateAddress(filled);
  if (v.ok) {
    const value = pickup ? { ...v.value, sub: s("sub") ? v.value.sub : "", dist: s("dist") ? v.value.dist : "" } : v.value;
    return { ok: true as const, value, fields: [] as string[], messages: [] as string[] };
  }
  const skip = pickup ? new Set([...(s("prov") ? [] : ["prov"]), ...(s("zip") ? [] : ["zip"])]) : new Set<string>();
  const fields = v.fields.filter((k) => !skip.has(k));
  if (fields.length) return { ok: false as const, fields, messages: fields.map((k) => v.messages[k]) };
  // รับที่ร้านโดยไม่กรอกจังหวัด/รหัสไปรษณีย์: ใช้ค่าที่ผ่านการตรวจช่องอื่นแล้ว
  const text = (k: string, max: number) => s(k).replace(/\s+/g, " ").slice(0, max);
  return {
    ok: true as const,
    fields: [] as string[],
    messages: [] as string[],
    value: {
      name: text("name", 120), phone: text("phone", 20), email: text("email", 160), addr: text("addr", 300) || PICKUP_ADDR,
      sub: text("sub", 120), dist: text("dist", 120), prov: text("prov", 120), zip: text("zip", 5), note: s("note").slice(0, 500),
    },
  };
}

/** ข้อความผิดภาษาไทยของทุกช่อง (ไม่ซ้ำ) */
const errorText = (msgs: string[]) => (msgs.length ? `กรุณาแก้ไข: ${[...new Set(msgs)].join(" · ")}` : "กรุณาตรวจช่องที่มีกรอบสีแดง");

const FIELD_TH: Record<string, string> = {
  customerName: "ชื่อผู้รับ", phone: "เบอร์โทร", email: "อีเมล", addressLine: "ที่อยู่", subdistrict: "ตำบล/แขวง", district: "อำเภอ/เขต",
  province: "จังหวัด", postalCode: "รหัสไปรษณีย์", note: "หมายเหตุ",
};

export async function editOrder(_prev: OrderFormState, f: FormData): Promise<OrderFormState> {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  let payload: Record<string, unknown> & { tax?: TaxIn };
  try {
    payload = JSON.parse(str(f, "data", 20_000));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง" };
  }
  const cur = await prisma.order.findUnique({ where: { orderNo }, select: { shippingMethod: true } });
  const v = checkRecipient(payload, cur?.shippingMethod === "pickup");
  const tax = checkTax(payload.tax);
  const bad = [...v.fields, ...tax.bad];
  if (!v.ok || bad.length) return { error: errorText([...v.messages, ...tax.messages]), fields: bad };
  const a = v.value;
  const data = {
    customerName: a.name, phone: phoneDigits(a.phone), email: a.email || null, addressLine: a.addr, subdistrict: a.sub, district: a.dist,
    province: a.prov, postalCode: a.zip, note: a.note || null,
  };
  const res = await prisma.$transaction(async (tx) => {
    const old = await tx.order.findUnique({ where: { orderNo } });
    if (!old) return { error: "ไม่พบคำสั่งซื้อ" };
    if (!EDITABLE.includes(old.status)) return { error: "คำสั่งซื้อนี้จัดส่งหรือยกเลิกแล้ว แก้ไขไม่ได้" };
    const diff = (Object.keys(data) as (keyof typeof data)[])
      .filter((k) => (old[k] ?? "") !== (data[k] ?? ""))
      .map((k) => `${FIELD_TH[k]}: ${old[k] || "—"} → ${data[k] || "—"}`);
    const taxChanged = JSON.stringify(old.taxInvoice ?? null) !== JSON.stringify(tax.value);
    if (taxChanged) diff.push(tax.value ? "แก้ข้อมูลใบกำกับภาษี" : "ลบข้อมูลใบกำกับภาษี");
    if (!diff.length) return { same: true };
    const r = await tx.order.updateMany({
      where: { id: old.id, status: { in: EDITABLE } },
      data: { ...data, taxInvoice: tax.value ?? Prisma.DbNull },
    });
    if (r.count !== 1) return { error: "คำสั่งซื้อนี้จัดส่งหรือยกเลิกแล้ว แก้ไขไม่ได้" };
    const note = `แก้ไขข้อมูล — ${diff.join(" · ")}`.slice(0, 1000);
    await tx.orderEvent.create({ data: { orderId: old.id, type: "EDITED", note, adminId: admin.id } });
    return { note, diff: diffOf(old, { ...data, taxInvoice: tax.value }) };
  });
  if ("error" in res) return { error: res.error };
  if ("note" in res && res.note) await logAdmin(admin.id, "ORDER", `${orderNo}: ${res.note}`, { entity: `Order:${orderNo}`, diff: res.diff });
  redirect(backTo(f, { open: orderNo, edited: "note" in res ? "1" : null }));
}

/** โน้ตภายใน — ลูกค้าไม่เห็น (หน้าติดตามคำสั่งซื้อไม่แสดง event ชนิด NOTE) */
export async function addOrderNote(f: FormData) {
  const admin = await requireAdmin();
  const orderNo = str(f, "orderNo", 40);
  const text = str(f, "text", 500);
  const o = await prisma.order.findUnique({ where: { orderNo }, select: { id: true } });
  if (text && o) await prisma.orderEvent.create({ data: { orderId: o.id, type: "NOTE", note: text, adminId: admin.id } });
  redirect(backTo(f, { open: orderNo }));
}

// ---------------------------------------------------------------------------
// สร้างคำสั่งซื้อจากหลังร้าน (ลูกค้าสั่งทางโทร/LINE/หน้าร้าน)
// ---------------------------------------------------------------------------

export type ManualPayload = {
  customerId?: string; name: string; phone: string; email?: string; addr: string; sub: string; dist: string; prov: string; zip: string; note?: string;
  source: string; items: { productId: string; qty: number | string; price: string }[];
  shipping: "std" | "express" | "custom" | "pickup"; shippingFee?: string;
  paid: boolean; payMethod?: string; payNote?: string; tax?: TaxIn;
};

const toSatang = (s: unknown) => {
  const n = Number(String(s ?? "").replace(/[,\s฿]/g, ""));
  return Number.isFinite(n) && n >= 0 && n < 10_000_000 ? Math.round(n * 100) : NaN;
};

export async function createManualOrder(_prev: OrderFormState, f: FormData): Promise<OrderFormState> {
  const admin = await requireAdmin();
  let p: ManualPayload;
  try {
    p = JSON.parse(str(f, "data", 50_000));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง" };
  }
  const pickup = p.shipping === "pickup";
  // รับที่ร้าน: ไม่บังคับที่อยู่
  const v = checkRecipient(p as unknown as Record<string, unknown>, pickup);
  const bad: string[] = [...v.fields];
  const tax = checkTax(p.tax);
  bad.push(...tax.bad);

  // รายการสินค้า: ราคาตั้งเองได้ (ราคาตกลงทางโทร) แต่ตรวจที่ server ทุกช่อง
  // ช่องราคาว่าง = ราคาขายจริงตามจำนวน (ราคาลดตามช่วงเวลา/ราคาขายส่ง — unitPriceSatang แบบเดียวกับหน้าร้าน)
  const lines = (Array.isArray(p.items) ? p.items : []).slice(0, 60);
  if (!lines.length) return { error: "กรุณาเพิ่มสินค้าอย่างน้อย 1 รายการ", fields: [...bad, "items"] };
  const products = await prisma.product.findMany({ where: { id: { in: lines.map((l) => String(l.productId)) }, isService: false } });
  const byId = new Map(products.map((x) => [x.id, x]));
  const items: { productId: string; nameSnapshot: string; priceSatang: number; qty: number }[] = [];
  const merged = new Map<string, { qty: number; price: number | null; i: number }>();
  for (const [i, l] of lines.entries()) {
    const prod = byId.get(String(l.productId));
    const qty = Math.floor(Number(l.qty));
    const blank = String(l.price ?? "").trim() === "";
    const price = blank ? null : toSatang(l.price);
    if (!prod) return { error: `รายการที่ ${i + 1}: ไม่พบสินค้า`, fields: [...bad, `item.${i}`] };
    if (!(qty >= 1 && qty <= 999)) return { error: `"${prod.name}": จำนวนต้องเป็น 1–999`, fields: [...bad, `item.${i}`] };
    if (price !== null && (Number.isNaN(price) || price <= 0)) return { error: `"${prod.name}": กรุณาใส่ราคาต่อหน่วยมากกว่า 0`, fields: [...bad, `item.${i}`] };
    const m = merged.get(prod.id);
    if (m && m.price !== price) return { error: `"${prod.name}" อยู่ในรายการซ้ำด้วยราคาต่างกัน`, fields: [...bad, `item.${i}`] };
    merged.set(prod.id, { qty: (m?.qty ?? 0) + qty, price, i: m?.i ?? i });
  }
  for (const [id, m] of merged) {
    const prod = byId.get(id)!;
    if (prod.trackStock && prod.stock < m.qty)
      return { error: `"${prod.name}" สต็อกไม่พอ (เหลือ ${prod.stock} ชิ้น) — รับของเข้าที่หน้าสต็อกก่อน หรือแก้จำนวน`, fields: bad };
    const price = m.price ?? unitPriceSatang(prod, m.qty);
    if (price <= 0) return { error: `"${prod.name}" เป็นสินค้าสอบถามราคา — กรุณาใส่ราคาต่อหน่วย`, fields: [...bad, `item.${m.i}`] };
    items.push({ productId: id, nameSnapshot: prod.name, priceSatang: price, qty: m.qty });
  }
  if (bad.length || !v.ok) return { error: errorText([...v.messages, ...tax.messages]), fields: bad };

  const s = await getSettings();
  const subtotalSatang = items.reduce((a, i) => a + i.priceSatang * i.qty, 0);
  let shippingSatang = 0;
  let remoteFeeSatang = 0;
  let shippingName = "รับสินค้าที่ร้าน";
  let shippingMethod: string = p.shipping;
  if (p.shipping === "custom") {
    shippingSatang = toSatang(p.shippingFee);
    if (Number.isNaN(shippingSatang)) return { error: "ค่าส่งไม่ถูกต้อง", fields: ["shippingFee"] };
    shippingName = "ค่าส่ง (กำหนดเอง)";
  } else if (!pickup) {
    // คำนวณแบบเดียวกับหน้าชำระเงิน: ขั้นค่าส่งตามยอด (+ ส่งด่วน) + น้ำหนักรวม + พื้นที่ห่างไกลตามรหัสไปรษณีย์ผู้รับ
    const totalGram = items.reduce((g, i) => g + Math.max(0, byId.get(i.productId)!.weightGram ?? 0) * i.qty, 0);
    const q = quoteShipping(shipConfig(s), { method: p.shipping === "express" ? "express" : "std", subtotalSatang, totalGram, zip: v.value.zip });
    shippingMethod = q.method;
    shippingSatang = q.shippingSatang;
    remoteFeeSatang = q.remoteSatang;
    shippingName = q.method === "express" ? "ส่งด่วน" : "ส่งธรรมดา";
  }
  const source = ADMIN_SOURCES.includes(p.source) ? p.source : "อื่นๆ";
  const payMethod = ["โอนเงินผ่านธนาคาร", "QR PromptPay", "เงินสด", "อื่นๆ"].includes(String(p.payMethod)) ? String(p.payMethod) : "โอนเงินผ่านธนาคาร";
  const a = v.value;
  const data = {
    customerName: a.name, phone: phoneDigits(a.phone), email: a.email || null, addressLine: a.addr, subdistrict: a.sub, district: a.dist,
    province: a.prov, postalCode: a.zip, note: a.note || null,
    subtotalSatang, shippingMethod, shippingName, shippingSatang, remoteFeeSatang, totalSatang: subtotalSatang + shippingSatang,
    channel: "ADMIN", taxInvoice: tax.value ?? Prisma.DbNull,
  };

  let orderNo = "";
  let confirmed: ConfirmResult | null = null;
  for (let attempt = 0; attempt < 10 && !orderNo; attempt++) {
    const no = makeOrderNo();
    try {
      confirmed = await prisma.$transaction(async (tx) => {
        const o = await tx.order.create({
          data: {
            // โทเคนลับสำหรับลิงก์ดู/พิมพ์ใบสั่งซื้อ (U24) เหมือนคำสั่งซื้อจากหน้าเว็บ
            ...data, orderNo: no, publicToken: newPublicToken(), status: "AWAITING_SLIP", items: { create: items },
            events: { create: { type: "CREATED", note: `สร้างโดยแอดมิน · ลูกค้าสั่งทาง${source}`, adminId: admin.id } },
          },
        });
        // ผูกกับลูกค้า (เลือกไว้ หรือจับคู่ด้วยเบอร์โทร / สร้างใหม่)
        const chosen = p.customerId ? await tx.customer.findUnique({ where: { id: String(p.customerId) } }) : null;
        const c = chosen ?? (await customerFromOrder(tx, { ...o, customerId: null }));
        await tx.order.update({ where: { id: o.id }, data: { customerId: c.id } });
        if (!p.paid) return null;
        return confirmPaid(tx, no, ["AWAITING_SLIP"], admin.id, `ชำระแล้ว (${payMethod})${p.payNote ? ` — ${String(p.payNote).slice(0, 200)}` : ""}`);
      });
      orderNo = no;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
  if (!orderNo) return { error: "สร้างเลขที่คำสั่งซื้อไม่สำเร็จ กรุณาลองใหม่" };
  afterOrderPaid(confirmed, { email: false });
  await logAdmin(admin.id, "ORDER", `สร้างคำสั่งซื้อ ${orderNo} (ทาง${source}) ยอด ${bahtText(data.totalSatang)}${p.paid ? " · ชำระแล้ว" : " · รอชำระ"}`);
  redirect(`/admin?tab=ALL&open=${encodeURIComponent(orderNo)}&created=1`);
}

/** ค้นหาลูกค้าเดิม (ช่องเลือกลูกค้าในหน้าสร้างคำสั่งซื้อ) */
export async function findCustomers(q: string) {
  await requireAdmin();
  const t = String(q ?? "").trim().slice(0, 60);
  if (t.length < 2) return [];
  const digits = phoneDigits(t);
  const list = await prisma.customer.findMany({
    where: {
      OR: [
        { name: { contains: t, mode: "insensitive" } },
        { code: t },
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }, { taxId: { contains: digits } }] : []),
        ...(digits.length >= 9 ? [{ phones: { has: digits } }] : []), // เบอร์อื่นของลูกค้า
      ],
    },
    take: 8,
    orderBy: { updatedAt: "desc" },
  });
  return list.map((c) => ({
    id: c.id, code: c.code, name: c.name, phone: c.phone ?? "", email: c.email ?? "", addr: c.addressLine ?? "", sub: c.subdistrict ?? "",
    dist: c.district ?? "", prov: c.province ?? "", zip: c.postalCode ?? "", kind: c.kind, taxId: c.taxId ?? "", branch: c.branch ?? "",
  }));
}

// ---------------------------------------------------------------------------
// เมนูเปลี่ยนสถานะ (รายการ + หน้ารายละเอียด) — เฉพาะการเปลี่ยนที่ไม่กระทบเงิน/สต็อก (DIRECT_MOVES ใน src/lib/order-status.ts)
// การเปลี่ยนอื่น (อนุมัติ/รับชำระ/จัดส่ง/ยกเลิก/คืนเงิน) ใช้ฟอร์มเดิมในหน้ารายละเอียด
// ---------------------------------------------------------------------------

export type StatusResult = { ok?: string; error?: string };

/** เปลี่ยนสถานะหนึ่งรายการใน transaction — from = สถานะที่แอดมินเห็นตอนกด (กันกดพร้อมกัน) */
async function moveStatusTx(tx: Tx, orderNo: string, from: OrderStatus, to: OrderStatus, note: string, adminId: string): Promise<string | null> {
  if (!canMoveDirect(from, to)) return "เปลี่ยนเป็นสถานะนี้จากเมนูไม่ได้ — ใช้ปุ่มในหน้ารายละเอียด";
  const o = await tx.order.findUnique({ where: { orderNo }, select: { id: true, status: true, codSettledAt: true, carrier: true, trackingNo: true } });
  if (!o) return "ไม่พบคำสั่งซื้อ";
  if (o.status !== from) return `สถานะเปลี่ยนไปแล้ว (ตอนนี้ "${STATUS_LABEL[o.status]}") — โหลดหน้าใหม่แล้วลองอีกครั้ง`;
  const data: Prisma.OrderUpdateManyMutationInput = { status: to };
  if (to === "ON_HOLD") data.holdReason = note;
  if (from === "ON_HOLD") data.holdReason = null;
  if (to === "DELIVERED") data.deliveredAt = new Date();
  if (from === "DELIVERED") data.deliveredAt = null;
  let extra = "";
  if (from === "SHIPPED" && to === "PROCESSING") {
    if (o.codSettledAt) return "รับเงินปลายทางจากขนส่งแล้ว — ย้อนสถานะไม่ได้";
    Object.assign(data, { carrier: null, trackingNo: null, shippedAt: null });
    extra = o.trackingNo ? ` · ล้างเลขพัสดุ ${o.carrier ?? ""} ${o.trackingNo}`.replace(/\s+/g, " ") : "";
  }
  if (from === "REJECTED" && to === "PENDING_VERIFICATION") {
    const slip = await tx.paymentSlip.findFirst({ where: { orderId: o.id }, orderBy: { uploadedAt: "desc" } });
    if (!slip) return "ยังไม่มีสลิปให้ตรวจ — รอลูกค้าแนบสลิปใหม่";
    await tx.paymentSlip.update({ where: { id: slip.id }, data: { status: "PENDING" } });
    data.rejectReason = null;
  }
  const r = await tx.order.updateMany({ where: { id: o.id, status: from }, data });
  if (r.count !== 1) return "สถานะเปลี่ยนไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง";
  await tx.orderEvent.create({
    data: { orderId: o.id, type: from === "REJECTED" ? "REOPENED" : "STATUS", note: `${STATUS_LABEL[from]} → ${STATUS_LABEL[to]}${note ? ` · ${note}` : ""}${extra}`, adminId },
  });
  return null;
}

export async function setOrderStatus(orderNo: string, from: OrderStatus, to: OrderStatus, note = ""): Promise<StatusResult> {
  const admin = await requireAdmin();
  const no = String(orderNo).slice(0, 40);
  const text = String(note ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 200);
  if (NEEDS_NOTE(from, to) && !text) return { error: "กรุณากรอกเหตุผล" };
  const err = await prisma.$transaction((tx) => moveStatusTx(tx, no, from, to, text, admin.id));
  if (err) return { error: err };
  await logAdmin(admin.id, "ORDER", `${no}: ${STATUS_LABEL[from]} → ${STATUS_LABEL[to]}${text ? ` (${text})` : ""}`);
  return { ok: `${no} เปลี่ยนเป็น "${STATUS_LABEL[to]}" แล้ว` };
}

/** เปลี่ยนสถานะหลายรายการพร้อมกัน (BULK_TARGETS) — ข้ามรายการที่สถานะไม่ตรง แล้วรายงานจำนวน */
export async function bulkSetStatus(orderNos: string[], to: OrderStatus): Promise<StatusResult> {
  const admin = await requireAdmin();
  const target = BULK_TARGETS.find((t) => t.to === to);
  if (!target) return { error: "สถานะนี้เปลี่ยนแบบหลายรายการไม่ได้" };
  const nos = [...new Set((Array.isArray(orderNos) ? orderNos : []).map((n) => String(n).slice(0, 40)))].slice(0, 200);
  if (!nos.length) return { error: "ยังไม่ได้เลือกคำสั่งซื้อ" };
  const rows = await prisma.order.findMany({ where: { orderNo: { in: nos } }, select: { orderNo: true, status: true } });
  const done: string[] = [];
  for (const o of rows) {
    if (!target.from.includes(o.status)) continue;
    const err = await prisma.$transaction((tx) => moveStatusTx(tx, o.orderNo, o.status, to, "เปลี่ยนหลายรายการ", admin.id));
    if (!err) done.push(o.orderNo);
  }
  const skipped = nos.length - done.length;
  if (done.length) await logAdmin(admin.id, "ORDER", `เปลี่ยนสถานะเป็น "${STATUS_LABEL[to]}" ${done.length} รายการ: ${done.join(", ")}`.slice(0, 900));
  if (!done.length) return { error: `ไม่มีรายการที่เปลี่ยนเป็น "${STATUS_LABEL[to]}" ได้ (ต้องอยู่ในสถานะ ${target.from.map((s) => STATUS_LABEL[s]).join(" / ")})` };
  return { ok: `เปลี่ยนเป็น "${STATUS_LABEL[to]}" แล้ว ${done.length} รายการ${skipped ? ` · ข้าม ${skipped} รายการที่สถานะไม่ตรง` : ""}` };
}
