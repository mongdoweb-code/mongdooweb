// โลโก้และชื่อร้าน (src/lib/brand.ts): ตรวจค่า · HTML ที่ escape · โลโก้พื้นเข้ม · ข้อผิดพลาดก่อนบันทึก
import assert from "node:assert/strict";
import { BRAND_DEFAULT, brandError, brandHtml, brandUrls, parseBrand } from "../../src/lib/brand";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(parseBrand({}), BRAND_DEFAULT, "ค่าว่าง = ค่าเดิม");
eq(parseBrand("ผิด"), BRAND_DEFAULT, "JSON ผิด = ค่าเดิม");
eq(parseBrand({ name: "   " }).name, "มองดูเว็บ", "ชื่อว่าง = ชื่อเดิม");
eq(parseBrand({ sub: "" }).sub, "", "บรรทัดเล็กว่าง = ไม่แสดง");
eq(parseBrand({ name: "ร้าน<script>" }).name, "ร้านscript", "ตัด < >");
eq(parseBrand({ name: "ก".repeat(80) }).name.length, 40, "ชื่อไม่เกิน 40");
eq(parseBrand({ mark: "image" }).mark, "dot", "แบบรูปแต่ไม่มีรูป = สัญลักษณ์เดิม");
eq(parseBrand({ mark: "image", logoKey: "../etc/passwd" }).logoKey, null, "key ต้องเป็น brand/…webp");
const img = parseBrand({ mark: "image", logoKey: "brand/2026/12/abc123.webp", darkKey: "brand/2026/12/def456.webp", logoH: 999, showText: false });
eq(img.logoH, 64, "ความสูงไม่เกิน 64");
eq(parseBrand({ logoH: 3 }).logoH, 24, "ความสูงอย่างน้อย 24");
eq(parseBrand({ mark: "dot", showText: false }).showText, true, "แบบไม่ใช่รูป แสดงชื่อเสมอ");
eq(brandUrls(img), { logo: "/media/brand/2026/12/abc123.webp", dark: "/media/brand/2026/12/def456.webp" }, "URL รูป");

const def = brandHtml(BRAND_DEFAULT, brandUrls(BRAND_DEFAULT), "header");
ok(def.includes('<div class="logo-mark"><span></span></div>') && def.includes('<span class="logo-name">มองดูเว็บ</span><small>MONGDOWEB LED</small>'), "ค่าเดิม = HTML เดิม");
ok(!brandHtml(BRAND_DEFAULT, brandUrls(BRAND_DEFAULT), "drawer").includes("<small>"), "เมนูมือถือไม่มีบรรทัดเล็ก");
const h = brandHtml(img, brandUrls(img), "header");
ok(h.includes("is-light has-dark") && h.includes("is-dark") && h.includes('alt="มองดูเว็บ"') && !h.includes("logo-name"), "หัวเว็บ: สลับโลโก้ตามธีม · ไม่มีชื่อ → alt = ชื่อร้าน");
ok(h.includes("--logo-h:64px"), "ความสูงเป็น CSS var");
const f = brandHtml(img, brandUrls(img), "footer");
ok(f.includes("def456") && !f.includes("abc123"), "ท้ายเว็บใช้โลโก้พื้นเข้ม");
const withText = brandHtml(parseBrand({ ...img, showText: true }), brandUrls(img), "checkout");
ok(withText.includes('alt=""') && withText.includes("logo-name"), "มีชื่อข้างโลโก้ → รูป alt ว่าง");
ok(brandHtml(parseBrand({ mark: "none" }), { logo: null, dark: null }, "header").startsWith('<div class="logo-txt">'), "ไม่มีสัญลักษณ์");
ok(!brandHtml(parseBrand({ name: 'a"b&c' }), { logo: null, dark: null }, "header").includes('a"b'), "escape ชื่อ");
ok(!brandHtml(img, { logo: "javascript:alert(1)", dark: null }, "header").includes("javascript"), "URL รูปต้องปลอดภัย");
eq(brandHtml(parseBrand({}), brandUrls(BRAND_DEFAULT), "admin", { sub: "ระบบหลังร้าน" }).includes("<small>ระบบหลังร้าน</small>"), true, "หลังบ้าน: บรรทัดเล็กของตัวเอง");

eq(brandError({ name: "" }), "กรุณาใส่ชื่อร้าน", "ต้องมีชื่อ");
ok(brandError({ name: "ก".repeat(41) })?.includes("ยาวเกิน"), "ชื่อยาวเกิน");
ok(brandError({ name: "ร้าน", mark: "image" })?.includes("อัปโหลด"), "แบบรูปต้องมีรูป");
eq(brandError({ name: "ร้าน", mark: "image", logoKey: "brand/2026/12/abc.webp" }), null, "ผ่าน");
console.log(`brand: ผ่าน ${n} ข้อ`);
