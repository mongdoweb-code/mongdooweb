// สีไล่ระดับ (src/lib/gradient.ts): ตรวจค่า · สีอ่านได้บนพื้นขาว · ตัวอักษรปุ่ม · CSS
import assert from "node:assert/strict";
import { GRADIENT_DEFAULT, GRAD_PRESETS, buttonInk, contrast, gradientCss, isGradientOff, parseGradient, readableOn } from "../../src/lib/gradient";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(parseGradient({}), GRADIENT_DEFAULT, "ค่าว่าง = ค่าเริ่มต้น (ปิด)");
ok(isGradientOff(parseGradient("ผิด")), "JSON ผิด = ปิด");
eq(gradientCss(parseGradient({})), "", "ปิด = ไม่มี CSS");
const g = parseGradient({ text: { on: true, stops: ["#4f6bff", "bad", "#12E2FF", "#111111", "#222222", "#333333"], angle: 450 }, button: { on: true, stops: ["#5B7CFA"], ink: "zz" } });
eq(g.text.stops, ["#4F6BFF", "#12E2FF", "#111111", "#222222"], "สีเฉพาะ #RRGGBB สูงสุด 4 สี (ตัวพิมพ์ใหญ่)");
eq(g.text.angle, 90, "มุมวนรอบ 360");
eq(g.button.stops, GRADIENT_DEFAULT.button.stops, "สีน้อยกว่า 2 = ใช้ชุดเดิม");
eq(g.button.ink, "auto", "ตัวอักษรปุ่มไม่รู้จัก = อัตโนมัติ");
for (const p of GRAD_PRESETS) ok(readableOn(p.stops).every((c) => contrast(c, "#FFFFFF") >= 3), `ชุด ${p.key} อ่านได้บนพื้นขาวหลังปรับ`);
eq(readableOn(["#1E3A8A", "#2563EB"]), ["#1E3A8A", "#2563EB"], "สีที่อ่านได้อยู่แล้วไม่เปลี่ยน");
eq(buttonInk({ ...GRADIENT_DEFAULT.button, stops: ["#12E2FF", "#5EF2C2"] }), "#111111", "ปุ่มสีสว่าง = ตัวอักษรดำ");
eq(buttonInk({ ...GRADIENT_DEFAULT.button, stops: ["#1E3A8A", "#7C3AED"] }), "#FFFFFF", "ปุ่มสีเข้ม = ตัวอักษรขาว");
eq(buttonInk({ ...GRADIENT_DEFAULT.button, ink: "light", stops: ["#12E2FF", "#5EF2C2"] }), "#FFFFFF", "บังคับขาวได้");
const css = gradientCss(g);
ok(css.includes("html:root .sec-title") && css.includes("background-clip:text"), "หัวข้อใช้ background-clip:text");
ok(css.includes("html:root[data-theme=dark] .sec-title"), "ธีมกลางคืนใช้สีจริง");
ok(css.includes("padding-block:.12em;margin-block:-.12em"), "เผื่อสระ/วรรณยุกต์ไทย");
ok(css.includes("filter:drop-shadow") && css.includes("text-shadow:none"), "สไลด์ใช้ drop-shadow แทน text-shadow");
ok(css.includes(".add-btn:not(.add-more)") && css.includes(".btn-primary"), "ปุ่มตะกร้า + ปุ่มหลัก");
ok(css.includes("prefers-reduced-motion") && css.includes("forced-colors"), "ลดการเคลื่อนไหว + โหมดสีบังคับ");
ok(!/[<"]/.test(css), "CSS ไม่มี < หรือ \" (ปลอดภัยใน <style>)");
const only = gradientCss(parseGradient({ text: { on: true, hero: false, heading: true, eyebrow: false } }));
ok(!only.includes(".s-title{") && !only.includes(".add-btn"), "เลือกเฉพาะส่วน");
// ตัวอักษรไหล + ชื่อร้าน + แถบปรึกษา (2026-12-11)
const def = parseGradient({ text: { on: true } });
ok(def.text.anim && def.text.brand && def.text.cta && def.text.speed === "normal", "ค่าเริ่มต้น: ไหล + ชื่อร้าน + แถบปรึกษา (ค่าเก่าที่ไม่มีช่องนี้ได้ไหลทันที)");
eq(parseGradient({ text: { on: true, speed: "x" } }).text.speed, "normal", "ความเร็วไม่รู้จัก = ปกติ");
const flow = gradientCss(def);
ok(flow.includes("@keyframes mdwGradFlow") && flow.includes("animation:mdwGradFlow 5s"), "มี keyframes + ระยะเวลาตามความเร็ว");
ok(flow.includes("background-size:200% 200%"), "แถบ 200% สองแกน (ทุกมุม)");
ok(flow.includes("html:root .logo-name") && flow.includes("html:root .cta h2"), "ชื่อร้าน + หัวข้อแถบปรึกษา");
ok(flow.includes(".footer .logo-name"), "ท้ายเว็บ (พื้นเข้ม) ใช้สีจริง");
ok(/prefers-reduced-motion:reduce\)\{[^}]*\.logo-name[^}]*\{animation:none/.test(flow), "ลดการเคลื่อนไหว = หยุด");
const still = gradientCss(parseGradient({ text: { on: true, anim: false, brand: false, cta: false } }));
ok(!still.includes("mdwGradFlow") && !/\.logo-name[^{]*\{background-image/.test(still) && !/\.cta h2[^{]*\{background-image/.test(still), "ปิดไหล/ชื่อร้าน/แถบปรึกษาได้");
ok(gradientCss(parseGradient({ text: { on: true, speed: "slow" } })).includes("mdwGradFlow 8s"), "ช้า = 8 วินาที");
ok(!/[<"]/.test(flow), "CSS ไหลไม่มี < หรือ \"");
console.log(`gradient: ผ่าน ${n} ข้อ`);
