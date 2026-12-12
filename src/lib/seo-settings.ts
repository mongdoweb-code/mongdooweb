// SEO และการแชร์ลิงก์ (หลังบ้าน → เนื้อหาและ SEO › SEO และการแชร์ลิงก์) · ฟังก์ชันล้วน ใช้ได้ทั้ง server และ client (ตัวอย่างสด)
// เก็บใน ShopSetting.seo · {} = ข้อความเดิมที่ใช้อยู่ (SEO_DEFAULT) · ใช้กับ: หน้าแรก (title/description/รูปแชร์), ค่าเริ่มต้นทุกหน้า (root layout),
// ชื่อเว็บในการ์ดแชร์ (og:site_name) และรหัสยืนยันเว็บกับ Google / Bing

export type SeoSettings = {
  /** ชื่อเว็บ (og:site_name) — ชื่อที่ Facebook/LINE แสดงเหนือการ์ดแชร์ */
  siteName: string;
  /** หัวข้อหน้าแรกบน Google (แท็บเบราว์เซอร์) */
  homeTitle: string;
  /** คำอธิบายใต้หัวข้อบน Google */
  homeDesc: string;
  /** หัวข้อ/คำอธิบายตอนแชร์หน้าแรก ("" = ใช้ของ Google) */
  shareTitle: string;
  shareDesc: string;
  /** รูปตอนแชร์ลิงก์ (seo/YYYY/MM/*.webp 1200×630) · null = รูปเดิม */
  ogKey: string | null;
  ogAlt: string;
  /** หัวข้อ/คำอธิบายสำรอง ของหน้าที่ไม่ได้ตั้งเอง */
  siteTitle: string;
  siteDesc: string;
  /** รหัสยืนยันความเป็นเจ้าของเว็บ (เฉพาะค่าใน content="…") */
  googleVerify: string;
  bingVerify: string;
};

export const SEO_DEFAULT_OG = "https://images.unsplash.com/photo-1517384084767-6bc118943770?auto=format&fit=crop&w=1200&h=630&q=75";
export const SEO_DEFAULT: SeoSettings = {
  siteName: "มองดูเว็บ",
  homeTitle: "มองดูเว็บ — ไฟ LED สระว่ายน้ำ น้ำพุ และภายนอกอาคาร",
  homeDesc: "ร้านมองดูเว็บ จำหน่ายไฟ LED ใต้น้ำ ไฟสระว่ายน้ำ ไฟน้ำพุ ไฟสนาม และไฟส่องอาคาร กันน้ำ IP67/IP68 รับประกันสินค้า",
  shareTitle: "",
  shareDesc: "ไฟใต้น้ำ ไฟสระว่ายน้ำ ไฟน้ำพุ ไฟสวน และไฟส่องอาคาร กันน้ำ IP67–IP68 ใช้ไฟ DC12V ปลอดภัย ส่งไว 2–3 วัน",
  ogKey: null,
  ogAlt: "แสงสะท้อนบนผิวน้ำสระว่ายน้ำสีฟ้า",
  siteTitle: "มองดูเว็บ — ไฟ LED ใต้น้ำ สระว่ายน้ำ น้ำพุ และไฟสวน",
  siteDesc: "ร้านมองดูเว็บ จำหน่ายไฟ LED ใต้น้ำ ไฟสระว่ายน้ำ ไฟส่องน้ำพุ ไฟสวน และไฟส่องอาคาร",
  googleVerify: "_2vLXq2W9IbdfK94QOhegMuMjtqT15kzfP0Y5kzSYSs",
  bingVerify: "",
};

/** ความยาวที่แนะนำ (ตัวอักษร) — Google ตัดหัวข้อราว 60 ตัว คำอธิบายราว 160 ตัว */
export const SEO_LIMITS = {
  title: { min: 25, best: 60, max: 90 },
  desc: { min: 70, best: 160, max: 300 },
  name: { max: 40 },
  alt: { max: 150 },
};
export const SEO_KEY_RE = /^seo\/\d{4}\/\d{2}\/[a-z0-9]+\.webp$/;
const VERIFY_RE = /^[A-Za-z0-9_-]{8,100}$/;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : undefined);
/** ผู้ใช้วางทั้งแท็ก <meta … content="xxx"> มาได้ — ดึงเฉพาะค่า content */
export function verifyCode(v: unknown): string {
  if (typeof v !== "string") return "";
  const t = v.trim();
  const m = /content\s*=\s*["']([^"']+)["']/i.exec(t);
  return (m ? m[1] : t).trim().slice(0, 100);
}

export function parseSeo(raw: unknown): SeoSettings {
  const o = obj(typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw);
  const D = SEO_DEFAULT, L = SEO_LIMITS;
  const txt = (k: keyof SeoSettings, max: number, emptyOk = false) => {
    const v = clean(o[k], max);
    return v === undefined ? (D[k] as string) : v || (emptyOk ? "" : (D[k] as string));
  };
  const g = o.googleVerify === undefined ? D.googleVerify : verifyCode(o.googleVerify);
  const b = verifyCode(o.bingVerify);
  return {
    siteName: txt("siteName", L.name.max),
    homeTitle: txt("homeTitle", L.title.max),
    homeDesc: txt("homeDesc", L.desc.max),
    shareTitle: txt("shareTitle", L.title.max, true),
    shareDesc: txt("shareDesc", L.desc.max, true),
    ogKey: typeof o.ogKey === "string" && SEO_KEY_RE.test(o.ogKey) ? o.ogKey : null,
    ogAlt: txt("ogAlt", L.alt.max, true),
    siteTitle: txt("siteTitle", L.title.max),
    siteDesc: txt("siteDesc", L.desc.max),
    googleVerify: VERIFY_RE.test(g) ? g : "",
    bingVerify: VERIFY_RE.test(b) ? b : "",
  };
}

/** ข้อความผิดก่อนบันทึก (ไม่ตัดทิ้งเงียบ ๆ) — field = id ช่องในหน้าตั้งค่า */
export function seoError(raw: Record<string, unknown>): { field: string; message: string } | null {
  const L = SEO_LIMITS;
  const s = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : "");
  if (s("homeTitle").length > L.title.max) return { field: "homeTitle", message: `หัวข้อหน้าแรกยาวเกิน ${L.title.max} ตัวอักษร` };
  if (s("homeDesc").length > L.desc.max) return { field: "homeDesc", message: `คำอธิบายหน้าแรกยาวเกิน ${L.desc.max} ตัวอักษร` };
  if (s("shareTitle").length > L.title.max) return { field: "shareTitle", message: `หัวข้อตอนแชร์ยาวเกิน ${L.title.max} ตัวอักษร` };
  if (s("shareDesc").length > L.desc.max) return { field: "shareDesc", message: `คำอธิบายตอนแชร์ยาวเกิน ${L.desc.max} ตัวอักษร` };
  if (s("siteTitle").length > L.title.max) return { field: "siteTitle", message: `หัวข้อสำรองยาวเกิน ${L.title.max} ตัวอักษร` };
  if (s("siteDesc").length > L.desc.max) return { field: "siteDesc", message: `คำอธิบายสำรองยาวเกิน ${L.desc.max} ตัวอักษร` };
  if (s("siteName").length > L.name.max) return { field: "siteName", message: `ชื่อเว็บยาวเกิน ${L.name.max} ตัวอักษร` };
  for (const [k, n] of [["googleVerify", "Google"], ["bingVerify", "Bing"]] as const) {
    const v = verifyCode(raw[k]);
    if (v && !VERIFY_RE.test(v)) return { field: k, message: `รหัสยืนยัน ${n} ไม่ถูกต้อง — วางเฉพาะรหัส หรือทั้งแท็ก <meta …> ที่ได้จาก ${n}` };
  }
  if (raw.ogKey != null && raw.ogKey !== "" && !(typeof raw.ogKey === "string" && SEO_KEY_RE.test(raw.ogKey))) return { field: "ogImg", message: "รูปแชร์ไม่ถูกต้อง — อัปโหลดใหม่" };
  return null;
}

/** คำแนะนำความยาว: ok / short / long (เกินที่ Google แสดง แต่ยังบันทึกได้) */
export function lengthHint(text: string, kind: "title" | "desc"): { tone: "ok" | "short" | "long" | "empty"; msg: string } {
  const n = [...text.trim()].length, L = SEO_LIMITS[kind];
  if (!n) return { tone: "empty", msg: "ว่าง = ใช้ค่าเดิม" };
  if (n < L.min) return { tone: "short", msg: `${n} ตัวอักษร · สั้นไป แนะนำ ${L.min}–${L.best}` };
  if (n > L.best) return { tone: "long", msg: `${n} ตัวอักษร · Google อาจตัดหลัง ~${L.best} ตัว` };
  return { tone: "ok", msg: `${n} ตัวอักษร · ความยาวกำลังดี` };
}

/** URL รูปแชร์ (key ที่อัปโหลด → /media/…, ไม่มี = รูปเดิม) */
export const seoOgUrl = (s: SeoSettings) => (s.ogKey ? `/media/${s.ogKey}` : SEO_DEFAULT_OG);
export const isSeoDefault = (s: SeoSettings) => JSON.stringify(s) === JSON.stringify(SEO_DEFAULT);
