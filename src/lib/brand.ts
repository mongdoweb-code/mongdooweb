// โลโก้และชื่อร้านบนหน้าร้าน — ฟังก์ชันล้วน ใช้ได้ทั้ง server (หน้าร้าน/หลังบ้าน) และ client (ตัวอย่างสดในหลังบ้าน)
// ค่าเก็บใน ShopSetting.brand แก้ที่ /admin/home/brand · {} หรือค่าผิดรูปแบบ = หน้าตาเดิม (จุดส้ม + "มองดูเว็บ" + "MONGDOWEB LED")
// ใช้ที่: หัวเว็บ · เมนูมือถือ · ท้ายเว็บ · หน้าชำระเงิน · แถบเมนูหลังบ้าน · หน้าเข้าสู่ระบบหลังบ้าน
// ชื่อบนเอกสารขาย/ใบปะหน้าใช้ "ชื่อร้าน (ตามกฎหมาย)" ในตั้งค่าร้าน แยกกัน (เอกสารบัญชีต้องเป็นชื่อจดทะเบียน)
// ประเด็นที่จัดการให้อัตโนมัติ:
//  - โลโก้ที่มีชื่อร้านอยู่ในรูปแล้ว → ปิด "แสดงชื่อข้างโลโก้" ได้ (alt ของรูปเป็นชื่อร้าน ผู้ใช้โปรแกรมอ่านหน้าจอยังได้ยินชื่อ)
//  - พื้นเข้ม (ท้ายเว็บ, ธีมกลางคืน, แถบเมนูหลังบ้าน) → ใช้ "โลโก้สำหรับพื้นเข้ม" ถ้ามี ไม่มีก็ใช้โลโก้หลัก
//  - ความสูงโลโก้ 24–64px · มือถือจำกัดไม่เกิน 36px ไม่ให้หัวเว็บสูงเกิน (ใน shop.css)

import { GRAD_PRESETS, contrast } from "./gradient";

export type BrandMark = "dot" | "image" | "none";
/** สีตัวอักษรชื่อร้าน/บรรทัดเล็ก: ค่าเดิม (ตามธีม/สีไล่ระดับทั้งร้าน) · สีเดียว · ไล่สี (2–4 สี + มุม + ไหล) */
export type BrandFill = { mode: "default" | "solid" | "grad"; color: string; stops: string[]; angle: number; anim: boolean; speed: "slow" | "normal" | "fast" };
export const FILL_SPEEDS = { slow: 9, normal: 6, fast: 3.5 } as const;
export const FILL_DEFAULT: BrandFill = { mode: "default", color: "", stops: ["#E8461F", "#F26B3A", "#FFB547"], angle: 90, anim: false, speed: "normal" };
/** ชุดไล่สีสำเร็จรูปสำหรับชื่อร้าน (ใช้ชุดเดียวกับ "สีไล่ระดับ" ของร้าน + เพิ่มโทนเข้ม) */
export const FILL_PRESETS: { key: string; label: string; stops: string[]; angle: number }[] = [
  ...GRAD_PRESETS.map((g) => ({ key: g.key, label: g.label, stops: g.stops, angle: g.angle })),
  { key: "night", label: "กลางคืน (น้ำเงินเข้ม–ม่วง)", stops: ["#1E3A8A", "#4338CA", "#7C3AED"], angle: 90 },
  { key: "fire", label: "ไฟ (แดง–ส้ม)", stops: ["#B91C1C", "#EA580C", "#F59E0B"], angle: 90 },
  { key: "mono", label: "ถ่าน (ดำ–เทา)", stops: ["#111111", "#4B4B4B", "#111111"], angle: 90 },
];
/** พื้นหลังไอคอนโลโก้: วงกลมมีรอยบาก (เดิม) · วงกลม · สี่เหลี่ยมมุมมน · สี่เหลี่ยม · ไม่มี */
export type BrandShape = "notch" | "circle" | "rounded" | "square" | "none";
/** เอฟเฟกต์ไอคอนตอนชี้เมาส์ */
export type BrandFx = "spin" | "pulse" | "bounce" | "tilt" | "glow" | "shine" | "none";
/** ไอคอนแท็บเบราว์เซอร์ (favicon) + ไอคอนแอปบนมือถือ */
export type BrandFav = "default" | "logo" | "mark" | "upload";
export type BrandFavShape = "square" | "rounded" | "circle";
export type Brand = {
  /** ชื่อร้านที่แสดง (≤ 40 ตัวอักษร) */
  name: string;
  /** บรรทัดเล็กใต้ชื่อ (≤ 40) — "" = ไม่แสดง */
  sub: string;
  /** สัญลักษณ์หน้าชื่อ: จุดส้มเดิม / รูปโลโก้ที่อัปโหลด / ไม่มี */
  mark: BrandMark;
  /** รูปโลโก้หลัก (brand/YYYY/MM/*.webp) */
  logoKey: string | null;
  /** รูปโลโก้สำหรับพื้นเข้ม (ไม่บังคับ) */
  darkKey: string | null;
  /** ความสูงรูปโลโก้บนหัวเว็บ (px) */
  logoH: number;
  /** แสดงชื่อ/บรรทัดเล็กข้างรูปโลโก้ (แบบรูปโลโก้เท่านั้น — แบบอื่นแสดงเสมอ) */
  showText: boolean;
  /** สีสี่เหลี่ยมของสัญลักษณ์เดิม — "" = ส้มของร้าน */
  markColor: string;
  /** พื้นหลังไอคอน + สี ("" = ส้มอ่อนเดิม) + ระยะขอบรอบไอคอน (px) */
  icShape: BrandShape;
  icColor: string;
  icPad: number;
  /** เอฟเฟกต์ตอนชี้เมาส์ + เล่นวนตลอดเวลา (ช้า ๆ) */
  icFx: BrandFx;
  icLoop: boolean;
  /** ไอคอนอยู่ซ้าย/ขวาของชื่อ · ท้ายเว็บวางไอคอนไว้บนชื่อ (กึ่งกลาง) · ระยะห่างไอคอนกับชื่อ (px) */
  layout: "left" | "right";
  footStack: boolean;
  gap: number;
  /** ขนาด (px) / น้ำหนักตัวอักษรชื่อร้าน · ขนาดบรรทัดเล็ก · บรรทัดเล็กอยู่บน/ล่างชื่อ */
  nameSize: number;
  nameWeight: 500 | 600 | 700 | 800;
  subSize: number;
  subPos: "below" | "above";
  /** สีชื่อร้าน / สีบรรทัดเล็ก */
  nameFill: BrandFill;
  subFill: BrandFill;
  /** favicon: ไฟล์เดิม · จากรูปโลโก้หลัก · จากสัญลักษณ์เดิม · อัปโหลดแยก (favKey) */
  fav: BrandFav;
  favKey: string | null;
  /** พื้นหลัง favicon "" = โปร่งใส · รูปทรง · ระยะขอบ (% ของด้าน) */
  favBg: string;
  favShape: BrandFavShape;
  favPad: number;
};

export const BRAND_NAME_MAX = 40;
export const BRAND_SUB_MAX = 40;
export const BRAND_H_MIN = 24;
export const BRAND_H_MAX = 64;
export const BRAND_DEFAULT: Brand = {
  name: "มองดูเว็บ", sub: "MONGDOWEB LED", mark: "dot", logoKey: null, darkKey: null, logoH: 40, showText: true,
  markColor: "", icShape: "notch", icColor: "", icPad: 14, icFx: "spin", icLoop: false,
  layout: "left", footStack: false, gap: 10, nameSize: 20, nameWeight: 800, subSize: 11, subPos: "below",
  nameFill: FILL_DEFAULT, subFill: FILL_DEFAULT,
  fav: "default", favKey: null, favBg: "", favShape: "rounded", favPad: 10,
};
export const BRAND_SHAPES: { key: BrandShape; label: string }[] = [
  { key: "notch", label: "วงกลมมีรอยบาก" },
  { key: "circle", label: "วงกลม" },
  { key: "rounded", label: "มุมมน" },
  { key: "square", label: "สี่เหลี่ยม" },
  { key: "none", label: "ไม่มีพื้น" },
];
export const BRAND_FX: { key: BrandFx; label: string; hint: string }[] = [
  { key: "spin", label: "หมุน", hint: "พื้นหมุน 1 รอบ ไอคอนเด้ง" },
  { key: "pulse", label: "ชีพจร", hint: "พื้นขยายเป็นวงแสง" },
  { key: "bounce", label: "กระโดด", hint: "ไอคอนเด้งขึ้นลง" },
  { key: "tilt", label: "เอียง", hint: "ไอคอนเอียงเล็กน้อย" },
  { key: "glow", label: "เรืองแสง", hint: "แสงส้มรอบไอคอน" },
  { key: "shine", label: "แสงวาบ", hint: "แสงสะท้อนพาดผ่าน" },
  { key: "none", label: "ไม่มี", hint: "นิ่ง" },
];
export const BRAND_FAVS: { key: BrandFav; label: string; hint: string }[] = [
  { key: "default", label: "ไอคอนเดิม", hint: "โลโก้จากใบแจ้งหนี้" },
  { key: "logo", label: "จากรูปโลโก้หลัก", hint: "ต้องอัปโหลดโลโก้ก่อน" },
  { key: "mark", label: "จากสัญลักษณ์เดิม", hint: "สี่เหลี่ยมจุดขาว (สีตามที่ตั้ง)" },
  { key: "upload", label: "อัปโหลดแยก", hint: "รูปจัตุรัส ≥ 512px" },
];
export const BRAND_PAD = { min: 4, max: 24 };
export const BRAND_GAP = { min: 4, max: 24 };
export const BRAND_NAME_SIZE = { min: 14, max: 30 };
export const BRAND_SUB_SIZE = { min: 9, max: 14 };
export const BRAND_FAV_PAD = { min: 0, max: 30 };
export const BRAND_WEIGHTS = [500, 600, 700, 800] as const;
export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const BRAND_KEY_RE = /^brand\/\d{4}\/\d{2}\/[a-z0-9]+\.webp$/;
export const BRAND_MARKS: { key: BrandMark; label: string; hint: string }[] = [
  { key: "dot", label: "สัญลักษณ์เดิม", hint: "สี่เหลี่ยมส้มจุดขาว" },
  { key: "image", label: "รูปโลโก้ของร้าน", hint: "อัปโหลด PNG พื้นใส / JPG / WEBP" },
  { key: "none", label: "ตัวหนังสืออย่างเดียว", hint: "ไม่มีสัญลักษณ์" },
];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : null);
const key = (v: unknown) => (typeof v === "string" && BRAND_KEY_RE.test(v) ? v : null);
const pick = <T extends string>(v: unknown, list: readonly { key: T }[] | readonly T[], d: T): T => {
  const keys = (list as readonly (T | { key: T })[]).map((x) => (typeof x === "string" ? x : x.key));
  return keys.includes(v as T) ? (v as T) : d;
};
const hex = (v: unknown) => (typeof v === "string" && HEX_RE.test(v.trim()) ? v.trim().toUpperCase() : "");
const num = (v: unknown, r: { min: number; max: number }, d: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(r.max, Math.max(r.min, Math.round(n))) : d;
};
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

export function parseBrand(raw: unknown): Brand {
  const o = obj(typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw);
  const D = BRAND_DEFAULT;
  const name = clean(o.name, BRAND_NAME_MAX) || D.name;
  const sub = clean(o.sub, BRAND_SUB_MAX);
  const logoKey = key(o.logoKey);
  const darkKey = key(o.darkKey);
  // แบบรูปโลโก้แต่ไม่มีรูป = กลับเป็นสัญลักษณ์เดิม (หน้าร้านต้องมีโลโก้เสมอ)
  const mark: BrandMark = o.mark === "image" ? (logoKey ? "image" : "dot") : o.mark === "none" ? "none" : "dot";
  const h = typeof o.logoH === "number" ? o.logoH : typeof o.logoH === "string" && o.logoH.trim() ? Number(o.logoH) : NaN;
  return {
    name,
    sub: sub === null ? D.sub : sub,
    mark,
    logoKey,
    darkKey,
    logoH: Number.isFinite(h) ? Math.min(BRAND_H_MAX, Math.max(BRAND_H_MIN, Math.round(h))) : D.logoH,
    showText: mark !== "image" || (typeof o.showText === "boolean" ? o.showText : true),
    markColor: hex(o.markColor),
    icShape: pick(o.icShape, BRAND_SHAPES, D.icShape),
    icColor: hex(o.icColor),
    icPad: num(o.icPad, BRAND_PAD, D.icPad),
    icFx: pick(o.icFx, BRAND_FX, D.icFx),
    icLoop: bool(o.icLoop, false),
    layout: o.layout === "right" ? "right" : "left",
    footStack: bool(o.footStack, false),
    gap: num(o.gap, BRAND_GAP, D.gap),
    nameSize: num(o.nameSize, BRAND_NAME_SIZE, D.nameSize),
    nameWeight: (BRAND_WEIGHTS as readonly number[]).includes(Number(o.nameWeight)) ? (Number(o.nameWeight) as Brand["nameWeight"]) : D.nameWeight,
    subSize: num(o.subSize, BRAND_SUB_SIZE, D.subSize),
    subPos: o.subPos === "above" ? "above" : "below",
    nameFill: parseFill(o.nameFill),
    subFill: parseFill(o.subFill),
    ...favOf(o, logoKey),
  };
}

/** สีตัวอักษร: สีเดียวต้องมีรหัสสี · ไล่สี 2–4 สี · ค่าผิด = ค่าเดิม */
export function parseFill(raw: unknown): BrandFill {
  const o = obj(raw);
  const D = FILL_DEFAULT;
  const stops = Array.isArray(o.stops) ? o.stops.map(hex).filter(Boolean).slice(0, 4) : [];
  const color = hex(o.color);
  let mode: BrandFill["mode"] = o.mode === "solid" ? "solid" : o.mode === "grad" ? "grad" : "default";
  if (mode === "solid" && !color) mode = "default";
  if (mode === "grad" && stops.length < 2) mode = "default";
  return {
    mode,
    color,
    stops: stops.length >= 2 ? stops : D.stops,
    angle: num(o.angle, { min: 0, max: 360 }, D.angle),
    anim: bool(o.anim, false),
    speed: o.speed === "slow" || o.speed === "fast" ? o.speed : "normal",
  };
}
/** อ่านยากบนพื้นสว่าง (ขาว) / พื้นมืด (#16181C) — ที่นั่นใช้สีเดิมแทนอัตโนมัติ */
export function fillReadability(f: BrandFill): { light: boolean; dark: boolean } {
  if (f.mode === "default") return { light: true, dark: true };
  const cs = f.mode === "solid" ? [f.color] : f.stops;
  const bad = (bg: string, min: number) => cs.filter((c) => contrast(c, bg) < min).length > cs.length / 2;
  return { light: !bad("#FFFFFF", 2), dark: !bad("#16181C", 3) };
}
/** CSS gradient ของชื่อร้าน (ไหล = แถบไป–กลับ ขยาย 200%) */
export function fillGradient(f: BrandFill): string {
  const s = f.anim ? [...f.stops, ...f.stops.slice(0, -1).reverse()] : f.stops;
  return `linear-gradient(${f.angle}deg,${s.join(",")})`;
}
/** คลาส + CSS var ของสีตัวอักษร (p = "nf" ชื่อร้าน / "sf" บรรทัดเล็ก) */
function fillAttrs(f: BrandFill, p: "nf" | "sf"): { cls: string[]; vars: string[] } {
  if (f.mode === "default") return { cls: [], vars: [] };
  const r = fillReadability(f);
  const cls = [`${p}-${f.mode === "solid" ? "s" : "g"}`];
  if (!r.light) cls.push(`${p}-lt`);
  if (!r.dark) cls.push(`${p}-dk`);
  if (f.mode === "grad" && f.anim) cls.push(`${p}-anim`);
  const vars = f.mode === "solid" ? [`--${p}-c:${f.color}`] : [`--${p}-g:${fillGradient(f)}`, ...(f.anim ? [`--${p}-sec:${FILL_SPEEDS[f.speed]}s`] : [])];
  return { cls, vars };
}

/** favicon: แบบที่ต้องใช้รูปแต่ไม่มีรูป = กลับเป็นไอคอนเดิม */
function favOf(o: Record<string, unknown>, logoKey: string | null) {
  const favKey = key(o.favKey);
  let fav = pick(o.fav, BRAND_FAVS, "default");
  if ((fav === "logo" && !logoKey) || (fav === "upload" && !favKey)) fav = "default";
  return {
    fav,
    favKey,
    favBg: hex(o.favBg),
    favShape: pick(o.favShape, ["square", "rounded", "circle"] as const, "rounded"),
    favPad: num(o.favPad, BRAND_FAV_PAD, BRAND_DEFAULT.favPad),
  };
}

/** ข้อผิดพลาดก่อนบันทึก (หลังบ้าน) — null = ใช้ได้ */
export function brandError(raw: Record<string, unknown>): string | null {
  const name = clean(raw.name, 200) ?? "";
  if (!name) return "กรุณาใส่ชื่อร้าน";
  if (name.length > BRAND_NAME_MAX) return `ชื่อร้านยาวเกิน ${BRAND_NAME_MAX} ตัวอักษร`;
  if ((clean(raw.sub, 200) ?? "").length > BRAND_SUB_MAX) return `บรรทัดเล็กยาวเกิน ${BRAND_SUB_MAX} ตัวอักษร`;
  if (raw.mark === "image" && !key(raw.logoKey)) return "เลือกแบบรูปโลโก้แล้ว กรุณาอัปโหลดรูปโลโก้";
  for (const [k, label] of [["nameFill", "สีชื่อร้าน"], ["subFill", "สีบรรทัดเล็ก"]] as const) {
    const f = obj(raw[k]);
    if (f.mode === "solid" && !hex(f.color)) return `${label}: กรุณาเลือกสี`;
    if (f.mode === "grad" && (!Array.isArray(f.stops) || f.stops.filter((c) => hex(c)).length < 2)) return `${label}: ไล่สีต้องมีอย่างน้อย 2 สี`;
  }
  for (const [k, label] of [["markColor", "สีสัญลักษณ์"], ["icColor", "สีพื้นหลังไอคอน"], ["favBg", "สีพื้นหลัง favicon"]] as const)
    if (typeof raw[k] === "string" && raw[k] && !HEX_RE.test(String(raw[k]).trim())) return `${label}ต้องเป็นรหัสสีแบบ #RRGGBB`;
  if (raw.fav === "logo" && !key(raw.logoKey)) return "favicon จากรูปโลโก้: กรุณาอัปโหลดรูปโลโก้หลักก่อน";
  if (raw.fav === "upload" && !key(raw.favKey)) return "favicon แบบอัปโหลดแยก: กรุณาอัปโหลดรูปก่อน";
  return null;
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const safeUrl = (u: string | null | undefined) => (u && /^(\/(?!\/)|https:\/\/)[^\s"'<>]*$/.test(u) ? u : null);

export type BrandUrls = { logo: string | null; dark: string | null };
export type BrandPlace = "header" | "drawer" | "footer" | "checkout" | "admin";

/**
 * เนื้อในของ .logo (สัญลักษณ์ + ชื่อ) — HTML ที่ escape แล้ว
 * dark: พื้นเข้มเสมอ (ท้ายเว็บ/เมนูหลังบ้าน) → ใช้โลโก้พื้นเข้มถ้ามี · ที่อื่นสลับตามธีมกลางวัน/กลางคืนด้วย CSS
 */
export function brandHtml(b: Brand, urls: BrandUrls, place: BrandPlace, opts: { sub?: string | null } = {}) {
  const logo = safeUrl(urls.logo);
  const dark = safeUrl(urls.dark);
  const onDark = place === "footer" || place === "admin";
  const sub = opts.sub === undefined ? b.sub : opts.sub ?? "";
  const withSub = place !== "drawer" && sub;
  const image = b.mark === "image" && logo;
  const text = !image || b.showText;
  const alt = text ? "" : esc(b.name);
  const style = ` style="--logo-h:${b.logoH}px"`;
  let mark = "";
  if (image) {
    if (onDark) mark = `<img class="logo-img" src="${esc(dark ?? logo)}" alt="${alt}"${style} decoding="async">`;
    else if (dark) mark = `<img class="logo-img is-light has-dark" src="${esc(logo)}" alt="${alt}"${style} decoding="async"><img class="logo-img is-dark" src="${esc(dark)}" alt="${alt}"${style} decoding="async">`;
    else mark = `<img class="logo-img" src="${esc(logo)}" alt="${alt}"${style} decoding="async">`;
  } else if (b.mark !== "none") mark = '<div class="logo-mark"><span></span></div>';
  // พื้นหลังไอคอน + เอฟเฟกต์ตอนชี้เมาส์ (brand-logo.css) — ครอบเฉพาะสัญลักษณ์/รูปโลโก้ · ขนาดพื้นตามความสูงโลโก้ (--logo-h) + ระยะขอบ
  // หลังบ้าน (แถบเมนู/หน้าเข้าสู่ระบบ) ไม่ใส่คลาสเอฟเฟกต์ → ตัวครอบเฉย ๆ
  if (mark) {
    const D = BRAND_DEFAULT;
    const fx = place !== "admin";
    const stack = place === "footer" && b.footStack;
    const cls = ["logo-ic"];
    if (fx) cls.push("ic-on", `ic-${b.icShape}`, `fx-${b.icFx}`);
    if (fx && b.icLoop && b.icFx !== "none") cls.push("fx-loop");
    if (stack) cls.push("lo-stack");
    else if (b.layout === "right" && text) cls.push("lo-right");
    if (b.gap !== D.gap && text) cls.push("lo-gap");
    const vars: string[] = [];
    if (image) vars.push(`--logo-h:${b.logoH}px`);
    if (fx && b.icPad !== D.icPad) vars.push(`--ic-pad:${b.icPad}px`);
    if (fx && b.icColor) vars.push(`--ic-c:${b.icColor}`);
    if (b.markColor) vars.push(`--mk-c:${b.markColor}`);
    if (b.gap !== D.gap && text) vars.push(`--lo-gap:${b.gap}px`);
    mark = `<span class="${cls.join(" ")}"${vars.length ? ` style="${vars.join(";")}"` : ""}>${mark}</span>`;
  }
  const tv: string[] = [];
  if (b.nameSize !== BRAND_DEFAULT.nameSize) tv.push(`--nm-fs:${b.nameSize}px`);
  if (b.nameWeight !== BRAND_DEFAULT.nameWeight) tv.push(`--nm-fw:${b.nameWeight}`);
  if (b.subSize !== BRAND_DEFAULT.subSize) tv.push(`--sb-fs:${b.subSize}px`);
  const tcls = ["logo-txt"];
  if (tv.length) tcls.push("nm-x");
  // สีชื่อร้าน/บรรทัดเล็ก (ไม่ใช้กับแถบเมนูหลังบ้าน — พื้นเข้มคงที่)
  if (place !== "admin") {
    const nf = fillAttrs(b.nameFill, "nf");
    const sf = withSub ? fillAttrs(b.subFill, "sf") : { cls: [], vars: [] };
    tcls.push(...nf.cls, ...sf.cls);
    tv.push(...nf.vars, ...sf.vars);
  }
  if (b.subPos === "above" && withSub) tcls.push("sub-top");
  const words = text ? `<div class="${tcls.join(" ")}"${tv.length ? ` style="${tv.join(";")}"` : ""}><span class="logo-name">${esc(b.name)}</span>${withSub ? `<small>${esc(sub)}</small>` : ""}</div>` : "";
  return mark + words;
}

/** URL รูปจาก key (เหมือน mediaUrl — แยกไว้ให้ใช้ฝั่ง client ได้) */
export const brandUrls = (b: Brand): BrandUrls => ({ logo: b.logoKey ? `/media/${b.logoKey}` : null, dark: b.darkKey ? `/media/${b.darkKey}` : null });

/** ขนาด favicon/ไอคอนแอปที่ /api/brand-icon/<size> สร้างให้ */
export const BRAND_ICON_SIZES = [32, 180, 192, 512] as const;
/** รูปต้นฉบับของ favicon — null = ใช้ไฟล์เดิม (public/icons) */
export function favSource(b: Brand): { kind: "image"; key: string } | { kind: "mark"; color: string } | null {
  if (b.fav === "logo" && b.logoKey) return { kind: "image", key: b.logoKey };
  if (b.fav === "upload" && b.favKey) return { kind: "image", key: b.favKey };
  if (b.fav === "mark") return { kind: "mark", color: b.markColor || "#F26B38" };
  return null;
}
