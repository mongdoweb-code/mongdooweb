// ไฮไลท์เทศกาล (หลังบ้าน → หน้าร้าน → ไฮไลท์เทศกาล) — ไฟล์นี้ไม่แตะ DB ใช้ได้ทั้ง server/client
// ShopSetting.festivals = { list: Festival[] } · {} = ทุกเทศกาลปิด (หน้าตาเดิม)
// หน้าร้าน: getStorefrontExtras().fest → <script id="mdw-fest"> → public/js/festival.js เลือกเทศกาลที่ถึงเวลาด้วยนาฬิกาของเครื่องลูกค้า
//   (ไม่ขึ้นกับ cache ของหน้า — เริ่ม/จบตรงเวลา)

export const FEST_KEYS = ["newyear", "cny", "valentine", "songkran", "mother", "halloween", "loy", "s1111", "s1212", "father", "xmas", "anniv"] as const;
export type FestKey = (typeof FEST_KEYS)[number];

export const FEST_FX = ["snow", "fireworks", "hearts", "water", "petals", "leaves", "confetti", "lantern", "none"] as const;
export type FestFx = (typeof FEST_FX)[number];
export const FX_LABEL: Record<FestFx, string> = {
  snow: "หิมะตก", fireworks: "พลุ", hearts: "หัวใจลอย", water: "หยดน้ำ", petals: "กลีบดอกไม้", leaves: "ใบไม้/ค้างคาว", confetti: "กระดาษสี", lantern: "โคมลอย", none: "ไม่มี",
};
export const FX_LEVELS = ["low", "normal", "high"] as const;
export type FxLevel = (typeof FX_LEVELS)[number];
/** จำนวนอนุภาคในแบนเนอร์ (มือถือใช้ครึ่งเดียว) */
export const FX_COUNT: Record<FxLevel, number> = { low: 18, normal: 34, high: 56 };

/** ภาพการ์ตูนที่มีให้ — ไฟล์ /img/fest/<key>.svg */
export const FEST_ART = [
  "tree", "snowman", "santa", "gift", "firework", "champagne", "clock", "lantern", "angpao", "heart", "rose",
  "watergun", "bowl", "jasmine", "pumpkin", "bat", "krathong", "moon", "bag", "bolt", "cake", "balloon", "crown", "star",
] as const;
export type FestArt = (typeof FEST_ART)[number];
export const ART_LABEL: Record<FestArt, string> = {
  tree: "ต้นคริสต์มาส", snowman: "ตุ๊กตาหิมะ", santa: "ซานต้า", gift: "กล่องของขวัญ", firework: "พลุ", champagne: "แก้วฉลอง", clock: "นาฬิกาเที่ยงคืน",
  lantern: "โคมจีน", angpao: "อั่งเปา", heart: "หัวใจ", rose: "กุหลาบ", watergun: "ปืนฉีดน้ำ", bowl: "ขันน้ำ", jasmine: "ดอกมะลิ",
  pumpkin: "ฟักทอง", bat: "ค้างคาว", krathong: "กระทง", moon: "พระจันทร์เต็มดวง", bag: "ถุงช้อปปิ้ง", bolt: "สายฟ้า", cake: "เค้ก", balloon: "ลูกโป่ง", crown: "มงกุฎ", star: "ดาว",
};
export const FEST_HATS = ["none", "santa", "party"] as const;
export type FestHat = (typeof FEST_HATS)[number];

export const PART_KEYS = ["pill", "strip", "hero", "badge", "popup", "float", "fx", "deco"] as const;
export type PartKey = (typeof PART_KEYS)[number];
export const PART_LABEL: Record<PartKey, string> = {
  pill: "ป้ายเทศกาลบนเมนู", strip: "แถบนับถอยหลังบนสุด", hero: "แบนเนอร์หน้าแรก", badge: "ป้ายบนการ์ดสินค้า",
  popup: "ป๊อปอัปต้อนรับ (วันละครั้ง)", float: "ปุ่มลอยมุมจอ", fx: "เอฟเฟกต์ในแบนเนอร์", deco: "ไฟประดับใต้หัวเว็บ + หมวกบนโลโก้",
};
export const PART_HINT: Record<PartKey, string> = {
  pill: "ชี้/แตะแล้วเปิดการ์ด: นับถอยหลัง โค้ด และปุ่ม",
  strip: "แถบบางบนสุดของทุกหน้า ลูกค้ากดปิดได้",
  hero: "กล่องใหญ่ก่อนสไลด์ (เฉพาะหน้าแรก)",
  badge: "ป้ายเล็กมุมล่างของรูปสินค้า",
  popup: "เด้งกลางจอ 1 ครั้งต่อวันต่อเครื่อง",
  float: "ปุ่มกลมมุมซ้ายล่าง กดแล้วเปิดการ์ดโปร",
  fx: "หิมะ พลุ หัวใจ ฯลฯ ในแบนเนอร์และป๊อปอัป",
  deco: "สายไฟกะพริบใต้หัวเว็บ และหมวกบนโลโก้ (ถ้าเลือก)",
};

export type FestParts = Record<PartKey, boolean>;
export type Festival = {
  key: FestKey;
  on: boolean;
  /** เวลาไทย "YYYY-MM-DDTHH:mm" ("" = ยังไม่ตั้ง → ไม่แสดง) */
  start: string;
  end: string;
  /** วนทุกปี: หมดเวลาแล้วเลื่อนไปปีหน้าเอง (วันเดิม) */
  yearly: boolean;
  name: string;
  pill: string;
  eyebrow: string;
  title: string;
  sub: string;
  big: string;
  code: string;
  href: string;
  cta: string;
  c1: string;
  c2: string;
  ac: string;
  tx: string;
  fx: FestFx;
  fxLevel: FxLevel;
  art: [FestArt, FestArt];
  /** รูปที่อัปโหลดเอง festival/YYYY/MM/*.webp — แทนการ์ตูนตัวซ้าย */
  img: string;
  hat: FestHat;
  parts: FestParts;
  /** ป้ายบนการ์ด: ทุกสินค้า | เฉพาะสินค้าลดราคา */
  badgeOn: "all" | "sale";
  badge: string;
  /** แสดงป้าย/แถบ/ปุ่มลอย/ป๊อปอัปทุกหน้า หรือหน้าแรกเท่านั้น */
  scope: "all" | "home";
};
export type FestivalConfig = { list: Festival[] };

const MAX = { name: 30, pill: 28, eyebrow: 40, title: 60, sub: 160, big: 14, code: 30, href: 300, cta: 24, badge: 18 } as const;
export const FEST_MAX = MAX;

type Preset = Omit<Festival, "on" | "start" | "end" | "img" | "parts" | "badgeOn" | "scope" | "fxLevel" | "href" | "cta"> & {
  /** วันเริ่ม/จบประจำปี [MM-DD, MM-DD] — จบปีถัดไปถ้า end < start · null = เทศกาลวันเปลี่ยนทุกปี (ต้องตั้งเอง) */
  md: [string, string] | null;
  note?: string;
};

export const FEST_PRESETS: Record<FestKey, Preset> = {
  newyear: { key: "newyear", name: "ปีใหม่", md: ["12-26", "01-03"], yearly: true, pill: "ปีใหม่ ลด 15%", eyebrow: "HAPPY NEW YEAR", title: "สวัสดีปีใหม่ {year}", sub: "ส่งท้ายปีเก่า ต้อนรับปีใหม่ ลดทั้งร้าน แต่งบ้านให้สว่างรับปีใหม่", big: "ลด 15%", code: "", c1: "#0E1A3A", c2: "#2747A8", ac: "#FFC94A", tx: "#FFFFFF", fx: "fireworks", art: ["firework", "champagne"], hat: "party", badge: "ปีใหม่" },
  cny: { key: "cny", name: "ตรุษจีน", md: null, note: "วันตรุษจีนเปลี่ยนทุกปี — ตั้งวันเองตามปฏิทิน", yearly: false, pill: "อั่งเปาตรุษจีน", eyebrow: "ซินเจียยู่อี่ ซินนี้ฮวดไช้", title: "ตรุษจีนนี้ รับอั่งเปาส่วนลด", sub: "ไฟแดงมงคล ไฟประดับ ไฟหน้าบ้าน รับโชคตลอดปี", big: "ลด 8%", code: "", c1: "#8E0B0B", c2: "#D0142C", ac: "#F7C948", tx: "#FFF2C7", fx: "lantern", art: ["lantern", "angpao"], hat: "none", badge: "อั่งเปา" },
  valentine: { key: "valentine", name: "วาเลนไทน์", md: ["02-07", "02-15"], yearly: true, pill: "Valentine ลด 14%", eyebrow: "HAPPY VALENTINE'S DAY", title: "แต่งบ้านให้คนที่รัก", sub: "ไฟวอร์มไวท์ ไฟเส้น ไฟตกแต่ง บรรยากาศโรแมนติก", big: "ลด 14%", code: "", c1: "#D6336C", c2: "#FF7BA6", ac: "#FFFFFF", tx: "#FFFFFF", fx: "hearts", art: ["heart", "rose"], hat: "none", badge: "Valentine" },
  songkran: { key: "songkran", name: "สงกรานต์", md: ["04-08", "04-17"], yearly: true, pill: "สงกรานต์ ลดฉ่ำ", eyebrow: "สุขสันต์วันสงกรานต์", title: "สงกรานต์นี้ ลดฉ่ำทั้งร้าน", sub: "ไฟใต้น้ำ ไฟสระว่ายน้ำ ไฟน้ำพุ รับหน้าร้อน", big: "ลด 20%", code: "", c1: "#0369A1", c2: "#38BDF8", ac: "#FDE047", tx: "#FFFFFF", fx: "water", art: ["watergun", "bowl"], hat: "none", badge: "สงกรานต์" },
  mother: { key: "mother", name: "วันแม่", md: ["08-05", "08-13"], yearly: true, pill: "วันแม่ ลด 12%", eyebrow: "12 สิงหาคม วันแม่แห่งชาติ", title: "แสงสว่างแทนใจให้แม่", sub: "ไฟสวน ไฟทางเดิน ปลอดภัยสำหรับบ้านแม่", big: "ลด 12%", code: "", c1: "#1D4ED8", c2: "#60A5FA", ac: "#FFFFFF", tx: "#FFFFFF", fx: "petals", art: ["jasmine", "heart"], hat: "none", badge: "วันแม่" },
  halloween: { key: "halloween", name: "ฮาโลวีน", md: ["10-24", "11-01"], yearly: true, pill: "Halloween Sale", eyebrow: "HAPPY HALLOWEEN", title: "ไฟส้มสุดหลอน ลด 13%", sub: "ไฟ RGB ไฟตกแต่ง เปลี่ยนสีได้ แต่งบ้านรับฮาโลวีน", big: "ลด 13%", code: "", c1: "#1A0F2E", c2: "#4C1D95", ac: "#FB923C", tx: "#FED7AA", fx: "leaves", art: ["pumpkin", "bat"], hat: "none", badge: "Halloween" },
  loy: { key: "loy", name: "ลอยกระทง", md: null, note: "วันลอยกระทงเปลี่ยนทุกปี (เพ็ญเดือน 12) — ตั้งวันเองตามปฏิทิน", yearly: false, pill: "ลอยกระทง ลด 12%", eyebrow: "วันเพ็ญเดือนสิบสอง", title: "คืนลอยกระทง แสงไฟสวยทั่วบ้าน", sub: "ไฟประดับ ไฟสวน ไฟใต้น้ำ รับคืนวันเพ็ญ", big: "ลด 12%", code: "", c1: "#0B1740", c2: "#24387D", ac: "#FFC94A", tx: "#FFE9B0", fx: "lantern", art: ["krathong", "moon"], hat: "none", badge: "ลอยกระทง" },
  s1111: { key: "s1111", name: "11.11", md: ["11-09", "11-12"], yearly: true, pill: "11.11 ลดแรง", eyebrow: "11.11 MEGA SALE", title: "11.11 ลดแรงทั้งร้าน", sub: "โปรแรงเฉพาะช่วงนี้เท่านั้น", big: "ลด 11%", code: "", c1: "#6D28D9", c2: "#F26B38", ac: "#FDE047", tx: "#FFFFFF", fx: "confetti", art: ["bag", "bolt"], hat: "none", badge: "11.11" },
  s1212: { key: "s1212", name: "12.12", md: ["12-10", "12-13"], yearly: true, pill: "12.12 ลดแรง", eyebrow: "12.12 BIG SALE", title: "12.12 ลดส่งท้ายปี", sub: "โปรแรงก่อนสิ้นปี เฉพาะช่วงนี้เท่านั้น", big: "ลด 12%", code: "", c1: "#B91C1C", c2: "#F26B38", ac: "#FDE047", tx: "#FFFFFF", fx: "confetti", art: ["bag", "gift"], hat: "none", badge: "12.12" },
  father: { key: "father", name: "วันพ่อ", md: ["12-01", "12-06"], yearly: true, pill: "วันพ่อ ลด 5%", eyebrow: "5 ธันวาคม วันพ่อแห่งชาติ", title: "รักพ่อ ดูแลบ้านให้สว่างปลอดภัย", sub: "สปอตไลท์ ไฟส่องทาง ไฟรั้วบ้าน", big: "ลด 5%", code: "", c1: "#A16207", c2: "#EAB308", ac: "#FFFFFF", tx: "#FFFFFF", fx: "confetti", art: ["crown", "star"], hat: "none", badge: "วันพ่อ" },
  xmas: { key: "xmas", name: "คริสต์มาส", md: ["12-14", "12-26"], yearly: true, pill: "Xmas Sale ลด 15%", eyebrow: "MERRY CHRISTMAS", title: "Merry Christmas Sale", sub: "ไฟประดับ ไฟเส้น ไฟสวน ลดรับคริสต์มาส", big: "ลด 15%", code: "", c1: "#B5102A", c2: "#E8333F", ac: "#FFD447", tx: "#FFFFFF", fx: "snow", art: ["tree", "snowman"], hat: "santa", badge: "Xmas" },
  anniv: { key: "anniv", name: "ครบรอบร้าน / โปรพิเศษ", md: null, note: "ใช้กับโปรอะไรก็ได้ — ตั้งวันและข้อความเอง", yearly: false, pill: "ฉลองครบรอบ", eyebrow: "THANK YOU", title: "ขอบคุณลูกค้าทุกท่าน", sub: "ฉลองครบรอบร้าน ลดพิเศษ + ของแถม", big: "ลด 10%", code: "", c1: "#E2541F", c2: "#FF9A5C", ac: "#FFFFFF", tx: "#FFFFFF", fx: "confetti", art: ["cake", "balloon"], hat: "party", badge: "ฉลอง" },
};

export const DEFAULT_PARTS: FestParts = { pill: true, strip: true, hero: true, badge: true, popup: false, float: false, fx: true, deco: true };

// ---------- เวลา (เวลาไทย UTC+7 ไม่มีเวลาออมแสง) ----------
const TZ = 7 * 3600_000;
const DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
/** "YYYY-MM-DDTHH:mm" (เวลาไทย) → ms · ผิดรูปแบบ = NaN */
export function bkkMs(s: string): number {
  const m = DT_RE.exec(s);
  if (!m) return NaN;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return NaN;
  const t = Date.UTC(y, mo - 1, d, h, mi) - TZ;
  const back = new Date(t + TZ);
  return back.getUTCDate() === d && back.getUTCMonth() === mo - 1 ? t : NaN; // กัน 31 ก.พ.
}
/** ms → "YYYY-MM-DDTHH:mm" เวลาไทย */
export function bkkStr(ms: number): string {
  const d = new Date(ms + TZ);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
const addYears = (s: string, n: number) => `${Number(s.slice(0, 4)) + n}${s.slice(4)}`;

/** ช่วงวันประจำปีที่ยังไม่จบ (ปีนี้ หรือปีหน้า) จาก [MM-DD, MM-DD] — เริ่ม 00:00 จบ 23:59 */
export function nextRange(md: [string, string], now: number): { start: string; end: string } {
  const y = Number(bkkStr(now).slice(0, 4));
  for (const yy of [y - 1, y, y + 1]) {
    const start = `${yy}-${md[0]}T00:00`;
    const end = `${md[1] < md[0] ? yy + 1 : yy}-${md[1]}T23:59`;
    if (bkkMs(end) >= now) return { start, end };
  }
  return { start: `${y + 1}-${md[0]}T00:00`, end: `${md[1] < md[0] ? y + 2 : y + 1}-${md[1]}T23:59` };
}

/** วนทุกปี: ถ้าจบไปแล้วเลื่อนทั้งคู่ไปปีถัดไปจนยังไม่จบ (สูงสุด 5 ปี) */
export function rollYearly(f: Pick<Festival, "start" | "end" | "yearly">, now: number): { start: string; end: string } {
  let { start, end } = f;
  if (!f.yearly || !start || !end) return { start, end };
  for (let i = 0; i < 5 && bkkMs(end) < now; i++) {
    start = addYears(start, 1);
    end = addYears(end, 1);
  }
  return { start, end };
}

// ---------- ตรวจค่า ----------
const HEX = /^#[0-9A-Fa-f]{6}$/;
const IMG_RE = /^festival\/\d{4}\/\d{2}\/[a-z0-9]+\.webp$/;
export const FEST_IMG_RE = IMG_RE;
const CODE_RE = /^[A-Z0-9-]{0,30}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : null);
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : d);

/** ลิงก์ที่อนุญาต: /path ภายในเว็บ หรือ https:// */
export function safeFestHref(v: string): string | null {
  const s = v.trim();
  if (!s) return "";
  if (/^\/(?!\/)[^\s"'<>\\]*$/.test(s)) return s;
  if (/^https:\/\/[^\s"'<>\\]+$/i.test(s)) return s;
  return null;
}

/** ค่าเริ่มต้นของเทศกาล (ปิดอยู่) — วันที่ = ครั้งถัดไปที่ยังไม่จบ */
export function defaultFestival(key: FestKey, now: number): Festival {
  const p = FEST_PRESETS[key];
  const r = p.md ? nextRange(p.md, now) : { start: "", end: "" };
  return {
    key, on: false, start: r.start, end: r.end, yearly: p.yearly, name: p.name, pill: p.pill, eyebrow: p.eyebrow, title: p.title, sub: p.sub, big: p.big,
    code: "", href: "/products", cta: "ช้อปเลย", c1: p.c1, c2: p.c2, ac: p.ac, tx: p.tx, fx: p.fx, fxLevel: "normal", art: [...p.art] as [FestArt, FestArt],
    img: "", hat: p.hat, parts: { ...DEFAULT_PARTS }, badgeOn: "sale", badge: p.badge, scope: "all",
  };
}

function parseOne(raw: Record<string, unknown>, key: FestKey, now: number): Festival {
  const d = defaultFestival(key, now);
  const t = (k: keyof typeof MAX, allowEmpty = false) => {
    const v = str(raw[k], MAX[k]);
    return v === null ? (d[k] as string) : v || allowEmpty ? v : (d[k] as string);
  };
  const dt = (v: unknown, fb: string) => (typeof v === "string" && (v === "" || !Number.isNaN(bkkMs(v))) ? v : fb);
  const hex = (v: unknown, fb: string) => (typeof v === "string" && HEX.test(v) ? v.toUpperCase() : fb);
  const partsRaw = raw.parts && typeof raw.parts === "object" ? (raw.parts as Record<string, unknown>) : {};
  const parts = Object.fromEntries(PART_KEYS.map((k) => [k, typeof partsRaw[k] === "boolean" ? partsRaw[k] : d.parts[k]])) as FestParts;
  const art = Array.isArray(raw.art) ? raw.art : [];
  const code = typeof raw.code === "string" ? raw.code.trim().toUpperCase() : "";
  const href = typeof raw.href === "string" ? safeFestHref(raw.href) : null;
  const f: Festival = {
    key,
    on: raw.on === true,
    start: dt(raw.start, d.start),
    end: dt(raw.end, d.end),
    yearly: typeof raw.yearly === "boolean" ? raw.yearly : d.yearly,
    name: t("name"),
    pill: t("pill"),
    eyebrow: t("eyebrow", true),
    title: t("title"),
    sub: t("sub", true),
    big: t("big", true),
    code: CODE_RE.test(code) ? code : "",
    href: href === null ? d.href : href,
    cta: t("cta"),
    c1: hex(raw.c1, d.c1), c2: hex(raw.c2, d.c2), ac: hex(raw.ac, d.ac), tx: hex(raw.tx, d.tx),
    fx: pick(raw.fx, FEST_FX, d.fx),
    fxLevel: pick(raw.fxLevel, FX_LEVELS, d.fxLevel),
    art: [pick(art[0], FEST_ART, d.art[0]), pick(art[1], FEST_ART, d.art[1])],
    img: typeof raw.img === "string" && IMG_RE.test(raw.img) ? raw.img : "",
    hat: pick(raw.hat, FEST_HATS, d.hat),
    parts,
    badgeOn: raw.badgeOn === "all" ? "all" : "sale",
    badge: t("badge", true),
    scope: raw.scope === "home" ? "home" : "all",
  };
  return f;
}

/** อ่านค่าจาก DB — ได้ครบ 12 เทศกาลตามลำดับ FEST_KEYS เสมอ */
export function parseFestivals(raw: unknown, now = Date.now()): FestivalConfig {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(obj.list) ? obj.list : [];
  const byKey = new Map<string, Record<string, unknown>>();
  for (const x of list) if (x && typeof x === "object" && typeof (x as { key?: unknown }).key === "string") byKey.set((x as { key: string }).key, x as Record<string, unknown>);
  return { list: FEST_KEYS.map((k) => parseOne(byKey.get(k) ?? {}, k, now)) };
}

/** ข้อผิดพลาดก่อนบันทึก (เฉพาะเทศกาลที่เปิด) — field = id ช่องในตัวแก้ไข */
export function festivalError(raw: unknown): { key: FestKey; field: string; msg: string } | null {
  const obj = raw && typeof raw === "object" ? (raw as { list?: unknown }) : {};
  const list = Array.isArray(obj.list) ? obj.list : [];
  for (const x of list) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    if (!FEST_KEYS.includes(r.key as FestKey)) continue;
    const key = r.key as FestKey;
    const name = FEST_PRESETS[key].name;
    if (typeof r.href === "string" && safeFestHref(r.href) === null) return { key, field: "fe-href", msg: `${name}: ลิงก์ต้องขึ้นต้นด้วย / หรือ https://` };
    if (typeof r.code === "string" && r.code && !CODE_RE.test(r.code.trim().toUpperCase())) return { key, field: "fe-code", msg: `${name}: โค้ดส่วนลดใช้ได้เฉพาะ A–Z 0–9 และ -` };
    for (const c of ["c1", "c2", "ac", "tx"]) if (r[c] !== undefined && !(typeof r[c] === "string" && HEX.test(r[c] as string))) return { key, field: `fe-${c}`, msg: `${name}: สีไม่ถูกต้อง` };
    if (r.on !== true) continue;
    const s = typeof r.start === "string" ? bkkMs(r.start) : NaN;
    const e = typeof r.end === "string" ? bkkMs(r.end) : NaN;
    if (Number.isNaN(s)) return { key, field: "fe-start", msg: `${name}: ใส่วันเริ่มแสดง` };
    if (Number.isNaN(e)) return { key, field: "fe-end", msg: `${name}: ใส่วันสิ้นสุด` };
    if (e <= s) return { key, field: "fe-end", msg: `${name}: วันสิ้นสุดต้องหลังวันเริ่ม` };
    if (e - s > 120 * 86400_000) return { key, field: "fe-end", msg: `${name}: แสดงได้ไม่เกิน 120 วันต่อครั้ง` };
    if (!str(r.title, MAX.title)) return { key, field: "fe-title", msg: `${name}: ใส่หัวข้อใหญ่` };
  }
  return null;
}

export type FestState = "live" | "next" | "off" | "nodate" | "ended";
/** สถานะสำหรับปฏิทินหลังบ้าน */
export function festState(f: Festival, now: number): FestState {
  if (!f.start || !f.end) return f.on ? "nodate" : "off";
  if (!f.on) return "off";
  const r = rollYearly(f, now);
  const s = bkkMs(r.start), e = bkkMs(r.end);
  if (now >= s && now < e) return "live";
  if (now < s) return "next";
  return "ended";
}
export const STATE_LABEL: Record<FestState, string> = { live: "กำลังแสดง", next: "ตั้งเวลาแล้ว", off: "ปิด", nodate: "ยังไม่ตั้งวัน", ended: "จบแล้ว" };

/** ลำดับในปฏิทิน: ตามวันเริ่มครั้งถัดไป (ไม่มีวัน = ท้ายสุด) */
export function calendarOrder(list: Festival[], now: number): Festival[] {
  const at = (f: Festival) => {
    const r = rollYearly({ ...f, yearly: f.yearly }, now);
    const s = bkkMs(r.start);
    return Number.isNaN(s) ? Infinity : s;
  };
  return [...list].sort((a, b) => at(a) - at(b));
}

export type FestClient = Omit<Festival, "on" | "start" | "end" | "yearly" | "img"> & { s: number; e: number; img: string | null };

/** ข้อมูลที่ส่งให้หน้าร้าน: เทศกาลที่เปิด ยังไม่จบ และเริ่มภายใน 7 วัน (หน้าร้าน cache หลายชั่วโมง) */
export function festivalPayload(cfg: FestivalConfig, now: number, imgUrl: (key: string) => string): FestClient[] {
  const out: FestClient[] = [];
  for (const f of cfg.list) {
    if (!f.on) continue;
    const r = rollYearly(f, now);
    const s = bkkMs(r.start), e = bkkMs(r.end);
    if (Number.isNaN(s) || Number.isNaN(e) || e <= now || s > now + 7 * 86400_000) continue;
    const { on: _on, start: _s, end: _e, yearly: _y, img, ...rest } = f;
    void _on; void _s; void _e; void _y;
    out.push({ ...rest, title: fillYear(rest.title, e), s, e, img: img ? imgUrl(img) : null });
  }
  return out.sort((a, b) => b.s - a.s);
}

/** {year} ในหัวข้อ = ปี ค.ศ. ของวันสิ้นสุด (ปีใหม่ = ปีที่กำลังจะมา) */
export function fillYear(text: string, endMs: number): string {
  return text.replace(/\{year\}/g, bkkStr(endMs).slice(0, 4));
}

/** เทศกาลที่ควรแสดงตอนนี้ (หลายอันซ้อนกัน = อันที่เริ่มทีหลัง) — ตรงกับ pickFest ใน public/js/festival.js */
export function activeFestival<T extends { s: number; e: number }>(list: T[], now: number): T | null {
  let best: T | null = null;
  for (const f of list) if (f.s <= now && now < f.e && (!best || f.s > best.s)) best = f;
  return best;
}

/** เก็บเฉพาะเทศกาลที่ไม่ใช่ค่าเริ่มต้น (ประหยัดพื้นที่) · ทุกอันเป็นค่าเริ่มต้น = {} */
export function compactFestivals(cfg: FestivalConfig, now: number): { list: Festival[] } | Record<string, never> {
  const list = cfg.list.filter((f) => JSON.stringify(f) !== JSON.stringify(defaultFestival(f.key, now)));
  return list.length ? { list } : {};
}
