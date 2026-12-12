// โลโก้ลูกค้าองค์กร (src/lib/trust-logos.ts + parseTrust): ค่าเริ่มต้น · ตรวจค่า · class/ตัวแปร CSS · จำนวนบนหน้าแรก · แถวเลื่อน
import assert from "node:assert/strict";
import { LOGO_MAX, LOGO_STYLE_DEFAULT, homeLogos, isLogoStyleDefault, logoStyleClass, logoStyleVars, marqueeItems, parseLogoStyle, splitRows } from "../../src/lib/trust-logos";
import { parseTrust } from "../../src/lib/home";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(parseLogoStyle({}), LOGO_STYLE_DEFAULT, "ค่าว่าง = หน้าตาปัจจุบัน");
eq(parseLogoStyle("x"), LOGO_STYLE_DEFAULT, "ค่าผิด = ค่าเริ่มต้น");
ok(isLogoStyleDefault(parseLogoStyle(null)), "isLogoStyleDefault");
const s = parseLogoStyle({ layout: "grid", rows: "2", speed: "fast", dir: "right", pause: false, size: "l", frame: "shadow", spin: false, tone: "gray", names: false, band: "light", homeMax: 2, allPage: false });
eq([s.layout, s.rows, s.speed, s.dir, s.pause, s.size, s.frame, s.tone, s.names, s.band, s.allPage], ["grid", 2, "fast", "right", false, "l", "shadow", "gray", false, "light", false], "อ่านค่าครบ");
eq(s.homeMax, 4, "จำนวนบนหน้าแรกอย่างน้อย 4");
eq(parseLogoStyle({ homeMax: 999 }).homeMax, LOGO_MAX, `ไม่เกิน ${LOGO_MAX}`);
eq(parseLogoStyle({ size: "xl", frame: "neon", layout: "3d" }).size, "m", "ค่าที่ไม่รู้จัก = ค่าเริ่มต้น");

const cls = logoStyleClass(parseLogoStyle({ frame: "rainbow", spin: false, tone: "gray", names: false, dir: "right", pause: false }));
for (const c of ["hl-f-rainbow", "hl-nospin", "hl-gray", "hl-nonames", "hl-rev", "hl-nopause", "hl-sz-m"]) ok(cls.includes(c), `class ${c}`);
ok(!logoStyleClass(parseLogoStyle({ layout: "grid", dir: "right" })).includes("hl-rev"), "ตารางไม่มีทิศทาง");
eq(logoStyleVars(parseLogoStyle({ size: "l", speed: "slow" })), { "--hl-w": "240px", "--hl-h": "144px", "--hl-img": "114px", "--hl-sec": "4.6s", "--hl-gk": "1" }, "ตัวแปรขนาด/ความเร็ว");
eq(logoStyleVars(parseLogoStyle({ gap: "l" }))["--hl-gk"], "1.6", "ระยะห่าง");
ok(logoStyleClass(parseLogoStyle({ frame: "line", card: "clear" })).includes("hl-clear"), "พื้นโปร่งใส");
ok(!logoStyleClass(parseLogoStyle({ frame: "rainbow", card: "clear" })).includes("hl-clear"), "กรอบรุ้งพื้นขาวเสมอ");
eq(parseLogoStyle({ gap: "x", card: "y" }).gap, "m", "ระยะห่างผิด = ปกติ");

const L = Array.from({ length: 10 }, (_, i) => ({ id: i, show: i !== 3 }));
eq(homeLogos(L, LOGO_STYLE_DEFAULT).length, 9, "ซ่อนแล้วไม่แสดง");
eq(homeLogos(L, parseLogoStyle({ homeMax: 4 })).map((x) => x.id), [0, 1, 2, 4], "จำกัดจำนวน (นับเฉพาะที่แสดง)");
const m = marqueeItems([{ a: 1 }, { a: 2 }, { a: 3 }]);
eq(m.length, 8, "แถวเลื่อนต่อซ้ำให้ครบ 8");
eq(m.filter((x) => x.rep).length, 5, "ตัวที่ซ้ำมี rep");
eq(marqueeItems([]).length, 0, "ไม่มีโลโก้ = ว่าง");
eq(splitRows([1, 2, 3, 4, 5, 6, 7], 2), [[1, 2, 3, 4], [5, 6, 7]], "2 แถว แบ่งครึ่ง");
eq(splitRows([1, 2, 3], 2), [[1, 2, 3]], "น้อยกว่า 6 = แถวเดียว");

const t = parseTrust({ logos: [{ key: "trust/2026/12/a.webp", name: "A" }, { key: "trust/2026/12/a.webp", name: "dup" }, { key: "evil/x.webp" }, { key: "trust/2026/12/b.webp", name: "B", show: false, href: "javascript:alert(1)" }], logoStyle: { size: "s" } });
eq(t.logos.map((l) => [l.name, l.show, l.href]), [["A", true, null], ["B", false, null]], "parseTrust: ตัดซ้ำ/key ผิด/ลิงก์อันตราย · show");
eq(t.logoStyle.size, "s", "parseTrust อ่าน logoStyle");
console.log(`trust-logos: ผ่าน ${n} ข้อ`);
