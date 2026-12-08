// ทดสอบหน่วย: โลโก้ธนาคาร (src/lib/bank-logos.ts) + กล่องช่องทางชำระเงิน 3 แบบ (invoicePayBoxHtml) — รัน: npm run test:unit
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BANK_COLOR, BANK_ICON_SVG, BANK_LOGO, bankLogoSvg } from "../../src/lib/bank-logos";
import { PAY_BOX_STYLES, invoicePayBoxHtml, isPayBoxStyle } from "../../src/lib/doc-render";

// settings.ts เป็น server-only — อ่านรายชื่อธนาคารจากซอร์ส
const src = readFileSync("src/lib/settings.ts", "utf8");
const BANKS = Object.fromEntries([...src.slice(src.indexOf("export const BANKS"), src.indexOf("};", src.indexOf("export const BANKS"))).matchAll(/^\s+([A-Z]+):/gm)].map((x) => [x[1], 1]));

let n = 0;
const ok = (v: unknown, msg: string) => { assert.ok(v, msg); n++; };
const eq = (a: unknown, b: unknown, msg: string) => { assert.deepEqual(a, b, msg); n++; };

// ทุกธนาคารที่เลือกได้ในตั้งค่าร้านมีโลโก้ + สี
ok(Object.keys(BANKS).length >= 12, "อ่านรายชื่อธนาคารได้");
eq(Object.keys(BANKS).filter((c) => !BANK_LOGO[c]), [], "ทุกธนาคารใน BANKS มีโลโก้");
eq(Object.keys(BANKS).filter((c) => !BANK_COLOR[c]), [], "ทุกธนาคารใน BANKS มีสี");
// SVG ปลอดภัย: มีแต่ path/g ไม่มีสคริปต์/สีฝังตัว (ใช้ currentColor)
for (const [c, l] of Object.entries(BANK_LOGO)) {
  ok(/^0 0 \d+ \d+$/.test(l.vb), `${c} viewBox`);
  ok(!/<(script|style|image|foreignObject|use)\b|on\w+=|href|fill="#/i.test(l.svg), `${c} ไม่มีแท็ก/สีที่ไม่ปลอดภัย`);
  ok(l.svg.length < 8000, `${c} ไฟล์เล็ก (${l.svg.length})`);
}
// regex ใน public/js/checkout.js ต้องรับ SVG ที่เซิร์ฟเวอร์ส่งได้ทุกธนาคาร
const js = readFileSync("public/js/checkout.js", "utf8");
const m = js.match(/const bankIcon = b => typeof b\.logo === 'string' && (\/.+?\/)\.test\(b\.logo\) && !(\/.+?\/i)\.test/);
ok(m, "พบ bankIcon ใน checkout.js");
const re = eval(m![1]) as RegExp, bad = eval(m![2]) as RegExp;
for (const c of Object.keys(BANKS)) ok(re.test(bankLogoSvg(c)) && !bad.test(bankLogoSvg(c)), `checkout.js รับโลโก้ ${c}`);
eq(bankLogoSvg("XYZ"), BANK_ICON_SVG, "ธนาคารไม่รู้จัก = ไอคอนอาคาร");
eq(bankLogoSvg(""), BANK_ICON_SVG, "ไม่มีโค้ด = ไอคอนอาคาร");

// กล่องช่องทางชำระเงิน
eq(Object.keys(PAY_BOX_STYLES), ["A", "B", "C"], "3 แบบ");
ok(isPayBoxStyle("B") && !isPayBoxStyle("D") && !isPayBoxStyle(null), "isPayBoxStyle");
const banks = [{ code: "KBANK", name: "ธนาคารกสิกรไทย", account: "123", holder: "ร้าน" }, { code: "SCB", name: "ธนาคารไทยพาณิชย์", account: "456", holder: "ร้าน" }];
for (const st of ["A", "B", "C"] as const) {
  const h = invoicePayBoxHtml({ style: st, qr: "data:image/png;base64,AA", promptpayName: "ร้าน", outstanding: 100, banks });
  ok(h.includes(`pb-${st}`) && h.includes(`data-pay-style="${st}"`), `แบบ ${st} มีคลาส`);
  eq((h.match(/class="bk-logo"/g) ?? []).length, 2, `แบบ ${st} โลโก้ 2 ธนาคาร`);
  ok(h.includes("กสิกรไทย") && !h.includes("ธนาคารกสิกรไทย"), `แบบ ${st} ตัดคำว่า ธนาคาร`);
  eq((h.match(/ชื่อบัญชี/g) ?? []).length, 1, `แบบ ${st} ชื่อบัญชีเดียวกันแสดงครั้งเดียว`);
}
ok(invoicePayBoxHtml({ style: "Z" as never, qr: null, promptpayName: "", outstanding: 0, banks }).includes("pb-A"), "ค่าผิด = A");
ok(!invoicePayBoxHtml({ style: "A", qr: null, promptpayName: "", outstanding: 0, banks }).includes("pay-amt"), "ไม่มียอดค้าง = ไม่แสดงยอด");
ok(invoicePayBoxHtml({ style: "A", qr: null, promptpayName: "", outstanding: 0, banks: [{ ...banks[0], name: '<b>x</b>' }] }).includes("&lt;b&gt;"), "escape ชื่อธนาคาร");

console.log(`bank-logos: ${n} ข้อผ่าน`);
