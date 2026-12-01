// สถานะคำสั่งซื้อ — ฟังก์ชันล้วน ใช้ร่วมกันทั้ง server (ตรวจ/เปลี่ยนสถานะ, รายงาน) และเมนูสถานะในหลังบ้าน (client)
// กลุ่มสถานะ (ใช้แทนการเขียน ["PAID","SHIPPED"] ซ้ำ ๆ ทั่วระบบ):
//   PAID_STATES  = รับเงินแล้ว + ตัดสต็อกแล้ว → นับเป็นยอดขาย
//   TO_SHIP      = ชำระแล้วรอส่ง (ใส่เลขพัสดุ/พิมพ์ใบปะหน้าได้)
//   SENT_STATES  = ส่งออกจากร้านแล้ว
import type { OrderStatus } from "../../generated/prisma/enums";

/** ลำดับที่แสดงในเมนู/ตัวกรอง (ตามขั้นตอนงานจริง) */
export const ORDER_STATUSES: OrderStatus[] = ["AWAITING_SLIP", "PENDING_VERIFICATION", "PAID", "PROCESSING", "ON_HOLD", "SHIPPED", "DELIVERED", "REJECTED", "CANCELLED"];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  AWAITING_SLIP: "รอชำระเงิน",
  PENDING_VERIFICATION: "รอตรวจสลิป",
  PAID: "ชำระแล้ว · รอส่ง",
  PROCESSING: "กำลังดำเนินการ",
  ON_HOLD: "พักไว้",
  SHIPPED: "จัดส่งแล้ว",
  DELIVERED: "สำเร็จ",
  REJECTED: "สลิปไม่ผ่าน",
  CANCELLED: "ยกเลิก",
};

/** คำอธิบายสั้นในเมนูสถานะ */
export const STATUS_HINT: Record<OrderStatus, string> = {
  AWAITING_SLIP: "ลูกค้ายังไม่โอน/ไม่แนบสลิป",
  PENDING_VERIFICATION: "แนบสลิปแล้ว รอร้านตรวจ",
  PAID: "รับเงินแล้ว ยังไม่ได้เริ่มเตรียมของ",
  PROCESSING: "กำลังแพ็ค/เตรียมสินค้าเพื่อจัดส่ง",
  ON_HOLD: "ชำระแล้ว แต่ยังส่งไม่ได้ (รอของ/ลูกค้าขอเลื่อน)",
  SHIPPED: "ส่งพัสดุแล้ว / ลูกค้ามารับแล้ว",
  DELIVERED: "ลูกค้าได้รับสินค้าแล้ว — ปิดงาน",
  REJECTED: "สลิปไม่ผ่าน รอลูกค้าแนบใหม่",
  CANCELLED: "ยกเลิกคำสั่งซื้อ",
};

export const PAID_STATES: OrderStatus[] = ["PAID", "PROCESSING", "ON_HOLD", "SHIPPED", "DELIVERED"];
export const TO_SHIP: OrderStatus[] = ["PAID", "PROCESSING"];
export const SENT_STATES: OrderStatus[] = ["SHIPPED", "DELIVERED"];
export const isPaidState = (s: OrderStatus) => PAID_STATES.includes(s);

/** ป้ายสถานะที่แสดง — ยกเลิกหลังคืนเงิน = "คืนเงินแล้ว" */
export const statusText = (s: OrderStatus, refunded = false) => (s === "CANCELLED" && refunded ? "ยกเลิก · คืนเงินแล้ว" : STATUS_LABEL[s]);

/**
 * เปลี่ยนสถานะได้ทันทีจากเมนู (ไม่กระทบเงิน/สต็อก) — server ตรวจกับตารางนี้เสมอ
 * การเปลี่ยนที่กระทบเงิน/สต็อก (อนุมัติ, รับชำระ, จัดส่ง, ยกเลิก, คืนเงิน) ไปทำในหน้ารายละเอียดที่มีฟอร์มของมันเอง
 */
export const DIRECT_MOVES: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PAID: ["PROCESSING", "ON_HOLD"],
  PROCESSING: ["PAID", "ON_HOLD"],
  ON_HOLD: ["PAID", "PROCESSING"],
  SHIPPED: ["DELIVERED", "PROCESSING"],
  DELIVERED: ["SHIPPED"],
  REJECTED: ["PENDING_VERIFICATION"],
};
export const canMoveDirect = (from: OrderStatus, to: OrderStatus) => !!DIRECT_MOVES[from]?.includes(to);
/** การเปลี่ยนที่ต้องกรอกเหตุผล */
export const NEEDS_NOTE = (from: OrderStatus, to: OrderStatus) => to === "ON_HOLD" || (from === "SHIPPED" && to === "PROCESSING");

/** โหมดของหน้ารายละเอียดที่มีฟอร์มสำหรับการเปลี่ยนนั้น */
export type StatusMode = "open" | "pay" | "reject" | "cancel" | "refund" | "ship";
export type StatusOption = {
  to: OrderStatus;
  label: string;
  hint: string;
  /** direct = เปลี่ยนทันที (ยืนยันก่อน) · อื่น ๆ = เปิดหน้ารายละเอียดในโหมดนั้น */
  kind: "direct" | StatusMode;
  note?: "required" | "optional";
  danger?: boolean;
};

type OrderLike = { status: OrderStatus; paymentMethod?: string; shippingMethod?: string; codSettled?: boolean };

/** ตัวเลือกในเมนูเปลี่ยนสถานะของคำสั่งซื้อหนึ่งรายการ (ตามสถานะปัจจุบัน + สิทธิ์) */
export function statusOptions(o: OrderLike, owner: boolean): StatusOption[] {
  const cod = o.paymentMethod === "COD";
  const pickup = o.shippingMethod === "pickup";
  const opt = (to: OrderStatus, kind: StatusOption["kind"], extra: Partial<StatusOption> = {}): StatusOption => ({ to, label: STATUS_LABEL[to], hint: STATUS_HINT[to], kind, ...extra });
  const refund = owner ? [opt("CANCELLED", "refund", { label: "ยกเลิก + คืนเงิน", hint: "เจ้าของร้าน · คืนสต็อกได้", danger: true })] : [];
  const cancel = opt("CANCELLED", "cancel", { label: "ยกเลิกคำสั่งซื้อ", hint: "ยังไม่ได้รับเงิน · ไม่กระทบสต็อก", danger: true });
  switch (o.status) {
    case "AWAITING_SLIP":
      return [opt("PAID", "pay", { label: "ชำระแล้ว (บันทึกรับชำระ)", hint: cod ? "ลูกค้าจ่ายแล้ว · ตัดสต็อก" : "ได้รับเงินแล้ว · ตัดสต็อก" }), cancel];
    case "PENDING_VERIFICATION":
      return cod
        ? [opt("PAID", "open", { label: "ยืนยันคำสั่งซื้อ COD", hint: "โทรยืนยันแล้ว · ตัดสต็อก" }), cancel]
        : [opt("PAID", "open", { label: "ชำระแล้ว (อนุมัติสลิป)", hint: "ตรวจสลิปแล้ว · ตัดสต็อก" }), opt("REJECTED", "reject", { label: "สลิปไม่ผ่าน", hint: "แจ้งเหตุผลให้ลูกค้าแนบใหม่", danger: true }), cancel];
    case "REJECTED":
      return [opt("PENDING_VERIFICATION", "direct", { label: "ตรวจสลิปใหม่อีกครั้ง", hint: "กลับไปรอตรวจสลิป" }), opt("PAID", "pay", { label: "ชำระแล้ว (บันทึกรับชำระ)", hint: "ได้รับเงินแล้ว · ตัดสต็อก" }), cancel];
    case "PAID":
    case "PROCESSING":
    case "ON_HOLD": {
      const moves = (DIRECT_MOVES[o.status] ?? []).map((to) => opt(to, "direct", to === "ON_HOLD" ? { note: "required" } : { note: "optional" }));
      const ship = o.status === "ON_HOLD" ? [] : [opt("SHIPPED", pickup ? "open" : "ship", pickup ? { label: "ลูกค้ารับสินค้าแล้ว", hint: "รับที่ร้าน · ปิดงานจัดส่ง" } : { label: "จัดส่งแล้ว (ใส่เลขพัสดุ)", hint: "เลือกขนส่ง + เลขพัสดุ · แจ้งลูกค้า" })];
      return [...moves, ...ship, ...refund];
    }
    case "SHIPPED":
      return [
        opt("DELIVERED", "direct", { label: "สำเร็จ (ลูกค้าได้รับแล้ว)", hint: STATUS_HINT.DELIVERED, note: "optional" }),
        ...(o.codSettled ? [] : [opt("PROCESSING", "direct", { label: "ย้อนกลับ: ยังไม่ได้ส่ง", hint: "ล้างเลขพัสดุ (เช่น ใส่ผิด/พัสดุตีกลับ)", note: "required", danger: true })]),
        ...refund,
      ];
    case "DELIVERED":
      return [opt("SHIPPED", "direct", { label: "ย้อนกลับ: จัดส่งแล้ว (ยังไม่ถึง)", hint: "กดสำเร็จผิดรายการ", note: "optional" }), ...refund];
    default:
      return [];
  }
}

/** ตัวเลือกที่ใช้กับหลายรายการพร้อมกันได้ (เปลี่ยนทันที ไม่ต้องกรอกข้อมูลแยกรายการ) */
export const BULK_TARGETS: { to: OrderStatus; from: OrderStatus[]; label: string }[] = [
  { to: "PROCESSING", from: ["PAID", "ON_HOLD"], label: "กำลังดำเนินการ" },
  { to: "PAID", from: ["PROCESSING", "ON_HOLD"], label: "ชำระแล้ว · รอส่ง" },
  { to: "DELIVERED", from: ["SHIPPED"], label: "สำเร็จ (ลูกค้าได้รับแล้ว)" },
];
