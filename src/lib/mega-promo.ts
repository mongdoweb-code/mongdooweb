// กล่องแนะนำด้านขวาของเมนูหมวดสินค้า (Mega menu) ที่ตั้งค่าได้จากหลังบ้าน (/admin/home/mega)
// ฟังก์ชันล้วน: ใช้ทั้ง server (ตรวจ/บันทึก, ส่งให้ shell.js ผ่าน <script id="mdw-shop">) และตัวแก้ไข (ตัวอย่างสด)
// {} ในฐานข้อมูล = หน้าตาเดิมทุกอย่าง (MEGA_DEFAULT)
import { isProductSlug } from "./slug";

export type MegaFinderStyle = "dark" | "orange" | "cream";
export type MegaBestMode = "auto" | "pick";

export type MegaGroupKey = "water" | "outdoor" | "building" | "deco";
export const MEGA_GROUP_KEYS: MegaGroupKey[] = ["water", "outdoor", "building", "deco"];

export type MegaPromo = {
  /** หัวคอลัมน์ (กลุ่มหมวด) — ใช้ทั้งเมนูหมวดสินค้า ลิ้นชักมือถือ หน้าหมวดสินค้าทั้งหมด และหลังบ้าน */
  groups: Record<MegaGroupKey, string>;
  /** แถบล่างของเมนู: ข้อความซ้าย ({n} = จำนวนหมวด, ว่าง = ไม่แสดง) + ข้อความลิงก์ขวา */
  foot: { text: string; link: string };
  /** กล่องตัวช่วยเลือกไฟ */
  finder: { show: boolean; eyebrow: string; title: string; text: string; cta: string; href: string; style: MegaFinderStyle };
  /** กล่องสินค้าแนะนำ: auto = สินค้าขายดีตัวแรกที่สั่งซื้อได้ (แบบเดิม) · pick = สินค้าที่เลือก (หมด/ปิดขาย → กลับไปใช้แบบอัตโนมัติ) */
  best: { show: boolean; mode: MegaBestMode; pick: string; label: string; button: string };
};

export const MEGA_STYLES: Record<MegaFinderStyle, string> = { dark: "ดำ (เดิม)", orange: "ส้มแบรนด์", cream: "ครีมอ่อน" };
export const MEGA_LIMITS = { group: 30, footText: 80, footLink: 40, eyebrow: 40, title: 80, text: 160, cta: 40, href: 300, label: 40, button: 20 } as const;

export const MEGA_GROUP_DEFAULT: Record<MegaGroupKey, string> = { water: "งานน้ำ", outdoor: "สวนและภายนอก", building: "อาคารและภายใน", deco: "อุปกรณ์และตกแต่ง" };

export const MEGA_DEFAULT: MegaPromo = {
  groups: { ...MEGA_GROUP_DEFAULT },
  foot: { text: "{n} หมวดสินค้า · ส่งไว 2–3 วัน", link: "ดูหมวดสินค้าทั้งหมด" },
  finder: {
    show: true,
    eyebrow: "ตัวช่วยเลือกไฟ",
    title: "ไม่แน่ใจว่าควรใช้รุ่นไหน?",
    text: "ตอบ 3 ข้อ เราแนะนำรุ่นที่เหมาะพร้อมอุปกรณ์ที่ต้องใช้",
    cta: "เริ่มเลือกไฟ",
    href: "/#finder",
    style: "dark",
  },
  best: { show: true, mode: "auto", pick: "", label: "ขายดีอันดับ 1", button: "ใส่ตะกร้า" },
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : null);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** ลิงก์ที่ยอมให้ใช้: หน้าในเว็บ (/…), #ส่วนในหน้า, https://, tel:, mailto: — อื่นๆ = null */
export function safeMegaHref(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > MEGA_LIMITS.href || /[\s<>"'`\\]/.test(s)) return null;
  if (/^\/(?!\/)/.test(s) || /^#[\w-]+$/.test(s)) return s;
  if (/^https:\/\/[^/\s]+\.[^/\s]+/i.test(s)) return s;
  if (/^tel:\+?[\d-]{6,20}$/.test(s)) return s;
  if (/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return s;
  return null;
}

/** อ่านค่าจากฐานข้อมูล/ฟอร์มแบบไม่พัง — ช่องที่ผิด/ว่าง (ที่ต้องมี) ใช้ค่าเดิม */
export function parseMegaPromo(raw: unknown): MegaPromo {
  const r = obj(raw), f = obj(r.finder), b = obj(r.best), D = MEGA_DEFAULT;
  const style = typeof f.style === "string" && f.style in MEGA_STYLES ? (f.style as MegaFinderStyle) : D.finder.style;
  const pick = typeof b.pick === "string" && isProductSlug(b.pick.normalize("NFC").trim()) ? b.pick.normalize("NFC").trim() : "";
  const g = obj(r.groups), ft = obj(r.foot);
  const groups = Object.fromEntries(MEGA_GROUP_KEYS.map((k) => [k, clean(g[k], MEGA_LIMITS.group) || D.groups[k]])) as Record<MegaGroupKey, string>;
  return {
    groups,
    foot: { text: clean(ft.text, MEGA_LIMITS.footText) ?? D.foot.text, link: clean(ft.link, MEGA_LIMITS.footLink) || D.foot.link },
    finder: {
      show: bool(f.show, D.finder.show),
      eyebrow: clean(f.eyebrow, MEGA_LIMITS.eyebrow) ?? D.finder.eyebrow,
      title: clean(f.title, MEGA_LIMITS.title) || D.finder.title,
      text: clean(f.text, MEGA_LIMITS.text) ?? D.finder.text,
      cta: clean(f.cta, MEGA_LIMITS.cta) || D.finder.cta,
      href: safeMegaHref(f.href) ?? D.finder.href,
      style,
    },
    best: {
      show: bool(b.show, D.best.show),
      mode: b.mode === "pick" && pick ? "pick" : "auto",
      pick,
      label: clean(b.label, MEGA_LIMITS.label) ?? D.best.label,
      button: clean(b.button, MEGA_LIMITS.button) || D.best.button,
    },
  };
}

/** ข้อความแถบล่าง: {n} → จำนวนหมวด */
export const megaFootText = (t: string, n: number) => t.replace(/\{n\}/g, String(n));
/** ชื่อกลุ่มที่ใช้แสดง (คีย์ตัวพิมพ์ใหญ่ WATER… จากฐานข้อมูลก็ได้) */
export const megaGroupLabel = (m: Pick<MegaPromo, "groups">, key: string) => {
  const k = key.toLowerCase() as MegaGroupKey;
  return m.groups[k] ?? MEGA_GROUP_DEFAULT[k] ?? key;
};

/** ตรวจก่อนบันทึก — คืนข้อความแรกที่ผิด (field = ช่องที่ต้องแก้) */
export function megaError(raw: unknown): { field: string; msg: string } | null {
  const r = obj(raw), f = obj(r.finder), b = obj(r.best), g = obj(r.groups);
  for (const k of MEGA_GROUP_KEYS) if (k in g && !clean(g[k], 999)) return { field: `group-${k}`, msg: "กรอกหัวคอลัมน์ให้ครบทั้ง 4 กลุ่ม" };
  if (!clean(obj(r.foot).link, 999) && "foot" in r) return { field: "foot-link", msg: "กรอกข้อความลิงก์ \"ดูหมวดสินค้าทั้งหมด\"" };
  const finderOn = f.show !== false, bestOn = b.show !== false;
  if (finderOn) {
    if (!clean(f.title, 999)) return { field: "finder-title", msg: "กรอกหัวข้อของกล่องตัวช่วยเลือกไฟ" };
    if (!clean(f.cta, 999)) return { field: "finder-cta", msg: "กรอกข้อความปุ่มของกล่องตัวช่วยเลือกไฟ" };
    if (!safeMegaHref(f.href)) return { field: "finder-href", msg: "ลิงก์ปุ่มไม่ถูกต้อง — ใช้ /หน้าในเว็บ, #ส่วนในหน้า, https://, tel: หรือ mailto:" };
  }
  if (bestOn && b.mode === "pick") {
    const p = typeof b.pick === "string" ? b.pick.normalize("NFC").trim() : "";
    if (!p || !isProductSlug(p)) return { field: "best-pick", msg: "เลือกสินค้าที่จะแนะนำ หรือเปลี่ยนเป็นแบบอัตโนมัติ" };
  }
  if (bestOn && !clean(b.button, 999)) return { field: "best-button", msg: "กรอกข้อความปุ่มของกล่องสินค้าแนะนำ" };
  return null;
}

export const isMegaDefault = (m: MegaPromo) => JSON.stringify(m) === JSON.stringify(MEGA_DEFAULT);

/** สินค้าแนะนำแบบอัตโนมัติ (ตรงกับ shell.js): สินค้าขายดีที่ติดป้าย "ขายดี" และสั่งซื้อได้ตัวแรก ไม่มี = สินค้าขายดีที่สั่งซื้อได้ตัวแรก */
export type MegaItem = { id: string; price: number; inStock?: boolean; best?: boolean; badge?: string };
export const megaCanBuy = (p: MegaItem | undefined | null) => !!p && p.price > 0 && p.inStock !== false;
export function megaAutoPick<T extends MegaItem>(catalog: T[]): T | undefined {
  const best = catalog.filter((p) => p.best);
  return best.find((p) => p.badge === "ขายดี" && megaCanBuy(p)) ?? best.find(megaCanBuy);
}
/** สินค้าที่จะแสดงจริง: โหมดเลือกเอง + สินค้ายังสั่งซื้อได้ = ตัวนั้น · ไม่งั้นแบบอัตโนมัติ */
export function megaBestFor<T extends MegaItem>(m: MegaPromo, catalog: T[]): { item: T | undefined; fallback: boolean } {
  if (m.best.mode === "pick") {
    const p = catalog.find((x) => x.id === m.best.pick);
    if (megaCanBuy(p)) return { item: p, fallback: false };
    return { item: megaAutoPick(catalog), fallback: true };
  }
  return { item: megaAutoPick(catalog), fallback: false };
}
