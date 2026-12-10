// ใบเสร็จ: ยกเลิกเพื่อแก้ไข (เลขที่เดิม) — src/lib/doc-reopen.ts
import assert from "node:assert/strict";
import { invoiceAmountError, invoiceStatusAfter, makeSnapshot, readSnapshot, reopenAmountError, reopenBlock } from "../../src/lib/doc-reopen";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };

const base = { type: "RECEIPT", status: "ISSUED", vatMode: "NONE", editingAt: null, creditNotes: 0 };
eq(reopenBlock(base), null, "ใบเสร็จปกติเปิดแก้ได้");
ok(reopenBlock({ ...base, type: "DELIVERY" }), "เฉพาะใบเสร็จ/ใบแจ้งหนี้");
ok(reopenBlock({ ...base, status: "VOID" })?.includes("ยกเลิกแล้ว"), "ยกเลิกแล้ว");
ok(reopenBlock({ ...base, status: "DRAFT" }), "ฉบับร่าง");
ok(reopenBlock({ ...base, editingAt: new Date() })?.includes("ระหว่างแก้ไข"), "แก้อยู่แล้ว");
ok(reopenBlock({ ...base, vatMode: "EXCLUSIVE" })?.includes("ใบกำกับภาษี"), "VAT ใช้เลขเดิมไม่ได้");
ok(reopenBlock({ ...base, creditNotes: 1 })?.includes("ใบลดหนี้"), "มีใบลดหนี้");

eq(reopenAmountError(5000, { before: 5000, deposit: true }), null, "ยอดเท่าเดิม = ผ่านเสมอ");
ok(reopenAmountError(0, { before: 5000 }), "ยอด 0 ไม่ได้");
eq(reopenAmountError(7000, { before: 5000 }), null, "ใบเสร็จตรงเปลี่ยนยอดได้");
// ใบเสนอราคา: รอตอบรับ/ตอบรับ/ไม่ตอบรับ ที่ไม่มีเอกสารต่อเนื่อง · VAT ได้
const qt = { type: "QUOTATION", status: "ISSUED", vatMode: "EXCLUSIVE", editingAt: null, creditNotes: 0, linked: 0 };
eq(reopenBlock(qt), null, "QT รอตอบรับ (มี VAT) เปิดแก้ได้");
eq(reopenBlock({ ...qt, status: "ACCEPTED" }), null, "QT ตอบรับแล้วเปิดแก้ได้");
eq(reopenBlock({ ...qt, status: "REJECTED" }), null, "QT ไม่ตอบรับเปิดแก้ได้");
ok(reopenBlock({ ...qt, linked: 1 })?.includes("เอกสารที่สร้างต่อ"), "QT มีเอกสารต่อเนื่อง");
ok(reopenBlock({ ...qt, status: "VOID" })?.includes("ใบเสนอราคานี้ยกเลิกแล้ว"), "QT ยกเลิกแล้ว");
ok(reopenBlock({ ...qt, editingAt: new Date() })?.includes("ระหว่างแก้ไข"), "QT แก้อยู่แล้ว");

ok(reopenAmountError(4000, { before: 5000, deposit: true })?.includes("มัดจำ"), "มัดจำยอดคงที่");
ok(reopenAmountError(4000, { before: 5000, fromOrder: true })?.includes("คำสั่งซื้อ"), "ใบเสร็จคำสั่งซื้อยอดคงที่");
const pay = { whtSatang: 0, invoiceGrand: 10000, invoicePaid: 8000 };
eq(reopenAmountError(7000, { before: 5000, payment: pay }), null, "งวดจากใบแจ้งหนี้: ไม่เกินยอดค้าง (10000-3000)");
ok(reopenAmountError(7001, { before: 5000, payment: pay })?.includes("สูงสุด"), "เกินยอดค้าง");
eq(reopenAmountError(4000, { before: 5000, fromOrder: true, payment: pay }), null, "IV จากคำสั่งซื้อ: ใช้กฎงวด");
ok(reopenAmountError(4000, { before: 5000, payment: { ...pay, whtSatang: 150 } })?.includes("หักภาษี"), "มี WHT ยอดคงที่");

eq(invoiceStatusAfter("PAID", 0, 100), "ISSUED", "จ่าย 0");
eq(invoiceStatusAfter("PAID", 50, 100), "PARTIAL", "บางส่วน");
eq(invoiceStatusAfter("PARTIAL", 100, 100), "PAID", "ครบ");
eq(invoiceStatusAfter("VOID", 100, 100), "VOID", "ยกเลิกคงเดิม");

const d = { issueDate: new Date("2026-12-05T00:00:00Z"), signDate: null, grandSatang: 5000, note: "x", revision: 0, secret: "no", customerSnapshot: { name: "ลูกค้า ก" } };
const s = makeSnapshot(d, [{ name: "A", qtyMilli: 1000, priceSatang: 5000, discountSatang: 0, id: "zz" }]);
eq(s.doc.issueDate, "2026-12-05T00:00:00.000Z", "วันที่เก็บเป็นข้อความ");
eq("secret" in s.doc, false, "เก็บเฉพาะฟิลด์ที่กำหนด");
eq("id" in s.items[0], false, "รายการไม่เก็บ id");
const back = readSnapshot(JSON.parse(JSON.stringify(s)));
ok(back && back.doc.issueDate instanceof Date, "อ่านกลับเป็น Date");
eq(back?.items[0].name, "A", "รายการกลับมา");
eq(back?.items[0].product, null, "product = null");
eq(readSnapshot(null), null, "null");
eq(readSnapshot({ v: 2, doc: {}, items: [] }), null, "เวอร์ชันไม่รู้จัก");
eq(readSnapshot({ v: 1, doc: {}, items: [{ name: 1 }] })?.items.length, 0, "รายการผิดรูปแบบถูกตัด");

// ใบแจ้งหนี้ (กฎ ก)
const iv = { type: "INVOICE", status: "ISSUED", vatMode: "EXCLUSIVE", editingAt: null, creditNotes: 0, grandSatang: 1000, paidSatang: 0 };
eq(reopenBlock(iv), null, "IV ยังไม่รับชำระ + VAT = แก้ได้");
eq(reopenBlock({ ...iv, status: "PARTIAL", paidSatang: 400 }), null, "IV บางส่วน = แก้ได้");
ok(reopenBlock({ ...iv, status: "PAID", paidSatang: 1000 })?.includes("ชำระครบ"), "IV ชำระครบ");
ok(reopenBlock({ ...iv, editingAt: new Date() })?.includes("ระหว่างแก้ไข"), "IV แก้อยู่");
ok(reopenBlock({ ...iv, type: "CREDIT_NOTE" }), "ใบลดหนี้ไม่ได้");
eq(invoiceAmountError(500, 400), null, "ยอดใหม่ ≥ ที่รับแล้ว");
eq(invoiceAmountError(400, 400), null, "เท่ากับที่รับแล้ว");
ok(invoiceAmountError(399, 400)?.includes("ไม่น้อยกว่า"), "ต่ำกว่าที่รับแล้ว");
ok(invoiceAmountError(0, 0), "ยอด 0");

console.log(`doc-reopen: ${n} passed`);
