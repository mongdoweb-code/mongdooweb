// โลโก้และชื่อร้านบนหน้าร้าน — ฟังก์ชันล้วน ใช้ได้ทั้ง server (หน้าร้าน/หลังบ้าน) และ client (ตัวอย่างสดในหลังบ้าน)
// ค่าเก็บใน ShopSetting.brand แก้ที่ /admin/home/brand · {} หรือค่าผิดรูปแบบ = หน้าตาเดิม (จุดส้ม + "มองดูเว็บ" + "MONGDOWEB LED")
// ใช้ที่: หัวเว็บ · เมนูมือถือ · ท้ายเว็บ · หน้าชำระเงิน · แถบเมนูหลังบ้าน · หน้าเข้าสู่ระบบหลังบ้าน
// ชื่อบนเอกสารขาย/ใบปะหน้าใช้ "ชื่อร้าน (ตามกฎหมาย)" ในตั้งค่าร้าน แยกกัน (เอกสารบัญชีต้องเป็นชื่อจดทะเบียน)
// ประเด็นที่จัดการให้อัตโนมัติ:
//  - โลโก้ที่มีชื่อร้านอยู่ในรูปแล้ว → ปิด "แสดงชื่อข้างโลโก้" ได้ (alt ของรูปเป็นชื่อร้าน ผู้ใช้โปรแกรมอ่านหน้าจอยังได้ยินชื่อ)
//  - พื้นเข้ม (ท้ายเว็บ, ธีมกลางคืน, แถบเมนูหลังบ้าน) → ใช้ "โลโก้สำหรับพื้นเข้ม" ถ้ามี ไม่มีก็ใช้โลโก้หลัก
//  - ความสูงโลโก้ 24–64px · มือถือจำกัดไม่เกิน 36px ไม่ให้หัวเว็บสูงเกิน (ใน shop.css)

export type BrandMark = "dot" | "image" | "none";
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
};

export const BRAND_NAME_MAX = 40;
export const BRAND_SUB_MAX = 40;
export const BRAND_H_MIN = 24;
export const BRAND_H_MAX = 64;
export const BRAND_DEFAULT: Brand = { name: "มองดูเว็บ", sub: "MONGDOWEB LED", mark: "dot", logoKey: null, darkKey: null, logoH: 40, showText: true };
export const BRAND_KEY_RE = /^brand\/\d{4}\/\d{2}\/[a-z0-9]+\.webp$/;
export const BRAND_MARKS: { key: BrandMark; label: string; hint: string }[] = [
  { key: "dot", label: "สัญลักษณ์เดิม", hint: "สี่เหลี่ยมส้มจุดขาว" },
  { key: "image", label: "รูปโลโก้ของร้าน", hint: "อัปโหลด PNG พื้นใส / JPG / WEBP" },
  { key: "none", label: "ตัวหนังสืออย่างเดียว", hint: "ไม่มีสัญลักษณ์" },
];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : null);
const key = (v: unknown) => (typeof v === "string" && BRAND_KEY_RE.test(v) ? v : null);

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
  };
}

/** ข้อผิดพลาดก่อนบันทึก (หลังบ้าน) — null = ใช้ได้ */
export function brandError(raw: Record<string, unknown>): string | null {
  const name = clean(raw.name, 200) ?? "";
  if (!name) return "กรุณาใส่ชื่อร้าน";
  if (name.length > BRAND_NAME_MAX) return `ชื่อร้านยาวเกิน ${BRAND_NAME_MAX} ตัวอักษร`;
  if ((clean(raw.sub, 200) ?? "").length > BRAND_SUB_MAX) return `บรรทัดเล็กยาวเกิน ${BRAND_SUB_MAX} ตัวอักษร`;
  if (raw.mark === "image" && !key(raw.logoKey)) return "เลือกแบบรูปโลโก้แล้ว กรุณาอัปโหลดรูปโลโก้";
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
  // วงกลมหมุนตอนชี้เมาส์ (Icon hover effect) — ครอบเฉพาะสัญลักษณ์/รูปโลโก้ · ขนาดวงตามความสูงโลโก้ (--logo-h)
  if (mark) mark = `<span class="logo-ic"${image ? style : ""}>${mark}</span>`;
  const words = text ? `<div class="logo-txt"><span class="logo-name">${esc(b.name)}</span>${withSub ? `<small>${esc(sub)}</small>` : ""}</div>` : "";
  return mark + words;
}

/** URL รูปจาก key (เหมือน mediaUrl — แยกไว้ให้ใช้ฝั่ง client ได้) */
export const brandUrls = (b: Brand): BrandUrls => ({ logo: b.logoKey ? `/media/${b.logoKey}` : null, dark: b.darkKey ? `/media/${b.darkKey}` : null });
