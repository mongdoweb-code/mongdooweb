// โลโก้ลูกค้าองค์กร — การแสดงผล (หลังบ้าน → หน้าร้าน › โลโก้ลูกค้าองค์กร) · ฟังก์ชันล้วน ใช้ได้ทั้ง server และ client (ตัวอย่างสด)
// เก็บใน ShopSetting.trust.logoStyle · {} หรือค่าผิด = หน้าตาที่ใช้อยู่ (แถวเดียวเลื่อนอัตโนมัติ การ์ดขาวกรอบรุ้ง ชื่อตัวบาง แถบพื้นเข้ม)

export type LogoLayout = "marquee" | "grid";
export type LogoSpeed = "slow" | "normal" | "fast";
export type LogoSize = "s" | "m" | "l";
export type LogoFrame = "rainbow" | "line" | "shadow" | "none";
export type LogoTone = "color" | "gray";
export type LogoBand = "dark" | "light";
export type LogoGap = "s" | "m" | "l";
export type LogoCard = "white" | "clear";
export type LogoStyle = {
  layout: LogoLayout;
  /** แถวเลื่อน 1 หรือ 2 แถว (แถวที่ 2 วิ่งสวนทาง) */
  rows: 1 | 2;
  speed: LogoSpeed;
  dir: "left" | "right";
  /** ชี้เมาส์แล้วหยุด */
  pause: boolean;
  size: LogoSize;
  frame: LogoFrame;
  /** กรอบรุ้งหมุน (เฉพาะกรอบรุ้ง) */
  spin: boolean;
  /** สีจริง หรือ ขาวดำ (ชี้แล้วเป็นสี) */
  tone: LogoTone;
  names: boolean;
  band: LogoBand;
  /** ระยะห่างระหว่างการ์ด */
  gap: LogoGap;
  /** พื้นการ์ด ขาว หรือ โปร่งใส (โลโก้ PNG พื้นใส) — กรอบรุ้งใช้พื้นขาวเสมอ */
  card: LogoCard;
  /** จำนวนโลโก้บนหน้าแรก (0 = ทั้งหมด) — ที่เหลือดูที่หน้า "ลูกค้าของเรา" */
  homeMax: number;
  /** หน้า /clients + ปุ่ม "ดูทั้งหมด" */
  allPage: boolean;
};

export const LOGO_MAX = 60;
export const LOGO_STYLE_DEFAULT: LogoStyle = {
  layout: "marquee", rows: 1, speed: "normal", dir: "left", pause: true, size: "m", frame: "rainbow", spin: true,
  tone: "color", names: true, band: "dark", gap: "m", card: "white", homeMax: 0, allPage: true,
};
/** ขนาดการ์ด (กว้าง × สูง) และความสูงโลโก้สูงสุด (px) */
export const LOGO_SIZES: Record<LogoSize, { label: string; w: number; h: number; img: number }> = {
  s: { label: "เล็ก", w: 160, h: 96, img: 70 },
  m: { label: "กลาง", w: 200, h: 120, img: 92 },
  l: { label: "ใหญ่", w: 240, h: 144, img: 114 },
};
/** วินาทีต่อโลโก้ 1 ตัว (แถวยาวขึ้น = ใช้เวลาวนนานขึ้น ความเร็วจริงคงที่) */
export const LOGO_SPEEDS: Record<LogoSpeed, { label: string; sec: number }> = {
  slow: { label: "ช้า", sec: 4.6 },
  normal: { label: "ปกติ", sec: 3.2 },
  fast: { label: "เร็ว", sec: 2 },
};
export const LOGO_GAPS: Record<LogoGap, { label: string; k: number }> = { s: { label: "ชิด", k: 0.6 }, m: { label: "ปกติ", k: 1 }, l: { label: "ห่าง", k: 1.6 } };
export const LOGO_FRAMES: Record<LogoFrame, string> = { rainbow: "กรอบรุ้ง", line: "เส้นบาง", shadow: "เงานุ่ม", none: "ไม่มีกรอบ" };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

export function parseLogoStyle(raw: unknown): LogoStyle {
  const o = obj(raw), D = LOGO_STYLE_DEFAULT;
  const n = typeof o.homeMax === "number" ? o.homeMax : typeof o.homeMax === "string" ? Number(o.homeMax) : NaN;
  return {
    layout: pick(o.layout, ["marquee", "grid"] as const, D.layout),
    rows: o.rows === 2 || o.rows === "2" ? 2 : 1,
    speed: pick(o.speed, ["slow", "normal", "fast"] as const, D.speed),
    dir: o.dir === "right" ? "right" : "left",
    pause: bool(o.pause, D.pause),
    size: pick(o.size, ["s", "m", "l"] as const, D.size),
    frame: pick(o.frame, ["rainbow", "line", "shadow", "none"] as const, D.frame),
    spin: bool(o.spin, D.spin),
    tone: o.tone === "gray" ? "gray" : "color",
    names: bool(o.names, D.names),
    band: o.band === "light" ? "light" : "dark",
    gap: pick(o.gap, ["s", "m", "l"] as const, D.gap),
    card: o.card === "clear" ? "clear" : "white",
    homeMax: Number.isFinite(n) && n > 0 ? Math.min(LOGO_MAX, Math.max(4, Math.round(n))) : 0,
    allPage: bool(o.allPage, D.allPage),
  };
}

export const isLogoStyleDefault = (s: LogoStyle) => JSON.stringify(s) === JSON.stringify(LOGO_STYLE_DEFAULT);

/** class ของกล่องโลโก้ (ใช้คู่กับ trust-holo.css) */
export function logoStyleClass(s: LogoStyle) {
  return [
    `hl-sz-${s.size}`, `hl-f-${s.frame}`,
    s.frame === "rainbow" && !s.spin ? "hl-nospin" : "",
    s.tone === "gray" ? "hl-gray" : "",
    s.names ? "" : "hl-nonames",
    s.card === "clear" && s.frame !== "rainbow" ? "hl-clear" : "",
    s.layout === "marquee" && s.dir === "right" ? "hl-rev" : "",
    s.layout === "marquee" && !s.pause ? "hl-nopause" : "",
  ].filter(Boolean).join(" ");
}
/** ตัวแปร CSS: ขนาดการ์ด/โลโก้ + ความเร็ว */
export function logoStyleVars(s: LogoStyle): Record<string, string> {
  const z = LOGO_SIZES[s.size];
  return { "--hl-w": `${z.w}px`, "--hl-h": `${z.h}px`, "--hl-img": `${z.img}px`, "--hl-sec": `${LOGO_SPEEDS[s.speed].sec}s`, "--hl-gk": String(LOGO_GAPS[s.gap].k) };
}

/** โลโก้ที่แสดงบนหน้าแรก (เปิดแสดง + จำกัดจำนวน) */
export function homeLogos<T extends { show?: boolean }>(logos: T[], s: LogoStyle): T[] {
  const shown = logos.filter((l) => l.show !== false);
  return s.homeMax ? shown.slice(0, s.homeMax) : shown;
}

/** แถวเลื่อน: ต่อซ้ำให้ยาวพอเต็มจอ (อย่างน้อย 8 ตัว) แล้วต่อชุดที่ 2 เพื่อวนไม่สะดุด · rep = ตัวที่ซ้ำ (ซ่อนจากโปรแกรมอ่านหน้าจอ) */
export function marqueeItems<T>(logos: T[], min = 8): (T & { rep?: boolean })[] {
  if (!logos.length) return [];
  const want = Math.max(min, logos.length);
  const out: (T & { rep?: boolean })[] = [];
  for (let i = 0; out.length < want; i++) out.push((i < logos.length ? { ...logos[i] } : { ...logos[i % logos.length], rep: true }) as T & { rep?: boolean });
  return out;
}

/** 2 แถว: แบ่งครึ่ง (แถวบนได้เศษ) — โลโก้น้อยกว่า 6 ตัวใช้แถวเดียว */
export function splitRows<T>(logos: T[], rows: 1 | 2): T[][] {
  if (rows === 1 || logos.length < 6) return [logos];
  const half = Math.ceil(logos.length / 2);
  return [logos.slice(0, half), logos.slice(half)];
}
