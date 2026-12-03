// ขนส่ง + ลิงก์ติดตามพัสดุ — แก้ได้จากหลังบ้าน /admin/settings/carriers (ShopSetting.carriers, {} = CARRIER_PRESETS)
// ไฟล์ล้วน (ใช้ได้ทั้ง server/client): ตรวจค่า, หาขนส่งจากชื่อที่เก็บในคำสั่งซื้อ (ชื่อ/ชื่อเรียกอื่น), สร้างลิงก์ติดตาม
// และ "คำแนะนำลิงก์ใหม่" จากผลตรวจลิงก์อัตโนมัติ (src/lib/carrier-health.ts)
// ลิงก์ = แม่แบบ https://… ที่มี {no} หนึ่งตำแหน่ง (แทนด้วยเลขพัสดุ) · คำสั่งซื้อเก็บ "ชื่อขนส่ง" ตอนส่ง → เปลี่ยนชื่อแล้วชื่อเดิมย้ายไปเป็นชื่อเรียกอื่นให้อัตโนมัติ

export type Carrier = {
  id: string;
  name: string;
  /** ชื่อเรียกอื่น (ไม่สนตัวพิมพ์) ใช้จับคู่ชื่อในคำสั่งซื้อเก่า/ไฟล์ CSV เช่น kerry, เคอรี่ */
  aliases: string[];
  /** แม่แบบลิงก์ติดตาม https://…{no}… */
  url: string;
  /** เลขพัสดุตัวอย่างสำหรับทดสอบลิงก์ ("" = ใช้ค่ากลาง) */
  sample: string;
  /** แสดงในรายการเลือกขนส่งตอนจัดส่ง (ปิดแล้วคำสั่งซื้อเก่ายังเปิดลิงก์ได้) */
  on: boolean;
  /** สีประจำขนส่ง #RRGGBB */
  color: string;
};
export type CarrierSet = { list: Carrier[] };

export const CARRIERS_MAX = 15;
export const DEFAULT_SAMPLE = "TH0123456789";
export const TRACKING_NO_RE = /^[A-Za-z0-9-]{6,40}$/;

export const CARRIER_PRESETS: Carrier[] = [
  { id: "kerry", name: "Kerry Express", aliases: ["kerry", "เคอรี่", "kex", "kex express"], url: "https://th.kex-express.com/th/track/?track={no}", sample: "", on: true, color: "#F26B21" },
  { id: "flash", name: "Flash Express", aliases: ["flash", "แฟลช"], url: "https://www.flashexpress.co.th/fle/tracking?se={no}", sample: "", on: true, color: "#F5C400" },
  { id: "thaipost", name: "ไปรษณีย์ไทย (EMS)", aliases: ["ems", "ไปรษณีย์", "thailand post", "thaipost", "thai post", "ปณ"], url: "https://track.thailandpost.co.th/?trackNumber={no}", sample: "", on: true, color: "#E1251B" },
  { id: "jt", name: "J&T Express", aliases: ["j&t", "jnt", "j & t", "เจแอนด์ที"], url: "https://www.jtexpress.co.th/service/track?bills={no}", sample: "", on: true, color: "#D7141A" },
  { id: "ninjavan", name: "Ninja Van", aliases: ["ninja", "นินจา"], url: "https://www.ninjavan.co/th-th/tracking?id={no}", sample: "", on: false, color: "#C8102E" },
  { id: "spx", name: "Shopee Express (SPX)", aliases: ["spx", "shopee express", "shopee"], url: "https://spx.co.th/track?{no}", sample: "", on: false, color: "#EE4D2D" },
  { id: "nim", name: "Nim Express", aliases: ["nim", "นิ่ม"], url: "https://www.nimexpress.com/web/p/tracking?i={no}", sample: "", on: false, color: "#00843D" },
  { id: "dhl", name: "DHL eCommerce", aliases: ["dhl"], url: "https://www.dhl.com/th-th/home/tracking.html?tracking-id={no}", sample: "", on: false, color: "#D40511" },
];

/** ลิงก์เดิมที่รู้ว่าย้ายไปแล้ว → ลิงก์ใหม่ (ใช้เป็นคำแนะนำเมื่อเว็บเดิมเปิดไม่ได้เลย จึงตามการย้ายเว็บไม่ได้) */
export const KNOWN_MOVES: { from: RegExp; to: string; note: string }[] = [
  { from: /(^|\.)kerryexpress\.com$/i, to: "https://th.kex-express.com/th/track/?track={no}", note: "Kerry Express เปลี่ยนชื่อเป็น KEX Express และย้ายเว็บไป th.kex-express.com" },
];

const HEX = /^#[0-9A-Fa-f]{6}$/;
const ID_RE = /^[a-z0-9-]{1,24}$/;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>"]/g, "").trim().slice(0, max) : "");
const lc = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** แม่แบบลิงก์ใช้ได้ไหม (null = ใช้ได้ · string = เหตุผล) — https เท่านั้น มี {no} หนึ่งตำแหน่ง ไม่มีช่องว่าง/อักษรแปลก */
export function trackTemplateError(url: string): string | null {
  const u = url.trim();
  if (!u) return "ยังไม่ได้ใส่ลิงก์";
  if (u.length > 300) return "ลิงก์ยาวเกิน 300 ตัวอักษร";
  if (!/^https:\/\//i.test(u)) return "ลิงก์ต้องขึ้นต้นด้วย https://";
  if (/[\s<>"'`\\]/.test(u)) return "ลิงก์มีช่องว่างหรืออักษรที่ใช้ไม่ได้";
  const n = u.split("{no}").length - 1;
  if (n !== 1) return n === 0 ? "ต้องมี {no} ในลิงก์ (ตำแหน่งที่ใส่เลขพัสดุ)" : "ใส่ {no} ได้ตำแหน่งเดียว";
  try {
    const p = new URL(u.replace("{no}", "TEST123456"));
    if (p.protocol !== "https:" || !p.hostname.includes(".") || p.username || p.password) return "ลิงก์ไม่ถูกต้อง";
  } catch {
    return "ลิงก์ไม่ถูกต้อง";
  }
  return null;
}

/** โดเมนของแม่แบบลิงก์ (แสดงในหลังบ้าน) */
export function templateHost(url: string) {
  try {
    return new URL(url.replace("{no}", "x")).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function parseOne(v: unknown): Carrier | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const id = clean(o.id, 24).toLowerCase();
  const name = clean(o.name, 40);
  const url = clean(o.url, 300);
  if (!ID_RE.test(id) || !name || trackTemplateError(url)) return null;
  const aliases = Array.isArray(o.aliases)
    ? [...new Set(o.aliases.map((a) => lc(clean(a, 30))).filter(Boolean))].filter((a) => a !== lc(name)).slice(0, 10)
    : [];
  const sample = clean(o.sample, 40);
  return {
    id, name, aliases, url,
    sample: TRACKING_NO_RE.test(sample) ? sample : "",
    on: o.on !== false,
    color: typeof o.color === "string" && HEX.test(o.color) ? o.color.toUpperCase() : "#64748B",
  };
}

/** ค่าในฐานข้อมูล/ฟอร์ม → รายการขนส่ง ({} หรือว่าง = รายการเริ่มต้น) · id/ชื่อซ้ำตัดทิ้ง */
export function parseCarriers(raw: unknown): CarrierSet {
  let v = raw;
  if (typeof v === "string") {
    try { v = JSON.parse(v); } catch { v = null; }
  }
  const list = v && typeof v === "object" && Array.isArray((v as { list?: unknown }).list) ? ((v as { list: unknown[] }).list) : null;
  if (!list || !list.length) return { list: CARRIER_PRESETS.map((c) => ({ ...c, aliases: [...c.aliases] })) };
  const out: Carrier[] = [];
  const ids = new Set<string>(), names = new Set<string>();
  for (const x of list.slice(0, CARRIERS_MAX)) {
    const c = parseOne(x);
    if (!c || ids.has(c.id) || names.has(lc(c.name))) continue;
    ids.add(c.id); names.add(lc(c.name));
    out.push(c);
  }
  return out.length ? { list: out } : { list: CARRIER_PRESETS.map((c) => ({ ...c, aliases: [...c.aliases] })) };
}

/** ตรวจรายการจากฟอร์มหลังบ้านก่อนบันทึก — คืนข้อความผิดพลาดแรก (null = ผ่าน) */
export function carriersError(raw: unknown): string | null {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { list?: unknown }).list) ? (raw as { list: unknown[] }).list : null;
  if (!list) return "ข้อมูลไม่ถูกต้อง";
  if (!list.length) return "ต้องมีขนส่งอย่างน้อย 1 ราย";
  if (list.length > CARRIERS_MAX) return `เพิ่มขนส่งได้สูงสุด ${CARRIERS_MAX} ราย`;
  const names = new Set<string>();
  for (const [i, x] of list.entries()) {
    const o = (x ?? {}) as Record<string, unknown>;
    const name = clean(o.name, 60);
    const label = name || `แถวที่ ${i + 1}`;
    if (!name) return `แถวที่ ${i + 1}: ยังไม่ได้ใส่ชื่อขนส่ง`;
    if (name.length > 40) return `${label}: ชื่อยาวเกิน 40 ตัวอักษร`;
    if (names.has(lc(name))) return `ชื่อขนส่ง "${name}" ซ้ำกัน`;
    names.add(lc(name));
    const e = trackTemplateError(clean(o.url, 400));
    if (e) return `${label}: ${e}`;
    const sample = clean(o.sample, 60);
    if (sample && !TRACKING_NO_RE.test(sample)) return `${label}: เลขพัสดุตัวอย่างต้องเป็น A–Z, 0–9, - (6–40 ตัว)`;
  }
  if (!list.some((x) => (x as { on?: unknown })?.on !== false)) return "ต้องเปิดใช้ขนส่งอย่างน้อย 1 ราย";
  return null;
}

/** หาขนส่งจากชื่อที่เก็บในคำสั่งซื้อ/CSV: ชื่อตรง → ชื่อเรียกอื่นตรง → ชื่อมีคำเรียกอื่นอยู่ (ไม่สนตัวพิมพ์) */
export function findCarrier(list: Carrier[], name: string | null | undefined): Carrier | null {
  const t = lc(name ?? "");
  if (!t) return null;
  return (
    list.find((c) => lc(c.name) === t) ??
    list.find((c) => c.aliases.includes(t)) ??
    list.find((c) => c.aliases.some((a) => a.length >= 2 && t.includes(a))) ??
    list.find((c) => t.includes(lc(c.name)) || lc(c.name).includes(t)) ??
    null
  );
}

/** ลิงก์ติดตามจากแม่แบบ + เลขพัสดุ */
export const fillTrackUrl = (template: string, no: string) => template.replace("{no}", encodeURIComponent(no.trim()));

/** ลิงก์ติดตามพัสดุของคำสั่งซื้อ (null = ไม่รู้จักขนส่ง หรือเลขพัสดุผิดรูปแบบ) — ขนส่งที่ปิดใช้แล้วยังให้ลิงก์ (คำสั่งซื้อเก่า) */
export function carrierTrackUrl(list: Carrier[], carrier: string | null | undefined, trackingNo: string | null | undefined) {
  const no = (trackingNo ?? "").trim();
  if (!TRACKING_NO_RE.test(no)) return null;
  const c = findCarrier(list, carrier);
  return c && !trackTemplateError(c.url) ? fillTrackUrl(c.url, no) : null;
}

/** ชื่อขนส่งที่เปิดใช้ (รายการเลือกตอนจัดส่ง) */
export const activeCarrierNames = (list: Carrier[]) => list.filter((c) => c.on).map((c) => c.name);

/** ชื่อในไฟล์ CSV → ชื่อขนส่งที่เปิดใช้ (null = ไม่รู้จัก/ปิดใช้) */
export function normalizeCarrierName(list: Carrier[], s: string) {
  const c = findCarrier(list.filter((x) => x.on), s);
  return c?.name ?? null;
}

/** เปลี่ยนชื่อขนส่ง → เก็บชื่อเดิมเป็นชื่อเรียกอื่น (คำสั่งซื้อเก่าที่เก็บชื่อเดิมยังหาเจอ) */
export function keepOldNames(before: Carrier[], after: Carrier[]): Carrier[] {
  return after.map((c) => {
    const old = before.find((b) => b.id === c.id);
    if (!old || lc(old.name) === lc(c.name)) return c;
    const aliases = [...new Set([...c.aliases, lc(old.name)])].filter((a) => a !== lc(c.name)).slice(0, 10);
    return { ...c, aliases };
  });
}

// ---------- คำแนะนำลิงก์ใหม่ (ใช้กับผลตรวจลิงก์อัตโนมัติ) ----------

/** เว็บเดิมพาไปที่อยู่ใหม่ (redirect) ที่ยังมีเลขพัสดุอยู่ → แม่แบบใหม่ · ใช้ได้เฉพาะ https */
export function templateFromFinal(finalUrl: string, sample: string): string | null {
  if (!finalUrl || !sample) return null;
  const enc = encodeURIComponent(sample);
  const at = finalUrl.indexOf(enc) >= 0 ? enc : finalUrl.indexOf(sample) >= 0 ? sample : null;
  if (!at) return null;
  const t = finalUrl.replace(at, "{no}");
  return trackTemplateError(t) ? null : t;
}

/** คำแนะนำเมื่อเว็บเดิมใช้ไม่ได้/ย้าย: 1) ตาม redirect 2) รายการย้ายเว็บที่รู้แล้ว 3) ลิงก์เริ่มต้นของขนส่งรายนี้ (ถ้าต่างจากเดิม) */
export function suggestTemplate(c: Carrier, opts: { finalUrl?: string; sample: string }): { url: string; why: string } | null {
  const fromRedirect = opts.finalUrl ? templateFromFinal(opts.finalUrl, opts.sample) : null;
  if (fromRedirect && fromRedirect !== c.url) return { url: fromRedirect, why: `เว็บขนส่งย้ายลิงก์ไปที่ ${templateHost(fromRedirect)}` };
  const host = templateHost(c.url);
  const move = KNOWN_MOVES.find((m) => m.from.test(host));
  if (move && move.to !== c.url) return { url: move.to, why: move.note };
  const preset = CARRIER_PRESETS.find((p) => p.id === c.id);
  if (preset && preset.url !== c.url) return { url: preset.url, why: "ลิงก์มาตรฐานล่าสุดของขนส่งรายนี้" };
  return null;
}

/** เลขที่ใช้ทดสอบลิงก์ของขนส่งรายนี้ */
export const sampleOf = (c: Carrier) => c.sample || DEFAULT_SAMPLE;

// ---------- ผลตรวจลิงก์ (ShopSetting.carrierHealth) ----------

export type HealthStatus = "ok" | "moved" | "broken" | "unknown";
export type CarrierHealthRow = {
  status: HealthStatus;
  /** HTTP status หรือ 0 = เชื่อมต่อไม่ได้ */
  code: number;
  /** ตรวจล่าสุด ISO */
  at: string;
  /** เริ่มมีปัญหาเมื่อ (ISO) — ใช้กับกระดิ่งแจ้งเตือน */
  since?: string;
  /** ตรวจแล้วเสียติดกันกี่ครั้ง (แจ้งเตือนเมื่อ ≥ 2 กันแจ้งผิดจากเว็บล่มชั่วคราว) */
  fails: number;
  note: string;
  /** ลิงก์ที่ตรวจ (แม่แบบ) — ถ้าแก้ลิงก์แล้วผลเก่าไม่ใช้ */
  url: string;
  suggest?: string;
  suggestWhy?: string;
};
export type CarrierHealth = { checkedAt?: string; rows: Record<string, CarrierHealthRow> };

export const HEALTH_LABEL: Record<HealthStatus, string> = { ok: "ใช้ได้", moved: "ย้ายเว็บแล้ว", broken: "ลิงก์เสีย", unknown: "ตรวจอัตโนมัติไม่ได้" };
export const ALERT_AFTER = 2;

const STATUSES: HealthStatus[] = ["ok", "moved", "broken", "unknown"];
export function parseHealth(raw: unknown): CarrierHealth {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rows: Record<string, CarrierHealthRow> = {};
  const src = o.rows && typeof o.rows === "object" ? (o.rows as Record<string, unknown>) : {};
  for (const [id, v] of Object.entries(src)) {
    if (!ID_RE.test(id) || !v || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    const status = STATUSES.includes(r.status as HealthStatus) ? (r.status as HealthStatus) : "unknown";
    const suggest = typeof r.suggest === "string" && !trackTemplateError(r.suggest) ? r.suggest : undefined;
    rows[id] = {
      status, code: Number(r.code) || 0, at: typeof r.at === "string" ? r.at : "", fails: Math.max(0, Math.min(99, Number(r.fails) || 0)),
      note: clean(r.note, 200), url: typeof r.url === "string" ? r.url : "",
      ...(typeof r.since === "string" ? { since: r.since } : {}),
      ...(suggest ? { suggest, suggestWhy: clean(r.suggestWhy, 200) } : {}),
    };
  }
  return { ...(typeof o.checkedAt === "string" ? { checkedAt: o.checkedAt } : {}), rows };
}

/** ผลตรวจที่ยังตรงกับลิงก์ปัจจุบัน (แก้ลิงก์แล้ว = ยังไม่ได้ตรวจ) */
export const healthOf = (h: CarrierHealth, c: Carrier): CarrierHealthRow | null => {
  const r = h.rows[c.id];
  return r && r.url === c.url ? r : null;
};

/** ต้องแจ้งเจ้าของร้าน: ย้ายเว็บ หรือ เสียติดกัน ≥ ALERT_AFTER ครั้ง (เฉพาะขนส่งที่เปิดใช้) */
export const needsAttention = (r: CarrierHealthRow | null, c: Carrier) =>
  !!r && c.on && (r.status === "moved" || (r.status === "broken" && r.fails >= ALERT_AFTER));
