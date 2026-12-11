// สีไล่ระดับ (Gradient) หน้าร้าน — ตั้งค่าร้าน → สีไล่ระดับ: ฟังก์ชันล้วน ใช้ได้ทั้ง server (สร้าง CSS) และ client (ตัวอย่างสด)
// ส่วนที่ใช้: หัวข้อสไลด์ (hero) · หัวข้อส่วนต่างๆ · ข้อความเล็กเหนือหัวข้อ (eyebrow) · ปุ่มหลัก (สั่งซื้อ/ใส่ตะกร้า)
// ประเด็นที่มักถูกมองข้าม (จัดการให้อัตโนมัติ):
//  - หัวข้อบนพื้นขาว: สีสว่าง (ฟ้า/มิ้นต์) อ่านไม่ออก → ธีมกลางวันปรับสีให้เข้มขึ้นจนตัดกับพื้นอย่างน้อย 3:1 (ตัวอักษรใหญ่ WCAG AA) · ธีมกลางคืน/สไลด์ใช้สีจริง
//  - สระ/วรรณยุกต์บน (ไทย) ล้นกล่องบรรทัด → background-clip:text ไม่วาดส่วนที่ล้น จึงเผื่อ padding บน/ล่างแล้วหักด้วย margin ติดลบ
//  - ข้อความบนรูปสไลด์: เงา text-shadow จะทะลุตัวอักษรโปร่งใส → ใช้ filter:drop-shadow แทน
//  - ตัวอักษรบนปุ่ม: เลือกขาว/ดำอัตโนมัติจากความต่างสีที่แย่ที่สุดตลอดแถบสี
//  - โหมดสีบังคับ (Windows High Contrast) / เบราว์เซอร์ที่ไม่รองรับ background-clip:text → กลับเป็นสีปกติ
//  - ลดการเคลื่อนไหว (prefers-reduced-motion) → ปุ่มไม่เลื่อนสีตอนชี้ · ตัวอักษรไม่ไหล
// ตัวอักษรไหล (Animated Gradient Text): แถบไป–กลับ ขนาด 200% เลื่อนช้าๆ แบบสลับทิศ (ไม่มีจุดกระตุก) ใช้ได้ทุกมุม · ความเร็ว ช้า/ปกติ/เร็ว
// ส่วนเพิ่ม: ชื่อร้าน (.logo-name หัวเว็บ/เมนูมือถือ/ท้ายเว็บ/หน้าชำระเงิน) · หัวข้อแถบปรึกษา (.cta h2)

export type GradStops = string[];
export type GradSpeed = "slow" | "normal" | "fast";
/** วินาทีต่อหนึ่งเที่ยว (ไป หรือ กลับ) */
export const GRAD_SPEEDS: Record<GradSpeed, { sec: number; label: string }> = { slow: { sec: 8, label: "ช้า" }, normal: { sec: 5, label: "ปกติ" }, fast: { sec: 3, label: "เร็ว" } };
export type Grad = { stops: GradStops; angle: number };
export type GradientSet = {
  /** หัวข้อ (ข้อความ) */
  text: Grad & { on: boolean; hero: boolean; heading: boolean; eyebrow: boolean; brand: boolean; cta: boolean; anim: boolean; speed: GradSpeed };
  /** ปุ่มหลัก */
  button: Grad & { on: boolean; ink: "auto" | "light" | "dark"; anim: boolean; cart: boolean; primary: boolean };
};

export const GRAD_PRESETS: { key: string; label: string; stops: GradStops; angle: number }[] = [
  { key: "cyber", label: "ไซเบอร์ (ฟ้า–ฟ้าอมเขียว)", stops: ["#4F6BFF", "#2FA8FF", "#12E2FF"], angle: 90 },
  { key: "aurora", label: "ออโรรา (น้ำเงิน–ฟ้า–มิ้นต์)", stops: ["#5B7CFA", "#22D3EE", "#5EF2C2"], angle: 90 },
  { key: "brand", label: "ส้มแบรนด์ (ส้ม–ทอง)", stops: ["#E8461F", "#F26B3A", "#FFB547"], angle: 90 },
  { key: "sunset", label: "พระอาทิตย์ตก (ชมพู–ส้ม)", stops: ["#F43F5E", "#F97316", "#FBBF24"], angle: 90 },
  { key: "neon", label: "นีออน (ม่วง–ชมพู)", stops: ["#7C3AED", "#C026D3", "#F472B6"], angle: 90 },
  { key: "ocean", label: "ทะเลลึก (ฟ้า–น้ำเงิน)", stops: ["#06B6D4", "#2563EB", "#1E3A8A"], angle: 90 },
  { key: "rgb", label: "RGB (ไฟเปลี่ยนสี)", stops: ["#FF3D6E", "#FFB020", "#2BD67B", "#2F8CFF"], angle: 90 },
  { key: "gold", label: "ทองหรู", stops: ["#B7791F", "#F6D365", "#B7791F"], angle: 90 },
  { key: "garden", label: "สวน (เขียว–เหลือง)", stops: ["#15803D", "#22C55E", "#A3E635"], angle: 90 },
];

export const GRAD_MAX_STOPS = 4;
export const GRADIENT_DEFAULT: GradientSet = {
  text: { on: false, stops: GRAD_PRESETS[0].stops, angle: 90, hero: true, heading: true, eyebrow: false, brand: true, cta: true, anim: true, speed: "normal" },
  button: { on: false, stops: GRAD_PRESETS[1].stops, angle: 90, ink: "auto", anim: true, cart: true, primary: true },
};

const HEX = /^#[0-9A-F]{6}$/;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const angle = (v: unknown, d: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? ((Math.round(n) % 360) + 360) % 360 : d;
};
const stops = (v: unknown, d: GradStops): GradStops => {
  const s = Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x.trim().toUpperCase() : "")).filter((x) => HEX.test(x)).slice(0, GRAD_MAX_STOPS) : [];
  return s.length >= 2 ? s : d;
};

export function parseGradient(raw: unknown): GradientSet {
  const o = obj(typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw);
  const t = obj(o.text), b = obj(o.button), D = GRADIENT_DEFAULT;
  return {
    text: {
      on: bool(t.on, D.text.on), stops: stops(t.stops, D.text.stops), angle: angle(t.angle, D.text.angle),
      hero: bool(t.hero, D.text.hero), heading: bool(t.heading, D.text.heading), eyebrow: bool(t.eyebrow, D.text.eyebrow),
      brand: bool(t.brand, D.text.brand), cta: bool(t.cta, D.text.cta), anim: bool(t.anim, D.text.anim),
      speed: t.speed === "slow" || t.speed === "fast" ? t.speed : "normal",
    },
    button: {
      on: bool(b.on, D.button.on), stops: stops(b.stops, D.button.stops), angle: angle(b.angle, D.button.angle),
      ink: b.ink === "light" || b.ink === "dark" ? b.ink : "auto", anim: bool(b.anim, D.button.anim),
      cart: bool(b.cart, D.button.cart), primary: bool(b.primary, D.button.primary),
    },
  };
}

export const isGradientOff = (g: GradientSet) => !g.text.on && !g.button.on;

// ---- สี: ความสว่าง/ความต่าง (WCAG) ----
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => "#" + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("").toUpperCase();
const lin = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export const luminance = (h: string) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** ทำให้สีเข้มขึ้นทีละน้อย (ผสมดำ คงโทนสี) จนตัดกับพื้นได้ตามต้องการ */
export function darkenFor(c: string, bg: string, min: number) {
  const base = rgb(c);
  for (let k = 0; k <= 1.0001; k += 0.04) {
    const out = hex(base.map((v) => v * (1 - k)));
    if (contrast(out, bg) >= min) return out;
  }
  return "#111111";
}
/** ความต่างที่แย่ที่สุดของแถบสีกับพื้น */
export const worstContrast = (s: GradStops, bg: string) => Math.min(...s.map((c) => contrast(c, bg)));
/** แถบสีที่อ่านได้บนพื้นขาว (หัวข้อใหญ่ ≥ 3:1) */
export const readableOn = (s: GradStops, bg = "#FFFFFF", min = 3) => s.map((c) => (contrast(c, bg) >= min ? c : darkenFor(c, bg, min)));
/** ตัวอักษรบนปุ่ม: ขาวหรือดำ ที่ความต่างกับสีที่แย่ที่สุดของแถบมากกว่า */
export function buttonInk(b: GradientSet["button"]) {
  if (b.ink === "light") return "#FFFFFF";
  if (b.ink === "dark") return "#111111";
  return worstContrast(b.stops, "#FFFFFF") >= worstContrast(b.stops, "#111111") ? "#FFFFFF" : "#111111";
}

export const gradCss = (g: Grad, s: GradStops = g.stops) => `linear-gradient(${g.angle}deg,${s.join(",")})`;
/** แถบยาวสองเท่า (ไป–กลับ) สำหรับเลื่อนสีตอนชี้ปุ่ม */
const loopCss = (g: Grad, s: GradStops = g.stops) => `linear-gradient(${g.angle}deg,${[...s, ...s.slice(0, -1).reverse()].join(",")})`;

// ---- selector ของหน้าร้าน ----
export const SEL = {
  hero: [".s-title"],
  heading: [".sec-title", ".pc-title", ".ccar-h", ".vg-h"],
  eyebrow: [".eyebrow"],
  brand: [".logo-name"],
  cta: [".cta h2"],
  cart: [".add-btn:not(.add-more)"],
  primary: [".btn-primary"],
};

const TEXT_BASE = "-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;-webkit-box-decoration-break:clone;box-decoration-break:clone";
// เผื่อสระ/วรรณยุกต์บน-ล่างภาษาไทย (background-clip:text วาดเฉพาะภายในกล่อง) + กว้างเท่าข้อความ (สีไล่ครบทั้งแถบแม้หัวข้อสั้น)
const THAI_PAD = "padding-block:.12em;margin-block:-.12em;width:fit-content;max-width:100%";

/**
 * CSS ของสีไล่ระดับ · scope = root ของหน้า (หน้าร้านจริง: "html:root" — ชนะกฎสีเดิมของธีมกลางคืน · ตัวอย่างในหลังบ้าน: ".gr-pv")
 * light = ราก/ตัวเลือกของธีมกลางวัน (หน้าร้านจริงใช้ data-theme) — หัวข้อบนพื้นสว่างใช้สีที่ปรับให้อ่านได้
 */
export function gradientCss(g: GradientSet, scope = "html:root", opts: { light?: string; dark?: string } = {}) {
  if (isGradientOff(g)) return "";
  const light = opts.light ?? `${scope}:not([data-theme=dark])`;
  const dark = opts.dark ?? `${scope}[data-theme=dark]`;
  const out: string[] = [];
  const within = (root: string, sels: string[]) => sels.map((s) => `${root} ${s}`).join(",");
  const t = g.text;
  if (t.on) {
    // ไหล = แถบไป–กลับ ขยาย 200% ทั้งสองแกน แล้วเลื่อนมุมซ้ายบน → ขวาล่าง สลับทิศ (ได้ทุกมุมของแถบสี ไม่กระตุกตอนวนรอบ)
    const paint = (s: GradStops) => (t.anim ? loopCss(t, s) : gradCss(t, s));
    const real = paint(t.stops);
    const soft = paint(readableOn(t.stops));
    const flow = t.anim ? `;background-size:200% 200%;background-position:0% 0%;animation:mdwGradFlow ${GRAD_SPEEDS[t.speed].sec}s ease-in-out infinite alternate` : "";
    const blocks: string[] = [];
    // หัวข้อส่วนต่างๆ + eyebrow + ชื่อร้าน + หัวข้อแถบปรึกษา: กลางวัน = สีที่อ่านได้บนพื้นขาว · กลางคืน = สีจริง
    const onPage = [...(t.heading ? SEL.heading : []), ...(t.eyebrow ? SEL.eyebrow : []), ...(t.brand ? SEL.brand : []), ...(t.cta ? SEL.cta : [])];
    if (onPage.length) {
      blocks.push(`${within(scope, onPage)}{background-image:${soft};${TEXT_BASE};${THAI_PAD}${flow}}`);
      blocks.push(`${within(dark, onPage)}{background-image:${real}}`);
      // ส่วนพื้นเข้มในธีมกลางวัน (ตัวช่วยเลือกไฟ / ท้ายเว็บ) ใช้สีจริง
      blocks.push(`${within(light, onPage.flatMap((s) => [`.finder ${s}`, `.footer ${s}`]))}{background-image:${real}}`);
    }
    if (t.brand) {
      // ชื่อร้านเป็น inline: ไม่ต้องกว้างเท่าข้อความ/หักขอบ · ตัวเล็กใต้ชื่อ (MONGDOWEB LED) ยังเป็นสีเดิม
      blocks.push(`${within(scope, SEL.brand)}{display:inline-block;width:auto;margin-block:0;padding-block:.1em;line-height:1.1}`);
    }
    if (t.hero) {
      // หัวข้อบนรูปสไลด์: สีจริง + เงาแบบ drop-shadow (text-shadow ทะลุตัวอักษรโปร่งใส)
      blocks.push(`${within(scope, SEL.hero)}{background-image:${real};${TEXT_BASE};${THAI_PAD};text-shadow:none;filter:drop-shadow(0 2px 14px rgba(0,0,0,.45))${flow}}`);
      blocks.push(`${within(scope, [".slide.align-center .s-title"])}{margin-inline:auto}`);
    }
    out.push(`@supports ((-webkit-background-clip:text) or (background-clip:text)){${blocks.join("")}}`);
    if (t.anim) {
      out.push(`@keyframes mdwGradFlow{from{background-position:0% 0%}to{background-position:100% 100%}}`);
      // ลดการเคลื่อนไหว: หยุดนิ่งที่สีตั้งต้น
      out.push(`@media (prefers-reduced-motion:reduce){${within(scope, [...SEL.hero, ...onPage])}{animation:none}}`);
    }
  }
  const b = g.button;
  const btnSel = [...(b.cart ? SEL.cart : []), ...(b.primary ? SEL.primary : [])];
  if (b.on && btnSel.length) {
    const ink = buttonInk(b);
    const all = within(scope, btnSel);
    const hov = btnSel.map((s) => `${scope} ${s}:hover,${scope} ${s}:focus-visible`).join(",");
    out.push(
      `${all}{background:${b.anim ? loopCss(b) : gradCss(b)};background-size:${b.anim ? "200% 100%" : "100% 100%"};background-position:0 50%;color:${ink};border-color:transparent;transition:background-position .45s ease,box-shadow .25s,transform .2s}` +
        `${all} svg{stroke:currentColor}` +
        `${hov}{background:${b.anim ? loopCss(b) : gradCss(b)};background-size:${b.anim ? "200% 100%" : "100% 100%"};background-position:${b.anim ? "100% 50%" : "0 50%"};color:${ink};box-shadow:0 8px 22px -8px ${b.stops[Math.floor(b.stops.length / 2)]}99${b.anim ? "" : ";filter:brightness(1.06)"}}`,
    );
    out.push(`@media (prefers-reduced-motion:reduce){${all}{transition:none}}`);
  }
  // โหมดสีบังคับ: ใช้สีระบบ
  out.push(`@media (forced-colors:active){${within(scope, [...SEL.hero, ...SEL.heading, ...SEL.eyebrow, ...SEL.brand, ...SEL.cta])}{-webkit-text-fill-color:CanvasText;color:CanvasText;background:none;animation:none}}`);
  return out.join("\n");
}
