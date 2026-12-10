// ใบเสร็จ: ยกเลิกเพื่อแก้ไข (เลขที่เดิม) — src/lib/doc-reopen.ts
import assert from "node:assert/strict";
import { invoiceStatusAfter, makeSnapshot, readSnapshot, reopenAmountError, reopenBlock } from "../../src/lib/doc-reopen";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };

const base = { type: "RECEIPT", status: "ISSUED", vatMode: "NONE", editingAt: null, creditNotes: 0 };
eq(reopenBlock(base), null, "ใบเสร็จปกติเปิดแก้ได้");
ok(reopenBlock({ ...base, type: "INVOICE" }), "เฉพาะใบเสร็จ");
ok(reopenBlock({ ...base, status: "VOID" })?.includes("ยกเลิกแล้ว"), "ยกเลิกแล้ว");
ok(reopenBlock({ ...base, status: "DRAFT" }), "ฉบับร่าง");
ok(reopenBlock({ ...base, editingAt: new Date() })?.includes("ระหว่างแก้ไข"), "แก้อยู่แล้ว");
ok(reopenBlock({ ...base, vatMode: "EXCLUSIVE" })?.includes("ใบกำกับภาษี"), "VAT ใช้เลขเดิมไม่ได้");
ok(reopenBlock({ ...base, creditNotes: 1 })?.includes("ใบลดหนี้"), "มีใบลดหนี้");

eq(reopenAmountError(5000, { before: 5000, deposit: true }), null, "ยอดเท่าเดิม = ผ่านเสมอ");
ok(reopenAmountError(0, { before: 5000 }), "ยอด 0 ไม่ได้");
eq(reopenAmountError(7000, { before: 5000 }), null, "ใบเสร็จตรงเปลี่ยนยอดได้");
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

console.log(`doc-reopen: ${n} passed`);
