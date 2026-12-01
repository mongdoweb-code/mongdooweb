// สถานะคำสั่งซื้อ (src/lib/order-status.ts): กลุ่มสถานะ · ตารางเปลี่ยนตรง · ตัวเลือกในเมนูตามสถานะ/สิทธิ์ · ป้ายคืนเงิน
import assert from "node:assert/strict";
import { BULK_TARGETS, DIRECT_MOVES, NEEDS_NOTE, ORDER_STATUSES, PAID_STATES, SENT_STATES, STATUS_LABEL, TO_SHIP, canMoveDirect, statusOptions, statusText } from "../../src/lib/order-status";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(ORDER_STATUSES.length, Object.keys(STATUS_LABEL).length, "ทุกสถานะมีป้าย");
eq(PAID_STATES, ["PAID", "PROCESSING", "ON_HOLD", "SHIPPED", "DELIVERED"], "สถานะที่นับเป็นยอดขาย");
eq(TO_SHIP.every((s) => PAID_STATES.includes(s)) && SENT_STATES.every((s) => PAID_STATES.includes(s)), true, "รอส่ง/ส่งแล้ว อยู่ในยอดขาย");
// การเปลี่ยนตรงไม่ข้ามเส้นรับเงิน (ไม่มีทางจาก/ไปสถานะยังไม่จ่ายสู่สถานะจ่ายแล้ว)
for (const [from, tos] of Object.entries(DIRECT_MOVES)) for (const to of tos!) {
  if (from === "REJECTED") continue;
  eq(PAID_STATES.includes(from as never) && PAID_STATES.includes(to), true, `${from}→${to} ไม่กระทบเงิน/สต็อก`);
}
eq([canMoveDirect("PAID", "PROCESSING"), canMoveDirect("SHIPPED", "DELIVERED"), canMoveDirect("PAID", "SHIPPED"), canMoveDirect("AWAITING_SLIP", "PAID"), canMoveDirect("CANCELLED", "PAID")], [true, true, false, false, false], "ตารางเปลี่ยนตรง");
eq([NEEDS_NOTE("PAID", "ON_HOLD"), NEEDS_NOTE("SHIPPED", "PROCESSING"), NEEDS_NOTE("PAID", "PROCESSING")], [true, true, false], "ต้องกรอกเหตุผล");

const kinds = (s: Parameters<typeof statusOptions>[0], owner = false) => statusOptions(s, owner).map((o) => `${o.to}:${o.kind}`);
eq(kinds({ status: "AWAITING_SLIP" }), ["PAID:pay", "CANCELLED:cancel"], "รอชำระ → รับชำระ/ยกเลิก");
eq(kinds({ status: "PENDING_VERIFICATION" }), ["PAID:open", "REJECTED:reject", "CANCELLED:cancel"], "รอตรวจสลิป");
eq(kinds({ status: "PENDING_VERIFICATION", paymentMethod: "COD" }), ["PAID:open", "CANCELLED:cancel"], "COD รอยืนยัน");
eq(kinds({ status: "PAID" }), ["PROCESSING:direct", "ON_HOLD:direct", "SHIPPED:ship"], "รอส่ง (แอดมิน)");
eq(kinds({ status: "PAID" }, true), ["PROCESSING:direct", "ON_HOLD:direct", "SHIPPED:ship", "CANCELLED:refund"], "รอส่ง (เจ้าของร้าน = คืนเงินได้)");
eq(kinds({ status: "PROCESSING", shippingMethod: "pickup" }), ["PAID:direct", "ON_HOLD:direct", "SHIPPED:open"], "รับที่ร้าน → เปิดกล่องรับสินค้า");
eq(kinds({ status: "ON_HOLD" }), ["PAID:direct", "PROCESSING:direct"], "พักไว้ส่งไม่ได้จนกว่าจะปลด");
eq(kinds({ status: "SHIPPED" }), ["DELIVERED:direct", "PROCESSING:direct"], "ส่งแล้ว → สำเร็จ/ย้อน");
eq(kinds({ status: "SHIPPED", codSettled: true }), ["DELIVERED:direct"], "COD รับเงินแล้ว ย้อนไม่ได้");
eq(kinds({ status: "DELIVERED" }), ["SHIPPED:direct"], "สำเร็จ → ย้อน");
eq(kinds({ status: "CANCELLED" }, true), [], "ยกเลิก = ปิดแล้ว");
eq(statusOptions({ status: "PAID" }, false).find((o) => o.to === "ON_HOLD")?.note, "required", "พักไว้ต้องมีเหตุผล");
eq([statusText("CANCELLED", true), statusText("CANCELLED"), statusText("PROCESSING")], ["ยกเลิก · คืนเงินแล้ว", "ยกเลิก", "กำลังดำเนินการ"], "ป้ายสถานะ");
eq(BULK_TARGETS.every((t) => t.from.every((f) => canMoveDirect(f, t.to))), true, "หลายรายการใช้ตารางเดียวกัน");

console.log(`order-status: ${n} ผ่าน`);
