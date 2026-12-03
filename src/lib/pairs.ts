// "ซื้อคู่กัน" — ส่วนคำนวณล้วน (ไม่แตะฐานข้อมูล ใช้ได้ทั้งหน้าร้าน หลังบ้าน และเทสต์)
// แหล่งคู่แนะนำ (ตั้งเปิด/ปิดได้ทั้งร้าน ShopSetting.pairs.src):
//   psu    = หม้อแปลงแรงดันตรงรุ่น (12V/24V AC/DC) — ไม่แน่ใจแรงดัน = ไม่แนะนำ (แนะนำผิดอันตรายกว่าไม่แนะนำ)
//   remote = รีโมท/คอนโทรลเลอร์ (ไฟ RGB ที่ไม่มีรีโมท · ไฟเส้น)
//   shrink = ท่อหด/อุปกรณ์กันน้ำ (ไฟใต้น้ำ สระ น้ำพุ สวน)
//   cobuy  = ลูกค้าซื้อคู่กันจริงจากคำสั่งซื้อที่ชำระแล้ว (≥ minCobuy ครั้ง) — ระบบเรียนรู้เอง อัปเดตทุกวัน
//   fill   = สินค้าหมวดเดียวกันเติมให้ครบจำนวน
// ต่อสินค้า (Product.pairs): auto = ระบบเลือกทั้งหมด · mix = ที่ปักหมุดขึ้นก่อน ที่เหลือระบบเติม · manual = เฉพาะที่เลือก · off = ไม่แสดง
// ซ่อน (hide) = คู่อัตโนมัติที่ไม่ต้องการกับสินค้านี้ · ตัดสินค้าหมด/ปิดขาย/ไม่มีราคาออกเสมอ (catalog มีแต่สินค้าเปิดขาย)
import type { CatalogItem } from "@/lib/storefront";

/** หมวดโคมไฟที่ต่อผ่านหม้อแปลง (DC12V / AC24V) */
export const LIGHT_CATS = new Set([
  "underwater-light", "pool-light", "fountain-light", "uplight-led", "garden-light", "strip-light", "spotlight-led", "bollard-led", "led-wall-washer",
]);
/** หมวดที่ต่อสายใต้น้ำ/กลางแจ้ง → แนะนำท่อหดกันน้ำ */
export const WET_CATS = new Set(["underwater-light", "pool-light", "fountain-light", "uplight-led", "garden-light"]);

export type Power = { v: "12" | "24"; ac: boolean | null };
/** แรงดันไฟจากข้อความ เช่น "DC12V", "AC 24V", "12V" (ไม่ระบุ AC/DC → ac = null) · พบหลายค่าที่ต่างกัน = ไม่แน่ใจ (null) */
export function powerOf(text: string): Power | null {
  const found = new Map<string, Power>();
  for (const m of text.matchAll(/(ac|dc)?\s*(12|24)\s*v(ac|dc)?(?![a-z])/gi)) {
    const t = (m[1] ?? m[3] ?? "").toLowerCase();
    const pw: Power = { v: m[2] as Power["v"], ac: t ? t === "ac" : null };
    const prev = found.get(pw.v);
    found.set(pw.v, prev && prev.ac !== null ? prev : pw);
  }
  return found.size === 1 ? [...found.values()][0] : null;
}
export const samePower = (a: Power, b: Power | null) => !!b && a.v === b.v && (a.ac === null || b.ac === null || a.ac === b.ac);
export const powerLabel = (p: Power) => `${p.ac === null ? "" : p.ac ? "AC" : "DC"}${p.v}V`;
/** แปลงป้ายแรงดัน ("AC24V", "12V") กลับเป็น Power */
export const powerFromLabel = (s: string | undefined | null): Power | null => (s ? powerOf(s) : null);
export const isPsuName = (name: string, catId: string) => catId === "power-supply" || /หม้อแปลง|power\s*supply|transformer/i.test(name);
export const hasRemote = (name: string) => /รีโมท|remote|controller/i.test(name);

// ---------- ตั้งค่าทั้งร้าน ----------
export const PAIR_SOURCES = ["psu", "remote", "shrink", "cobuy", "fill"] as const;
export type PairSource = (typeof PAIR_SOURCES)[number];
export const PAIR_SOURCE_LABEL: Record<PairSource, string> = {
  psu: "หม้อแปลงแรงดันตรงรุ่น 12V/24V AC/DC",
  remote: "รีโมท/คอนโทรลเลอร์ ไฟ RGB · ไฟเส้น",
  shrink: "ท่อหด/อุปกรณ์กันน้ำ (ไฟใต้น้ำ สระ น้ำพุ สวน)",
  cobuy: "ลูกค้าซื้อคู่กันจริง (จากคำสั่งซื้อที่ชำระแล้ว)",
  fill: "สินค้าหมวดเดียวกันเติมให้ครบ",
};
export const RELATED_SORTS = ["default", "best", "price"] as const;
export type RelatedSort = (typeof RELATED_SORTS)[number];
export const RELATED_SORT_LABEL: Record<RelatedSort, string> = { default: "ตามลำดับร้าน", best: "ขายดีก่อน", price: "ราคาใกล้เคียง" };

export type PairSettings = {
  on: boolean;
  title: string;
  sub: string;
  /** จำนวนสูงสุดต่อสินค้า 1–8 */
  max: number;
  src: Record<PairSource, boolean>;
  /** จำนวนครั้งขั้นต่ำที่ลูกค้าซื้อคู่กันจริง ถึงจะนับเป็นคู่ (1–20) */
  minCobuy: number;
  /** เตือนในตะกร้า/หน้าชำระเงินเมื่อโคมที่ต้องใช้หม้อแปลงยังไม่มีหม้อแปลงแรงดันเดียวกัน */
  warn: boolean;
  /** "สินค้าในหมวดเดียวกัน" ท้ายหน้าสินค้า */
  related: { on: boolean; title: string; n: number; sort: RelatedSort };
};
export const PAIR_DEFAULT: PairSettings = {
  on: true,
  title: "ซื้อคู่กัน",
  sub: "อุปกรณ์ที่ใช้กับรุ่นนี้ได้ เลือกใส่ตะกร้าพร้อมกันได้เลย",
  max: 4,
  src: { psu: true, remote: true, shrink: true, cobuy: true, fill: false },
  minCobuy: 2,
  warn: true,
  related: { on: true, title: "สินค้าในหมวดเดียวกัน", n: 4, sort: "default" },
};
const str = (v: unknown, max: number, dflt: string) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : dflt);
const int = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
};
const bool = (v: unknown, dflt: boolean) => (typeof v === "boolean" ? v : dflt);

export function parsePairSettings(raw: unknown): PairSettings {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const src = o.src && typeof o.src === "object" ? (o.src as Record<string, unknown>) : {};
  const rel = o.related && typeof o.related === "object" ? (o.related as Record<string, unknown>) : {};
  const D = PAIR_DEFAULT;
  return {
    on: bool(o.on, D.on),
    title: str(o.title, 40, D.title) || D.title,
    sub: str(o.sub, 140, D.sub),
    max: int(o.max, 1, 8, D.max),
    src: Object.fromEntries(PAIR_SOURCES.map((k) => [k, bool(src[k], D.src[k])])) as Record<PairSource, boolean>,
    minCobuy: int(o.minCobuy, 1, 20, D.minCobuy),
    warn: bool(o.warn, D.warn),
    related: {
      on: bool(rel.on, D.related.on),
      title: str(rel.title, 40, D.related.title) || D.related.title,
      n: int(rel.n, 2, 12, D.related.n),
      sort: (RELATED_SORTS as readonly string[]).includes(rel.sort as string) ? (rel.sort as RelatedSort) : D.related.sort,
    },
  };
}

// ---------- ต่อสินค้า ----------
export const PAIR_MODES = ["auto", "mix", "manual", "off"] as const;
export type PairMode = (typeof PAIR_MODES)[number];
export const PAIR_MODE_LABEL: Record<PairMode, string> = { auto: "อัตโนมัติ", mix: "ผสม", manual: "กำหนดเอง", off: "ปิด" };
export const PAIR_MODE_HINT: Record<PairMode, string> = {
  auto: "ระบบเลือกให้ทั้งหมด",
  mix: "รายการที่ปักหมุดขึ้นก่อน ที่เหลือระบบเติม",
  manual: "แสดงเฉพาะที่เลือก",
  off: "ไม่แสดงในสินค้านี้",
};
export const PIN_MAX = 8;
export const HIDE_MAX = 60;
export type PairPin = { id: string; note: string };
export type ProductPairs = { mode: PairMode; pins: PairPin[]; hide: string[] };
export const PRODUCT_PAIRS_DEFAULT: ProductPairs = { mode: "auto", pins: [], hide: [] };
const ID_RE = /^[a-z0-9]{8,40}$/i;

export function parseProductPairs(raw: unknown): ProductPairs {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const mode = (PAIR_MODES as readonly string[]).includes(o.mode as string) ? (o.mode as PairMode) : "auto";
  const pins: PairPin[] = [];
  for (const x of Array.isArray(o.pins) ? o.pins : []) {
    const r = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
    const id = typeof r.id === "string" ? r.id : "";
    if (!ID_RE.test(id) || pins.some((p) => p.id === id)) continue;
    pins.push({ id, note: str(r.note, 60, "") });
    if (pins.length >= PIN_MAX) break;
  }
  const hide = [...new Set((Array.isArray(o.hide) ? o.hide : []).filter((x): x is string => typeof x === "string" && ID_RE.test(x)))].slice(0, HIDE_MAX);
  return { mode, pins, hide };
}
/** null = ค่าเริ่มต้น (อัตโนมัติ ไม่มีปักหมุด/ซ่อน) → ไม่ต้องเก็บ */
export const isDefaultPairs = (p: ProductPairs) => p.mode === "auto" && !p.pins.length && !p.hide.length;

// ---------- คำนวณคู่ ----------
export type PairProduct = { slug: string; name: string; category: { slug: string }; isAccessory: boolean; includesPsu: boolean; lightColor: string };
export type PairKind = "pin" | PairSource;
export type PairPick = { item: CatalogItem; reason: string; source: PairKind };
export type Pairing = PairPick;

/** ไฟที่ต้องใช้หม้อแปลงแยก → ป้ายแรงดัน (null = ไม่ต้องใช้/ไม่แน่ใจ) */
export function needsPsu(p: Pick<PairProduct, "category" | "isAccessory" | "includesPsu">, power: Power | null) {
  return !p.isAccessory && !p.includesPsu && LIGHT_CATS.has(p.category.slug) && power ? power : null;
}

/** คู่ตามกฎ (หม้อแปลง/รีโมท/ท่อหด) — แหล่งที่ปิดไม่ถูกใช้ */
function rulePairs(p: PairProduct, pool: CatalogItem[], power: Power | null, src: Record<PairSource, boolean>, limit: number): PairPick[] {
  const out: PairPick[] = [];
  const add = (list: CatalogItem[], reason: string, n: number, source: PairSource) => {
    for (const x of list) {
      if (n <= 0 || out.length >= limit) break;
      if (out.some((o) => o.item.id === x.id)) continue;
      out.push({ item: x, reason, source });
      n--;
    }
  };
  const byPrice = (a: CatalogItem, b: CatalogItem) => a.price - b.price;
  if (!p.isAccessory && LIGHT_CATS.has(p.category.slug)) {
    if (src.psu && !p.includesPsu && power) {
      add(pool.filter((x) => isPsuName(x.name, x.catId) && samePower(power, powerOf(x.name))).sort(byPrice), `หม้อแปลง ${powerLabel(power)} สำหรับรุ่นนี้`, 2, "psu");
    }
    if (src.remote) {
      if (p.lightColor === "rgb" && !hasRemote(p.name)) add(pool.filter((x) => x.catId === "led-controller" && /rgb/i.test(x.name)).sort(byPrice), "รีโมทควบคุมสี RGB", 1, "remote");
      else if (p.category.slug === "strip-light") add(pool.filter((x) => x.catId === "led-controller" && hasRemote(x.name)).sort(byPrice), "รีโมท/คอนโทรลเลอร์ไฟเส้น", 1, "remote");
    }
    if (src.shrink && WET_CATS.has(p.category.slug)) add(pool.filter((x) => /ท่อหด|heat\s*shrink/i.test(x.name)), "ท่อหดกันน้ำ สำหรับต่อสาย", 1, "shrink");
  } else if (src.psu && isPsuName(p.name, p.category.slug) && power) {
    add(pool.filter((x) => !x.acc && !x.kit && LIGHT_CATS.has(x.catId) && samePower(power, powerOf(x.name))), `โคมไฟ ${powerLabel(power)} ที่ใช้กับหม้อแปลงนี้`, limit, "psu");
  } else if (src.remote && p.category.slug === "led-controller" && /rgb/i.test(p.name)) {
    add(pool.filter((x) => !x.acc && x.color === "rgb" && LIGHT_CATS.has(x.catId) && !hasRemote(x.name)), "ไฟ RGB ที่ใช้กับรีโมทนี้", limit, "remote");
  }
  return out;
}

const canSell = (x: CatalogItem) => x.price > 0 && x.inStock;

/**
 * คู่แนะนำของสินค้า 1 ตัว ตามโหมดของสินค้า + ตั้งค่าร้าน
 * pins = รายการที่ปักหมุด (แปลง id เป็น slug แล้ว) · hide = slug ที่ซ่อน · cobuy = [slug, จำนวนครั้ง] เรียงมากไปน้อย
 */
export function buildPairs(args: {
  product: PairProduct;
  catalog: CatalogItem[];
  text?: string;
  settings?: PairSettings;
  cfg?: ProductPairs;
  pins?: { slug: string; note: string }[];
  hide?: Iterable<string>;
  cobuy?: [string, number][];
}): PairPick[] {
  const s = args.settings ?? PAIR_DEFAULT;
  const cfg = args.cfg ?? PRODUCT_PAIRS_DEFAULT;
  if (!s.on || cfg.mode === "off") return [];
  const p = args.product;
  const limit = s.max;
  const bySlug = new Map(args.catalog.map((x) => [x.id, x]));
  const hide = new Set(args.hide ?? []);
  const out: PairPick[] = [];
  const has = (id: string) => out.some((o) => o.item.id === id);

  if (cfg.mode === "mix" || cfg.mode === "manual") {
    for (const pin of args.pins ?? []) {
      const x = bySlug.get(pin.slug);
      if (!x || x.id === p.slug || !canSell(x) || has(x.id)) continue;
      out.push({ item: x, reason: pin.note, source: "pin" });
      if (out.length >= limit) return out;
    }
    if (cfg.mode === "manual") return out;
  }
  const pool = args.catalog.filter((x) => x.id !== p.slug && canSell(x) && !hide.has(x.id));
  const power = powerOf(p.name) ?? powerOf(args.text ?? "");
  for (const r of rulePairs(p, pool, power, s.src, limit)) {
    if (out.length >= limit) break;
    if (!has(r.item.id)) out.push(r);
  }
  if (s.src.cobuy) {
    for (const [slug, n] of args.cobuy ?? []) {
      if (out.length >= limit) break;
      if (n < s.minCobuy) continue;
      const x = bySlug.get(slug);
      if (!x || x.id === p.slug || hide.has(x.id) || !canSell(x) || has(x.id)) continue;
      out.push({ item: x, reason: `ลูกค้าซื้อคู่กัน ${n} ครั้ง`, source: "cobuy" });
    }
  }
  if (s.src.fill) {
    for (const x of pool) {
      if (out.length >= limit) break;
      if (x.catId === p.category.slug && !has(x.id)) out.push({ item: x, reason: "", source: "fill" });
    }
  }
  return out;
}

/** แบบเดิม (ใช้กฎอย่างเดียว) — คงไว้ให้โค้ดเดิม/เทสต์ */
export function pairedProducts(p: PairProduct, catalog: CatalogItem[], limit = 4, text = ""): PairPick[] {
  return buildPairs({ product: p, catalog, text, settings: { ...PAIR_DEFAULT, max: limit, src: { ...PAIR_DEFAULT.src, cobuy: false } } });
}

/** "สินค้าในหมวดเดียวกัน" ท้ายหน้าสินค้า (ไม่ซ้ำกับซื้อคู่กัน · รวมสินค้าที่อยู่หลายหมวด · ไม่แสดงสินค้าหมด) */
export function relatedProducts(
  p: { slug: string; category: { slug: string } },
  catalog: CatalogItem[],
  exclude: Set<string>,
  rel: PairSettings["related"],
  price: number,
  inCat: (x: CatalogItem, slug: string) => boolean,
): CatalogItem[] {
  if (!rel.on) return [];
  let list = catalog.filter((x) => x.id !== p.slug && !exclude.has(x.id) && x.inStock && inCat(x, p.category.slug));
  if (rel.sort === "best") list = [...list].sort((a, b) => Number(!!b.best) - Number(!!a.best));
  else if (rel.sort === "price" && price > 0) list = [...list].sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price) || Number(!a.price) - Number(!b.price));
  return list.slice(0, rel.n);
}

// ---------- คำสั่งซื้อจริง ----------
/** จากรายการสินค้าในแต่ละคำสั่งซื้อ → นับครั้งที่ซื้อคู่กัน (คู่ละครั้งต่อคำสั่งซื้อ) เรียงมากไปน้อย */
export function coBoughtIndex(orders: string[][]): Map<string, [string, number][]> {
  const m = new Map<string, Map<string, number>>();
  for (const raw of orders) {
    const ids = [...new Set(raw)];
    if (ids.length < 2 || ids.length > 30) continue;
    for (const a of ids)
      for (const b of ids) {
        if (a === b) continue;
        const row = m.get(a) ?? new Map<string, number>();
        row.set(b, (row.get(b) ?? 0) + 1);
        m.set(a, row);
      }
  }
  return new Map([...m].map(([k, row]) => [k, [...row].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 12)]));
}

// ---------- เตือนอุปกรณ์ที่ยังขาด (ตะกร้า/หน้าชำระเงิน — shell.js ทำแบบเดียวกัน) ----------
/** โคมในตะกร้าที่ต้องใช้หม้อแปลง (need = ป้ายแรงดัน) แต่ยังไม่มีหม้อแปลงแรงดันเดียวกัน */
export function missingPsu(lines: { id: string; need?: string; psu?: string }[]): { id: string; need: string }[] {
  const psus = lines.map((l) => powerFromLabel(l.psu)).filter((x): x is Power => !!x);
  return lines
    .filter((l) => l.need)
    .filter((l) => {
      const need = powerFromLabel(l.need)!;
      return !psus.some((ps) => samePower(need, ps));
    })
    .map((l) => ({ id: l.id, need: l.need! }));
}
