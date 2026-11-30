// หน้ารับประกัน (/warranty) แบบ A: การ์ดสรุปตัวเลข · หัวข้อเป็นการ์ดมีไอคอน/สี · ขั้นตอนเลขเป็นช่อง · แถบติดต่อ
// ฟังก์ชันล้วน ใช้ทั้งหน้าร้านและหลังบ้าน (ตัวอย่างสด) — ข้อความหลักยังแก้ที่ "หน้าเนื้อหา / FAQ" เหมือนเดิม (## หัวข้อ = การ์ด 1 ใบ)
// ค่าเก็บใน ShopSetting.warrantyLayout · {} = ค่าเริ่มต้น (การ์ดสรุป 4 ใบ + สีหัวข้ออัตโนมัติจากคำในหัวข้อ + แถบติดต่อ)

export const WA_TONES = {
  auto: "อัตโนมัติ (ตามคำในหัวข้อ)",
  ok: "เขียว · รับประกัน",
  ship: "ฟ้า · ขนส่ง",
  no: "แดง · ไม่รับประกัน (✕ หน้ารายการ)",
  steps: "ส้ม · ขั้นตอน (รายการเลขเป็นช่อง)",
  ret: "ม่วง · คืนสินค้า/คืนเงิน",
  info: "เทา · ข้อมูลทั่วไป",
} as const;
export type WaTone = keyof typeof WA_TONES;
export type RealTone = Exclude<WaTone, "auto">;

export const WA_ICONS = {
  shield: "โล่ (รับประกัน)",
  truck: "รถขนส่ง",
  ret: "ลูกศรวน (คืนสินค้า)",
  chat: "แชท / LINE",
  ban: "ห้าม",
  check: "เครื่องหมายถูก",
  clock: "นาฬิกา",
  money: "เงิน",
  tool: "เครื่องมือ (ซ่อม)",
  box: "กล่องพัสดุ",
  phone: "โทรศัพท์",
  star: "ดาว",
} as const;
export type WaIcon = keyof typeof WA_ICONS;
/** path ของไอคอน (viewBox 24, stroke) — ใช้ทั้งหน้าร้านและหลังบ้าน */
export const WA_ICON_PATH: Record<WaIcon, string> = {
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.4 7.5 9.5 4.4-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  truck: '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3.2v2.8h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  ret: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v.01M17.5 14.5v.01"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5l3 3 5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  phone: '<path d="M5 4h3.5l1.5 4-2 1.3a11 11 0 0 0 6.7 6.7L16 14l4 1.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
};
export const TONE_ICON: Record<RealTone, WaIcon> = { ok: "shield", ship: "truck", no: "ban", steps: "check", ret: "ret", info: "star" };

export type WaCard = { value: string; label: string; icon: WaIcon };
export type WaButton = { label: string; href: string; kind: "line" | "outline" | "primary"; show: boolean };
export type WarrantyLayout = {
  cards: WaCard[];
  /** สี/ไอคอนต่อหัวข้อ (คีย์ = ชื่อหัวข้อ) — ไม่มี = อัตโนมัติ */
  sections: Record<string, { tone: WaTone; icon: WaIcon | "" }>;
  cta: { show: boolean; title: string; sub: string; buttons: WaButton[] };
};

export const WA_DEFAULT: WarrantyLayout = {
  cards: [
    { value: "1 ปี", label: "รับประกันไฟ LED จากการผลิต", icon: "shield" },
    { value: "7 วัน", label: "แจ้งของเสียหายจากการขนส่ง", icon: "truck" },
    { value: "7 วัน", label: "คืนสินค้าที่ยังไม่ใช้งาน", icon: "ret" },
    { value: "LINE", label: "แจ้งเคลมง่าย ทีมงานตอบไว", icon: "chat" },
  ],
  sections: {},
  cta: {
    show: true,
    title: "สินค้ามีปัญหา? แจ้งเราได้เลย",
    sub: "LINE {{lineId}} · โทร {{phone}} · {{hours}}",
    buttons: [
      { label: "แจ้งเคลมทาง LINE", href: "line", kind: "line", show: true },
      { label: "แจ้งเคลม / คืนสินค้าออนไลน์", href: "/claim", kind: "outline", show: true },
      { label: "ส่งข้อความถึงร้าน", href: "/contact", kind: "outline", show: false },
    ],
  },
};
export const WA_LIMITS = { cards: 4, value: 12, label: 60, title: 80, sub: 160, button: 40 } as const;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const txt = (v: unknown, max: number, d = "") => (typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : d);
const isIcon = (v: unknown): v is WaIcon => typeof v === "string" && v in WA_ICON_PATH;
const isTone = (v: unknown): v is WaTone => typeof v === "string" && v in WA_TONES;
/** ลิงก์ปุ่ม: "line" = เพิ่มเพื่อน LINE ของร้าน · หน้าในเว็บ / https:// / tel: / mailto: */
export const safeWaHref = (v: unknown) => {
  const s = typeof v === "string" ? v.trim().slice(0, 300) : "";
  return s === "line" || /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+|tel:\+?[\d-]{3,20}|mailto:[^\s"'<>@]+@[^\s"'<>]+)$/i.test(s) ? s : null;
};
/** คีย์หัวข้อ: ตัดช่องว่าง/เครื่องหมาย ให้แก้ตัวสะกดเล็กน้อยแล้วยังจับคู่ได้ */
export const sectionKey = (title: string) => title.normalize("NFC").replace(/[\s*_/·,()-]+/g, "").toLowerCase().slice(0, 80);

export function parseWarrantyLayout(raw: unknown): WarrantyLayout {
  const o = obj(typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw);
  const D = WA_DEFAULT, L = WA_LIMITS;
  const cards = Array.isArray(o.cards)
    ? o.cards.map(obj).map((c) => ({ value: txt(c.value, L.value), label: txt(c.label, L.label), icon: isIcon(c.icon) ? c.icon : "star" as WaIcon })).filter((c) => c.value).slice(0, L.cards)
    : D.cards.map((c) => ({ ...c }));
  const sections: WarrantyLayout["sections"] = {};
  for (const [k, v] of Object.entries(obj(o.sections)).slice(0, 30)) {
    const r = obj(v), key = sectionKey(k);
    const tone = isTone(r.tone) ? r.tone : "auto", icon = isIcon(r.icon) ? r.icon : "";
    if (key && (tone !== "auto" || icon)) sections[key] = { tone, icon };
  }
  const c = obj(o.cta);
  const buttons = Array.isArray(c.buttons)
    ? c.buttons.map(obj).flatMap((b): WaButton[] => {
        const label = txt(b.label, L.button), href = safeWaHref(b.href);
        return label && href ? [{ label, href, kind: b.kind === "line" || b.kind === "primary" ? b.kind : "outline", show: b.show !== false }] : [];
      }).slice(0, 4)
    : D.cta.buttons.map((b) => ({ ...b }));
  return {
    cards,
    sections,
    cta: { show: c.show !== false, title: txt(c.title, L.title, D.cta.title), sub: txt(c.sub, L.sub, D.cta.sub), buttons },
  };
}
export const isWaDefault = (l: WarrantyLayout) => JSON.stringify(l) === JSON.stringify(parseWarrantyLayout({}));

/** สีอัตโนมัติจากคำในหัวข้อ (และมีรายการเลขหรือไม่) */
export function autoTone(title: string, hasNumbered: boolean): RealTone {
  const t = title.replace(/\s+/g, "");
  if (/ไม่(อยู่|รับ|คุ้ม|ครอบคลุม)|ยกเว้น|ข้อห้าม/.test(t)) return "no";
  if (/ขนส่ง|จัดส่ง|พัสดุ|ไม่ถูกต้อง/.test(t)) return "ship";
  if (/คืนเงิน|คืนสินค้า|เปลี่ยนสินค้า|การคืน/.test(t)) return "ret";
  if (hasNumbered || /ขั้นตอน|วิธี(แจ้ง|เคลม)|แจ้งเคลม/.test(t)) return "steps";
  if (/รับประกัน|ประกัน/.test(t)) return "ok";
  return "info";
}

export type WaSection = { title: string; body: string; tone: RealTone; icon: WaIcon; items: number; numbered: boolean; wide: boolean };
/** แบ่งเนื้อหาด้วย "## หัวข้อ" → ข้อความนำ + การ์ดแต่ละใบ (เนื้อหาในการ์ดยังเป็นข้อความรูปแบบเดิม ให้ renderBody แปลง) */
export function splitSections(body: string, layout: WarrantyLayout): { intro: string; sections: WaSection[] } {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const intro: string[] = [];
  const raw: { title: string; lines: string[] }[] = [];
  for (const l of lines) {
    const h = /^##\s+(.+)$/.exec(l.trimEnd());
    if (h) raw.push({ title: h[1].trim(), lines: [] });
    else if (raw.length) raw[raw.length - 1].lines.push(l);
    else intro.push(l);
  }
  const sections = raw.map(({ title, lines: ls }) => {
    const numbered = ls.some((l) => /^\s*\d+[.)]\s+/.test(l));
    const items = ls.filter((l) => /^\s*([-•]|\d+[.)])\s+/.test(l)).length;
    const plainTitle = title.replace(/\*\*/g, "");
    const set = layout.sections[sectionKey(plainTitle)];
    const tone: RealTone = set && set.tone !== "auto" ? set.tone : autoTone(plainTitle, numbered);
    const icon: WaIcon = set?.icon || TONE_ICON[tone];
    // ครึ่งความกว้าง: หัวข้อสั้น (≤ 3 รายการ ไม่ใช่ขั้นตอน/ข้อห้ามยาว) — วางคู่กันได้
    const wide = tone === "steps" || tone === "no" || items > 3 || ls.join("").length > 420;
    return { title: plainTitle, body: ls.join("\n").trim(), tone, icon, items, numbered, wide };
  });
  // การ์ดครึ่งจอที่เหลือเดี่ยว → เต็มความกว้าง (ไม่ให้มีช่องว่างข้างๆ)
  let run: WaSection[] = [];
  const flush = () => { if (run.length % 2 === 1) run[run.length - 1].wide = true; run = []; };
  for (const s of sections) { if (s.wide) flush(); else run.push(s); }
  flush();
  return { intro: intro.join("\n").trim(), sections };
}

/** {{ตัวแปร}} ในข้อความแถบติดต่อ — ตัวแปรว่างตัดทั้งช่วง (คั่นด้วย ·) */
export function fillVars(s: string, vars: Record<string, string>) {
  return s
    .split("·")
    .filter((part) => ![...part.matchAll(/\{\{(\w+)\}\}/g)].some((m) => !vars[m[1]]))
    .map((part) => part.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? "").trim())
    .filter(Boolean)
    .join(" · ");
}
