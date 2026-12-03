// กลุ่มลูกค้าอัตโนมัติ + รูปย่อ (src/lib/customer-groups.ts)
import assert from "node:assert/strict";
import { agoText, daysAgo, groupsOf, inGroup, initialOf, isGroupKey, toneOf } from "../../src/lib/customer-groups";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const NOW = Date.UTC(2026, 11, 3);
const D = (days: number) => new Date(NOW - days * 864e5);
const c = (o: Partial<{ created: number; spend: number; orders: number; receipts: number; last: number | null; owe: number }>) => ({
  createdAt: D(o.created ?? 400),
  stats: { spendSatang: o.spend ?? 0, orders: o.orders ?? 0, receipts: o.receipts ?? 0, lastAt: o.last == null ? null : D(o.last), oweSatang: o.owe ?? 0 },
});

eq(groupsOf(c({}), NOW), [], "ไม่มีกลุ่ม");
eq(groupsOf(c({ spend: 10_000_00 }), NOW), ["vip"], "VIP พอดี ฿10,000");
eq(groupsOf(c({ spend: 9_999_99 }), NOW), [], "ต่ำกว่า VIP");
eq(groupsOf(c({ orders: 2, receipts: 1, last: 10 }), NOW), ["regular"], "ประจำ = คำสั่งซื้อ + ใบเสร็จ ≥ 3");
eq(groupsOf(c({ created: 30 }), NOW), ["new"], "ใหม่ 30 วัน");
eq(groupsOf(c({ created: 31 }), NOW), [], "เกิน 30 วันไม่ใหม่");
eq(groupsOf(c({ last: 91 }), NOW), ["sleep"], "ไม่ได้ซื้อนาน > 90 วัน");
eq(groupsOf(c({ last: 90 }), NOW), [], "90 วันพอดียังไม่นับ");
eq(groupsOf(c({ owe: 1 }), NOW), ["owe"], "ค้างชำระ");
eq([inGroup(c({ owe: 5 }), "owe", NOW), inGroup(c({}), "owe", NOW), inGroup(c({}), "", NOW)], [true, false, true], "inGroup");
eq([isGroupKey("vip"), isGroupKey("x"), isGroupKey("")], [true, false, false], "isGroupKey");
eq([daysAgo(null, NOW), daysAgo(D(5), NOW)], [null, 5], "daysAgo");
eq([agoText(0), agoText(1), agoText(8), agoText(90), agoText(800)], ["วันนี้", "เมื่อวาน", "8 วันก่อน", "3 เดือนก่อน", "2 ปีก่อน"], "agoText");
eq([initialOf("บริษัท สวนน้ำตัวอย่าง จำกัด"), initialOf("หจก. รุ่งเรือง"), initialOf("คุณกมล"), initialOf("เอกชัย"), initialOf("acme"), initialOf("บริษัท")], ["ส", "ร", "ก", "เอ", "A", "บ"], "initialOf");
eq(toneOf("abc") === toneOf("abc") && toneOf("abc") >= 0 && toneOf("abc") < 6, true, "toneOf คงที่ 0–5");
console.log(`customer-groups: ${n} ok`);
