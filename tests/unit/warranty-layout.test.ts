// หน้ารับประกันแบบ A (src/lib/warranty-layout.ts): แบ่งการ์ดจาก ## หัวข้อ · สีอัตโนมัติ · ตั้งสีเอง · ความกว้างการ์ด · ตรวจค่า
import assert from "node:assert/strict";
import { WA_DEFAULT, autoTone, fillVars, isWaDefault, parseWarrantyLayout, safeWaHref, sectionKey, splitSections } from "../../src/lib/warranty-layout";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };

eq(parseWarrantyLayout({}), WA_DEFAULT, "{} = ค่าเริ่มต้น");
ok(isWaDefault(parseWarrantyLayout("x")), "ผิดรูปแบบ = ค่าเริ่มต้น");
eq([autoTone("ระยะเวลารับประกัน", false), autoTone("สินค้าเสียหายระหว่างขนส่ง / ได้รับสินค้าไม่ถูกต้อง", false), autoTone("กรณีที่ไม่อยู่ในการรับประกัน", false), autoTone("ขั้นตอนแจ้งเคลม", true), autoTone("การคืนสินค้าและคืนเงิน", false), autoTone("ติดต่อ", false)],
  ["ok", "ship", "no", "steps", "ret", "info"], "สีอัตโนมัติตามคำในหัวข้อ");

const body = `ข้อความนำ
## ระยะเวลารับประกัน
- a
- b
## สินค้าเสียหายระหว่างขนส่ง
- c
## กรณีที่ไม่อยู่ในการรับประกัน
- 1
- 2
- 3
- 4
## ขั้นตอนแจ้งเคลม
1. x
2. y
## ติดต่อร้าน
- z`;
const { intro, sections } = splitSections(body, WA_DEFAULT);
eq(intro, "ข้อความนำ", "ข้อความก่อนหัวข้อแรก");
eq(sections.map((s) => [s.tone, s.wide, s.items]), [["ok", false, 2], ["ship", false, 1], ["no", true, 4], ["steps", true, 2], ["info", true, 1]], "การ์ด: สี · ครึ่งจอคู่กัน · การ์ดเดี่ยวที่เหลือเต็มจอ");
eq(sections[3].icon, "check", "ไอคอนตามสี");

const custom = parseWarrantyLayout({ sections: { "ติดต่อ ร้าน": { tone: "ok", icon: "phone" } } });
eq(splitSections(body, custom).sections[4].tone, "ok", "ตั้งสีเอง (จับคู่หัวข้อแม้เว้นวรรคต่างกัน)");
eq(splitSections(body, custom).sections[4].icon, "phone", "ตั้งไอคอนเอง");
eq(sectionKey("ขั้นตอน แจ้ง/เคลม"), sectionKey("ขั้นตอนแจ้งเคลม"), "คีย์หัวข้อไม่สนเว้นวรรค/เครื่องหมาย");

const p = parseWarrantyLayout({ cards: [{ value: "2 ปี", label: "x", icon: "zzz" }, { value: "", label: "ว่าง" }], cta: { buttons: [{ label: "LINE", href: "line", kind: "line" }, { label: "ผิด", href: "javascript:x" }] } });
eq(p.cards, [{ value: "2 ปี", label: "x", icon: "star" }], "การ์ด: ไอคอนไม่รู้จัก = ดาว · ไม่มีค่า = ตัด");
eq(p.cta.buttons.map((b) => b.href), ["line"], "ปุ่มลิงก์อันตรายถูกตัด");
eq(parseWarrantyLayout({ cards: [] }).cards, [], "ลบการ์ดทั้งหมดได้ (ไม่แสดงแถบ)");
eq([safeWaHref("line"), safeWaHref("/claim"), safeWaHref("https://x.co"), safeWaHref("tel:080"), safeWaHref("//x"), safeWaHref("javascript:1")], ["line", "/claim", "https://x.co", "tel:080", null, null], "ลิงก์ปุ่ม");
eq(fillVars("LINE {{lineId}} · โทร {{phone}} · {{hours}}", { lineId: "@m", phone: "080", hours: "" }), "LINE @m · โทร 080", "ตัวแปรว่าง = ตัดทั้งช่วง");
console.log(`warranty-layout: ผ่าน ${n} ข้อ`);
