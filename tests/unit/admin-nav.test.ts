// ทดสอบหน่วย: รูปแบบเมนูซ้ายหลังบ้าน (src/lib/admin-nav.ts) — รัน: npm run test:unit
import assert from "node:assert/strict";
import { ADMIN_MENU, menuFor } from "../../src/lib/admin-menu";
import { HUB_DESC, NAV_SECTION_DEFS, PIN_DEFAULT, PIN_MAX, activeHref, navSections, navUiCookie, parseNavPins, parseNavStyle, parseNavUi } from "../../src/lib/admin-nav";
import { ICON } from "../../src/app/admin/_components/admin-icons";

let n = 0;
const eq = (a: unknown, b: unknown, msg: string) => { assert.deepEqual(a, b, msg); n++; };

// ทุกเมนูถูกจัดกลุ่มครั้งเดียว ไม่มีคีย์ที่ไม่รู้จัก และไม่ตกไปกลุ่ม "อื่น ๆ"
const mapped = NAV_SECTION_DEFS.flatMap((s) => s.items.map(([k]) => k));
eq(new Set(mapped).size, mapped.length, "ไม่มีคีย์ซ้ำในการจัดกลุ่ม");
eq(mapped.filter((k) => !ADMIN_MENU.some((m) => m.key === k)), [], "ทุกคีย์ที่จัดกลุ่มมีอยู่ใน ADMIN_MENU");
eq(ADMIN_MENU.filter((m) => !mapped.includes(m.key)).map((m) => m.key), [], "ทุกเมนูถูกจัดกลุ่ม");
eq(NAV_SECTION_DEFS.filter((s) => !(s.icon in ICON)).map((s) => s.id), [], "ไอคอนกลุ่มมีอยู่จริง");
for (const owner of [true, false]) {
  const menu = menuFor(owner);
  const secs = navSections(menu);
  eq(secs.flatMap((s) => s.items).length, menu.length, `ไม่มีเมนูหาย (owner=${owner})`);
  eq(secs.some((s) => s.id === "other"), false, "ไม่มีกลุ่มอื่น ๆ");
  eq(secs.every((s) => s.items.length > 0), true, "ไม่มีกลุ่มว่าง");
}
// พนักงานไม่เห็นเมนูเจ้าของร้านในหน้ารวม
const staffSettings = navSections(menuFor(false)).find((s) => s.hub === "settings");
eq(staffSettings?.items.some((i) => i.ownerOnly) ?? false, false, "หน้ารวมตั้งค่าของพนักงานไม่มีเมนูเจ้าของร้าน");
// คีย์ที่ไม่ได้จัดกลุ่ม → กลุ่ม "อื่น ๆ" ก่อนกลุ่มล่าง
const extra = navSections([...menuFor(true), { key: "zzz", href: "/admin/zzz", label: "ใหม่", icon: "dash", group: "x" }]);
const oi = extra.findIndex((s) => s.id === "other");
eq(extra[oi].items.map((i) => i.key), ["zzz"], "เมนูใหม่ไปกลุ่มอื่น ๆ");
eq(extra[oi + 1].bottom, true, "กลุ่มอื่น ๆ อยู่ก่อนกลุ่มล่าง");
// หน้ารวมมีคำอธิบายครบ
for (const s of NAV_SECTION_DEFS.filter((d) => d.hub)) eq(s.items.filter(([k]) => !HUB_DESC[k]).map(([k]) => k), [], `คำอธิบายหน้ารวม ${s.id}`);

eq(parseNavStyle("rail"), "rail", "แบบ B");
eq(parseNavStyle("x"), "classic", "ค่าแปลก = แบบเดิม");
eq(parseNavStyle(undefined), "classic", "ไม่มีค่า = แบบเดิม");

const owner = menuFor(true), staff = menuFor(false);
eq(parseNavPins(null, owner), PIN_DEFAULT, "null = ค่าเริ่มต้น");
eq(parseNavPins([], owner), [], "[] = ไม่ปักอะไร");
eq(parseNavPins(["orders", "orders", "nope", "shop", "stock"], owner), ["orders", "stock"], "ตัดซ้ำ/ไม่รู้จัก/ลิงก์ภายนอก");
eq(parseNavPins(["users", "orders"], staff), ["orders"], "พนักงานปักเมนูเจ้าของร้านไม่ได้");
eq(parseNavPins(owner.map((m) => m.key), owner).length, PIN_MAX, "สูงสุด PIN_MAX");
eq(parseNavPins("orders", owner), PIN_DEFAULT, "ไม่ใช่ array = ค่าเริ่มต้น");

const hrefs = owner.map((m) => m.href);
eq(activeHref("/admin", hrefs), "/admin", "หน้าคำสั่งซื้อ");
eq(activeHref("/admin/reports/daily", hrefs), "/admin/reports/daily", "เมนูย่อยชนะเมนูแม่");
eq(activeHref("/admin/reports/vat", hrefs), "/admin/reports", "หน้าลูกของรายงาน");
eq(activeHref("/admin/hub/front", hrefs), "", "หน้ารวมไม่ตรงเมนู");

eq(parseNavUi(undefined), { mini: false, panel: true }, "คุกกี้ว่าง");
eq(parseNavUi(navUiCookie({ mini: true, panel: false })), { mini: true, panel: false }, "คุกกี้ไป-กลับ");
console.log(`admin-nav: ${n} ข้อผ่าน`);
