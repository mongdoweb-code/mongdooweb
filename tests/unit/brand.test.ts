// โลโก้และชื่อร้าน (src/lib/brand.ts): ตรวจค่า · HTML ที่ escape · โลโก้พื้นเข้ม · ข้อผิดพลาดก่อนบันทึก
import assert from "node:assert/strict";
import { BRAND_DEFAULT, FILL_DEFAULT, brandError, brandHtml, brandUrls, favSource, fillReadability, parseBrand, parseFill } from "../../src/lib/brand";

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

// ตัวเลือกเพิ่ม: พื้นหลังไอคอน · เอฟเฟกต์ · การจัดวาง · ตัวอักษร · favicon
ok(def.includes('class="logo-ic ic-on ic-notch fx-spin"') && !def.includes("style="), "ค่าเดิม = วงกลมมีรอยบาก + หมุน ไม่มี style");
ok(brandHtml(BRAND_DEFAULT, brandUrls(BRAND_DEFAULT), "admin").includes('<span class="logo-ic">'), "หลังบ้านไม่มีคลาสเอฟเฟกต์");
const x = parseBrand({ icShape: "rounded", icColor: "#d8e9ff", icPad: 99, icFx: "glow", icLoop: true, layout: "right", gap: 16, nameSize: 26, nameWeight: 600, subSize: 13, subPos: "above", markColor: "#1f9d5b" });
eq([x.icShape, x.icColor, x.icPad, x.icFx, x.icLoop, x.layout, x.markColor], ["rounded", "#D8E9FF", 24, "glow", true, "right", "#1F9D5B"], "อ่านค่าตัวเลือก + จำกัดช่วง");
const xh = brandHtml(x, brandUrls(x), "header");
ok(xh.includes("ic-rounded fx-glow fx-loop lo-right lo-gap") && xh.includes("--ic-pad:24px;--ic-c:#D8E9FF;--mk-c:#1F9D5B;--lo-gap:16px"), "คลาส + CSS var ของไอคอน");
ok(xh.includes('class="logo-txt nm-x sub-top" style="--nm-fs:26px;--nm-fw:600;--sb-fs:13px"'), "ตัวอักษรชื่อร้าน");
ok(!brandHtml(x, brandUrls(x), "drawer").includes("sub-top"), "เมนูมือถือไม่มีบรรทัดเล็ก → ไม่มี sub-top");
eq(parseBrand({ icShape: "star", icFx: "boom", icColor: "red", nameWeight: 900 }), BRAND_DEFAULT, "ค่าผิด = ค่าเดิม");
ok(brandHtml(parseBrand({ footStack: true }), brandUrls(BRAND_DEFAULT), "footer").includes("lo-stack") && !def.includes("lo-stack"), "ท้ายเว็บไอคอนบนชื่อ");
ok(!brandHtml(parseBrand({ icFx: "none", icLoop: true }), brandUrls(BRAND_DEFAULT), "header").includes("fx-loop"), "ไม่มีเอฟเฟกต์ = ไม่วน");
eq(parseBrand({ fav: "logo" }).fav, "default", "favicon จากโลโก้แต่ไม่มีโลโก้ = ไอคอนเดิม");
eq(parseBrand({ fav: "upload" }).fav, "default", "favicon อัปโหลดแต่ไม่มีรูป = ไอคอนเดิม");
eq(favSource(BRAND_DEFAULT), null, "ไอคอนเดิม = ไฟล์ใน public");
eq(favSource(parseBrand({ fav: "mark", markColor: "#1D6FD1" })), { kind: "mark", color: "#1D6FD1" }, "favicon จากสัญลักษณ์");
eq(favSource(parseBrand({ fav: "upload", favKey: "brand/2026/12/fav1.webp" })), { kind: "image", key: "brand/2026/12/fav1.webp" }, "favicon อัปโหลด");
eq(parseBrand({ favPad: 80, favShape: "hex" }).favPad, 30, "ขอบ favicon ไม่เกิน 30%");
ok(brandError({ name: "ร้าน", icColor: "red" })?.includes("#RRGGBB"), "สีผิดรูปแบบ");
ok(brandError({ name: "ร้าน", fav: "upload" })?.includes("favicon"), "favicon อัปโหลดต้องมีรูป");

// สีชื่อร้าน / บรรทัดเล็ก
eq(parseFill({ mode: "solid" }), FILL_DEFAULT, "สีเดียวไม่มีสี = ค่าเดิม");
eq(parseFill({ mode: "grad", stops: ["#111111"] }).mode, "default", "ไล่สีต้อง ≥ 2 สี");
eq(parseFill({ mode: "grad", stops: ["#111111", "bad", "#222222", "#333333", "#444444", "#555555"] }).stops.length, 4, "ไล่สีไม่เกิน 4 สี ตัดค่าผิด");
const sol = parseBrand({ nameFill: { mode: "solid", color: "#0b57d0" } });
const sh = brandHtml(sol, brandUrls(sol), "header");
ok(sh.includes("nf-s") && sh.includes("--nf-c:#0B57D0") && !sh.includes("nf-lt"), "ชื่อร้านสีเดียว");
ok(!brandHtml(sol, brandUrls(sol), "admin").includes("nf-s"), "หลังบ้านไม่ใช้สีชื่อร้าน");
ok(brandHtml(parseBrand({ nameFill: { mode: "solid", color: "#FFFFFF" } }), brandUrls(BRAND_DEFAULT), "header").includes("nf-lt"), "สีขาว = อ่านยากบนพื้นสว่าง");
ok(brandHtml(parseBrand({ nameFill: { mode: "solid", color: "#141414" } }), brandUrls(BRAND_DEFAULT), "footer").includes("nf-dk"), "สีดำ = อ่านยากบนพื้นมืด");
const gr = parseBrand({ nameFill: { mode: "grad", stops: ["#E8461F", "#FFB547"], angle: 45, anim: true, speed: "fast" }, subFill: { mode: "grad", stops: ["#0B57D0", "#22D3EE"] } });
const gh = brandHtml(gr, brandUrls(gr), "header");
ok(gh.includes("nf-g") && gh.includes("nf-anim") && gh.includes("--nf-g:linear-gradient(45deg,#E8461F,#FFB547,#E8461F)") && gh.includes("--nf-sec:3.5s"), "ชื่อร้านไล่สี + ไหล");
ok(gh.includes("sf-g") && gh.includes("--sf-g:linear-gradient(90deg,#0B57D0,#22D3EE)"), "บรรทัดเล็กไล่สี");
ok(!brandHtml(gr, brandUrls(gr), "drawer").includes("sf-g"), "เมนูมือถือไม่มีบรรทัดเล็ก → ไม่มีสีบรรทัดเล็ก");
eq(fillReadability(FILL_DEFAULT), { light: true, dark: true }, "ค่าเดิมอ่านได้เสมอ");
ok(brandError({ name: "ร้าน", nameFill: { mode: "solid", color: "" } })?.includes("สีชื่อร้าน"), "สีเดียวต้องเลือกสี");
ok(brandError({ name: "ร้าน", subFill: { mode: "grad", stops: ["#111111"] } })?.includes("อย่างน้อย 2 สี"), "ไล่สีต้อง 2 สี");
console.log(`brand: ผ่าน ${n} ข้อ`);
