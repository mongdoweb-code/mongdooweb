// กล่องแนะนำในเมนูหมวดสินค้า (src/lib/mega-promo.ts): ค่าเริ่มต้น · ลิงก์ปลอดภัย · ตรวจก่อนบันทึก · เลือกสินค้าเอง/ตกกลับอัตโนมัติ
import assert from "node:assert/strict";
import { MEGA_DEFAULT, isMegaDefault, megaAutoPick, megaBestFor, megaError, parseMegaPromo, safeMegaHref } from "../../src/lib/mega-promo";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(parseMegaPromo({}), MEGA_DEFAULT, "{} = ค่าเดิม");
eq(parseMegaPromo("x"), MEGA_DEFAULT, "ค่าผิด = ค่าเดิม");
eq(isMegaDefault(parseMegaPromo(null)), true, "null = ค่าเดิม");
eq(MEGA_DEFAULT.finder.href, "/#finder", "ลิงก์เดิม");
eq([safeMegaHref("/quote"), safeMegaHref("/#finder"), safeMegaHref("#finder"), safeMegaHref("https://x.co/a"), safeMegaHref("tel:0808849597")], ["/quote", "/#finder", "#finder", "https://x.co/a", "tel:0808849597"], "ลิงก์ที่ใช้ได้");
eq([safeMegaHref("//evil.com"), safeMegaHref("javascript:alert(1)"), safeMegaHref("http://x.co"), safeMegaHref('/a"b'), safeMegaHref("")], [null, null, null, null, null], "ลิงก์อันตราย");

const m = parseMegaPromo({ finder: { show: false, eyebrow: "", title: "  ไม่รู้จะเลือก <b>อะไร</b>  ", text: "", cta: "", href: "javascript:x", style: "pink" }, best: { mode: "pick", pick: "e2e-red-5050-led", label: "", button: "ซื้อเลย" } });
eq(m.finder.show, false, "ซ่อนกล่อง");
eq(m.finder.eyebrow, "", "หัวข้อเล็กว่างได้");
eq(m.finder.title, "ไม่รู้จะเลือก b อะไร /b", "ตัด < > และช่องว่างเกิน");
eq([m.finder.cta, m.finder.href, m.finder.style], ["เริ่มเลือกไฟ", "/#finder", "dark"], "ช่องที่ต้องมี/ผิด = ค่าเดิม");
eq([m.best.mode, m.best.pick, m.best.label, m.best.button], ["pick", "e2e-red-5050-led", "", "ซื้อเลย"], "เลือกสินค้าเอง");
eq(parseMegaPromo({ best: { mode: "pick", pick: "../x" } }).best.mode, "auto", "slug ผิด = อัตโนมัติ");

eq(megaError({ finder: { title: "", cta: "a", href: "/" } })?.field, "finder-title", "หัวข้อว่าง");
eq(megaError({ finder: { title: "a", cta: "a", href: "ftp://x" } })?.field, "finder-href", "ลิงก์ผิด");
eq(megaError({ finder: { show: false, title: "" }, best: { show: false } }), null, "ซ่อนทั้งหมด = ไม่ต้องกรอก");
eq(megaError({ finder: MEGA_DEFAULT.finder, best: { mode: "pick", pick: "", button: "x" } })?.field, "best-pick", "เลือกเองต้องมีสินค้า");
eq(megaError({ finder: MEGA_DEFAULT.finder, best: { button: "" } })?.field, "best-button", "ปุ่มว่าง");
eq(megaError(MEGA_DEFAULT), null, "ค่าเดิมผ่าน");

const cat = [
  { id: "a", price: 100, best: true },
  { id: "b", price: 0, best: true, badge: "ขายดี" },
  { id: "c", price: 200, best: true, badge: "ขายดี" },
  { id: "d", price: 300, inStock: false },
  { id: "e", price: 50 },
];
eq(megaAutoPick(cat)?.id, "c", "อัตโนมัติ: ป้ายขายดีที่สั่งซื้อได้");
eq(megaAutoPick([{ id: "x", price: 10, best: true }, { id: "y", price: 0, best: true, badge: "ขายดี" }])?.id, "x", "ไม่มีป้าย = ขายดีตัวแรกที่สั่งซื้อได้");
const pick = (id: string) => megaBestFor(parseMegaPromo({ best: { mode: "pick", pick: id } }), cat);
eq([pick("e").item?.id, pick("e").fallback], ["e", false], "เลือกเอง (ไม่ต้องเป็นสินค้าขายดี)");
eq([pick("d").item?.id, pick("d").fallback], ["c", true], "สินค้าหมด = ตกกลับอัตโนมัติ");
eq([pick("zz").item?.id, pick("zz").fallback], ["c", true], "ไม่มีสินค้า = อัตโนมัติ");

console.log(`mega-promo: ${n} ผ่าน`);
