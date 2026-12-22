// รายการสินค้า + เรียงลำดับ + ตัวกรอง (การใช้งาน, สีแสง, ช่วงราคา, มีของ) + ตัวกรองสเปกของหมวด (U6)
// ทุกตัวกรองอยู่ใน URL (ลิงก์ธรรมดา) → แชร์ลิงก์ได้ และกดย้อนกลับของเบราว์เซอร์ได้ทีละขั้น
// สินค้าหลายตัวเลือก (U1) แสดงการ์ดเดียวต่อกลุ่ม (ตัวหลัก หรือตัวแรกที่ตรงตัวกรอง) พร้อม "มี n ตัวเลือก"
import { inCategory } from "@/lib/product-cats";
import { getCatalogExtras, getSpecDefs, type ProductExtra } from "@/lib/product-data";
import { getStorefrontExtras } from "@/lib/shop-public";
import {
  defsFor,
  formatAttr,
  matchSpecs,
  readSpecFilter,
  specFilterEntries,
  type SpecDef,
  type SpecFilter,
} from "@/lib/specs";
import {
  COLOR_FILTERS,
  PRICE_FILTERS,
  SORTS,
  SORT_DIR,
  STOCK_FILTERS,
  USE_FILTERS,
  filterCatalog,
  getListingMeta,
  getShopData,
  readSort,
  type CatalogItem,
  type SortKey,
} from "@/lib/storefront";
import { cookies } from "next/headers";
import {
  FILTER_ICON,
  USE_ICON,
  binInRange,
  glowOf,
  inPriceBounds,
  ipBadge,
  isColorSpec,
  priceHistogram,
  readPriceBound,
  specIcon,
  type FilterIcon,
} from "@/lib/filter-look";
import { SortToolbar } from "@/components/sort-toolbar/SortToolbar";
import { ProductGrid } from "./ProductCard";
import { FilterPanel, type FilterTab } from "./ListingControls";
import "./light-finder.css";

type Params = Record<string, string | string[] | undefined>;
/** จำนวนต่อหน้า (?per=) — ค่าเริ่มต้น 24 */
const PER_OPTIONS = [12, 24, 36] as const;
const PER_DEFAULT = 24;
/** มุมมองที่จำไว้ในคุกกี้ — บนมือถือเหลือ 2 คอลัมน์ / รายการ (3–6 คอลัมน์แสดงเป็น 2 คอลัมน์) */
export const SHOP_VIEW_COOKIE = "mdw_shop_view";
const VIEWS = [
  { value: "g2", label: "การ์ด 2 คอลัมน์", icon: "g2" as const },
  { value: "g3", label: "การ์ด 3 คอลัมน์", icon: "g3" as const, desktopOnly: true },
  { value: "g4", label: "การ์ด 4 คอลัมน์", icon: "g4" as const, desktopOnly: true },
  { value: "g6", label: "การ์ด 6 คอลัมน์", icon: "g6" as const, desktopOnly: true },
  { value: "list", label: "แบบรายการ", icon: "list" as const },
];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const GROUPS = [
  { key: "use", legend: "การใช้งาน", opts: USE_FILTERS },
  { key: "color", legend: "สีแสง", opts: COLOR_FILTERS },
  { key: "price", legend: "ช่วงราคา", opts: PRICE_FILTERS },
  { key: "stock", legend: "สถานะสินค้า", opts: STOCK_FILTERS },
] as const;
type FilterKey = (typeof GROUPS)[number]["key"];
type State = Record<FilterKey | "sort" | "dir" | "pmin" | "pmax", string>;

/** อ่านค่าจาก URL — ค่าที่ไม่รู้จักถูกตัดทิ้ง (กัน URL แปลกๆ ทำให้หน้าเพี้ยน) */
export function readListingParams(sp: Params): State {
  const pick = (k: string, allowed: Record<string, string>) => {
    const v = one(sp[k]);
    return v in allowed ? v : "";
  };
  // ?sort=&dir= (ลิงก์เดิม ?sort=price-asc / price-desc / popular ยังใช้ได้) — dir เก็บเฉพาะเมื่อไม่ใช่ทิศเริ่มต้น
  const r = readSort(one(sp.sort), one(sp.dir));
  const sort = r.sort;
  const dir = r.dir === SORT_DIR[r.sort] ? "" : r.dir;
  return {
    use: pick("use", USE_FILTERS),
    color: pick("color", COLOR_FILTERS),
    price: pick("price", PRICE_FILTERS),
    stock: pick("stock", STOCK_FILTERS),
    // ช่วงราคาที่พิมพ์เอง (บาท) — ใช้แทนช่วงราคาสำเร็จรูป
    pmin: pick("price", PRICE_FILTERS) ? "" : String(readPriceBound(one(sp.pmin)) ?? ""),
    pmax: pick("price", PRICE_FILTERS) ? "" : String(readPriceBound(one(sp.pmax)) ?? ""),
    sort,
    dir,
  };
}

/** รวมสินค้าหลายตัวเลือกเป็นการ์ดเดียว: ตัวหลักของกลุ่มถ้าผ่านตัวกรอง ไม่งั้นตัวแรกที่ผ่าน (คงลำดับเดิม) */
export function collapseVariants(list: CatalogItem[], extra: Record<string, ProductExtra>, groupSize: Record<string, number>) {
  const pick = new Map<string, CatalogItem>();
  for (const p of list) {
    const e = extra[p.id];
    if (!e?.group) continue;
    const cur = pick.get(e.group);
    if (!cur || (e.primary && !extra[cur.id]?.primary)) pick.set(e.group, p);
  }
  const options: Record<string, number> = {};
  const seen = new Set<string>();
  const items: CatalogItem[] = [];
  for (const p of list) {
    const g = extra[p.id]?.group;
    if (!g) {
      items.push(p);
      continue;
    }
    if (seen.has(g)) continue;
    seen.add(g);
    const rep = pick.get(g)!;
    items.push(rep);
    options[rep.id] = groupSize[g] ?? 1;
  }
  return { items, options };
}

/** ตัวเลือกของสเปกแต่ละตัวพร้อมจำนวน (นับแบบคงตัวกรองอื่นไว้) */
type SpecGroup =
  | { def: SpecDef; kind: "enum"; opts: { v: string; n: number; on: boolean }[] }
  | { def: SpecDef; kind: "range"; min: number; max: number; cur: { min: number | null; max: number | null } };

export async function ProductListing({
  basePath,
  category,
  searchParams,
}: {
  basePath: string;
  category?: string;
  searchParams: Promise<Params>;
}) {
  const sp = await searchParams;
  const current = readListingParams(sp);
  const [{ catalog }, meta, extras, allDefs, shopExtras] = await Promise.all([getShopData(), getListingMeta(), getCatalogExtras(), getSpecDefs(), getStorefrontExtras()]);
  const base: CatalogItem[] = category ? catalog.filter((p) => inCategory(p, category)) : catalog;
  // ตัวกรองสเปก: หน้าหมวด = สเปกของหมวด + สเปกกลาง · สินค้าทั้งหมด = สเปกกลางเท่านั้น
  const defs = defsFor(allDefs, category ? extras.categoryIds[category] ?? "-" : null).filter((d) => d.filterable);
  const sf = readSpecFilter(sp, defs);
  // ตัวกรองของร้าน + ช่วงราคาที่พิมพ์เอง (?pmin=&pmax=)
  const filt = (list: CatalogItem[], st: State, m?: typeof meta) => {
    const lo = readPriceBound(st.pmin);
    const hi = readPriceBound(st.pmax);
    const out = filterCatalog(list, st, m);
    return lo == null && hi == null ? out : out.filter((p) => inPriceBounds(p.price, lo, hi));
  };
  const attrsOf = (p: CatalogItem) => extras.bySlug[p.id]?.attrs ?? {};
  const bySpecs = (list: CatalogItem[], skip?: string) => list.filter((p) => matchSpecs(attrsOf(p), sf, skip));
  const count = (list: CatalogItem[]) => collapseVariants(list, extras.bySlug, extras.groupSize).items.length;
  const { items: all, options } = collapseVariants(bySpecs(filt(base, current, meta)), extras.bySlug, extras.groupSize);

  const perN = Number(one(sp.per));
  const per = (PER_OPTIONS as readonly number[]).includes(perN) ? perN : PER_DEFAULT;
  const pages = Math.max(1, Math.ceil(all.length / per));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(one(sp.page))) || 1));
  const items = all.slice((page - 1) * per, page * per);
  const savedView = (await cookies()).get(SHOP_VIEW_COOKIE)?.value ?? "";
  const view = VIEWS.some((v) => v.value === savedView) ? savedView : "g4";

  const url = (next: Partial<State> & { page?: number; spec?: SpecFilter; per?: number }) => {
    const { spec, per: nextPer, ...rest } = next;
    const p = nextPer ?? per;
    const merged: Record<string, string> = { ...current, ...rest, per: p === PER_DEFAULT ? "" : String(p), page: rest.page && rest.page > 1 ? String(rest.page) : "" };
    const q = new URLSearchParams(Object.entries(merged).filter(([, v]) => v));
    for (const [k, v] of specFilterEntries(spec ?? sf)) q.append(k, v);
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  // ตัวกรองสเปกแบบเลือกหลายค่า: กดค่าเดิมซ้ำ = เอาออก
  const toggleSpec = (code: string, v: string) => {
    const vals = sf.enums[code] ?? [];
    const nextVals = vals.includes(v) ? vals.filter((x) => x !== v) : [...vals, v];
    const enums = { ...sf.enums, [code]: nextVals };
    if (!nextVals.length) delete enums[code];
    return url({ spec: { ...sf, enums }, page: 1 });
  };
  const withoutRange = (code: string) => {
    const ranges = { ...sf.ranges };
    delete ranges[code];
    return { ...sf, ranges };
  };
  // ชิปแต่ละตัว: กดซ้ำตัวที่เลือกอยู่ = ยกเลิกตัวกรองนั้น · เปลี่ยนตัวกรองแล้วกลับไปหน้า 1
  const toggle = (key: FilterKey, value: string) =>
    url({ [key]: current[key] === value ? "" : value, ...(key === "price" ? { pmin: "", pmax: "" } : {}), page: 1 });

  const unitOf = (d: SpecDef) => (d.unit ? ` ${d.unit}` : "");
  const active = [
    ...GROUPS.flatMap((g) =>
      current[g.key] ? [{ key: g.key, label: (g.opts as Record<string, string>)[current[g.key]], href: url({ [g.key]: "", page: 1 }) }] : [],
    ),
    ...(current.pmin || current.pmax
      ? [
          {
            key: "pcustom",
            label: `ราคา: ${current.pmin ? `฿${Number(current.pmin).toLocaleString("th-TH")}` : "…"} – ${current.pmax ? `฿${Number(current.pmax).toLocaleString("th-TH")}` : "…"}`,
            href: url({ pmin: "", pmax: "", page: 1 }),
          },
        ]
      : []),
    ...defs.flatMap((d) => {
      const vals = sf.enums[d.code] ?? [];
      const r = sf.ranges[d.code];
      return [
        ...vals.map((v) => ({ key: `${d.code}:${v}`, label: `${d.label}: ${v}`, href: toggleSpec(d.code, v) })),
        ...(r
          ? [
              {
                key: `${d.code}:range`,
                label: `${d.label}: ${r.min ?? "…"}–${r.max ?? "…"}${unitOf(d)}`,
                href: url({ spec: withoutRange(d.code), page: 1 }),
              },
            ]
          : []),
      ];
    }),
  ];
  const clearAll = url({ use: "", color: "", price: "", stock: "", pmin: "", pmax: "", page: 1, spec: { enums: {}, ranges: {} } });
  // แถบเรียงสินค้า: เปลี่ยนแบบเรียง = ใช้ทิศเริ่มต้นของแบบนั้น · ปุ่ม ↑↓ = สลับทิศของแบบปัจจุบัน
  const sortKey = current.sort as SortKey;
  const effDir = current.dir || SORT_DIR[sortKey];
  const flip = effDir === "asc" ? "desc" : "asc";

  // ตัวกรองสเปก: นับจำนวนโดยใช้ตัวกรองอื่นทั้งหมด ยกเว้นสเปกนั้นเอง
  const baseFiltered = filt(base, { ...current, sort: "" });
  const specGroups: SpecGroup[] = defs.flatMap((d): SpecGroup[] => {
    const pool = bySpecs(baseFiltered, d.code);
    if (d.type === "NUMBER") {
      const nums = base.map((p) => attrsOf(p)[d.code]).filter((v): v is number => typeof v === "number");
      if (!nums.length) return [];
      return [{ def: d, kind: "range", min: Math.min(...nums), max: Math.max(...nums), cur: sf.ranges[d.code] ?? { min: null, max: null } }];
    }
    const present = new Set(base.map((p) => attrsOf(p)[d.code]).filter((v) => v != null).map(String));
    const values = [...(d.type === "ENUM" ? d.options.filter((o) => present.has(o)) : []), ...[...present].filter((v) => !d.options.includes(v)).sort()];
    const on = sf.enums[d.code] ?? [];
    const opts = values
      .map((v) => ({ v, on: on.includes(v), n: count(pool.filter((p) => String(attrsOf(p)[d.code] ?? "") === v)) }))
      .filter((o) => o.on || o.n > 0);
    return opts.length ? [{ def: d, kind: "enum", opts }] : [];
  });

  const groups = GROUPS.map((g) => {
    const opts = Object.entries(g.opts as Record<string, string>)
      .map(([v, label]) => ({
        v,
        label,
        // จำนวนผลถ้าเลือกตัวเลือกนี้ (คงตัวกรองกลุ่มอื่นไว้)
        n: count(bySpecs(filt(base, { ...current, [g.key]: v, ...(g.key === "price" ? { pmin: "", pmax: "" } : {}), sort: "" }))),
        on: current[g.key] === v,
      }))
      .filter((o) => o.on || o.n > 0);
    return { ...g, opts };
  }).filter((g) => g.opts.length > 0);

  // ---------- ห้องตัวกรอง "โชว์รูมแสงไฟ": แท็บ + แผงตัวเลือก ----------
  const hidden = (drop: string[], spec: SpecFilter) =>
    [...Object.entries(current).filter(([k, v]) => v && !drop.includes(k)), ...(per === PER_DEFAULT ? [] : [["per", String(per)]]), ...specFilterEntries(spec)].map(([k, v], i) => (
      <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
    ));
  const tile = (key: string, href: string, on: boolean, label: string, n: number, vis: React.ReactNode, cls = "") => (
    <a key={key} className={`chip lf-tile${cls}`} href={href} aria-current={on ? "true" : undefined} rel="nofollow">
      {vis}
      <span className="lf-nm">{label}</span>
      <span className="chip-n">
        <span className="sr-only">(</span>
        {n.toLocaleString("th-TH")} รายการ
        <span className="sr-only">)</span>
      </span>
    </a>
  );
  const vi = (icon: FilterIcon) => (
    <span className="lf-vi" aria-hidden="true">
      <Svg icon={icon} />
    </span>
  );
  const colorVis = (label: string) => {
    const g = glowOf(label);
    return g ? <span className={`lf-glow g-${g}`} aria-hidden="true" /> : vi("sun");
  };
  const specVis = (d: SpecDef, v: string) => {
    if (isColorSpec(d.code, d.label)) return colorVis(v);
    const ip = ipBadge(v);
    if (ip) return <span className="lf-ip" aria-hidden="true">{ip}</span>;
    return vi(specIcon(d.code, d.label));
  };
  const head = (title: React.ReactNode, sub: string) => (
    <>
      <legend className="lf-h">{title}</legend>
      <p className="lf-sub">{sub}</p>
    </>
  );
  const specFieldset = (g: SpecGroup, sub?: string) =>
    g.kind === "enum" ? (
      <fieldset key={g.def.code} className="lst-group" data-spec={g.def.code}>
        {head(g.def.label, sub ?? `เลือกได้หลายค่า${g.def.unit ? ` (${g.def.unit})` : ""}`)}
        <div className="lst-chips lf-tiles">{g.opts.map((o) => tile(o.v, toggleSpec(g.def.code, o.v), o.on, o.v, o.n, specVis(g.def, o.v)))}</div>
      </fieldset>
    ) : (
      <fieldset key={g.def.code} className="lst-group" data-spec={g.def.code}>
        {head(
          <>
            {g.def.label}
            {g.def.unit ? ` (${g.def.unit})` : ""}
          </>,
          `มีตั้งแต่ ${formatAttr({ type: "NUMBER", unit: null }, g.min)} ถึง ${formatAttr({ type: "NUMBER", unit: null }, g.max)}${unitOf(g.def)}`,
        )}
        <form className="lst-range lf-range" action={basePath} method="get">
          {hidden([], withoutRange(g.def.code))}
          <label>
            <span className="lf-rl">ต่ำสุด</span>
            <input name={`f_${g.def.code}_min`} type="number" inputMode="decimal" step="any" defaultValue={g.cur.min ?? ""} placeholder={formatAttr({ type: "NUMBER", unit: null }, g.min)} aria-label={`${g.def.label} ต่ำสุด`} />
          </label>
          <span className="lf-dash" aria-hidden="true">–</span>
          <label>
            <span className="lf-rl">สูงสุด</span>
            <input name={`f_${g.def.code}_max`} type="number" inputMode="decimal" step="any" defaultValue={g.cur.max ?? ""} placeholder={formatAttr({ type: "NUMBER", unit: null }, g.max)} aria-label={`${g.def.label} สูงสุด`} />
          </label>
          <button type="submit" className="chip lf-apply">
            กรอง
          </button>
        </form>
      </fieldset>
    );

  const grp = (k: FilterKey) => groups.find((g) => g.key === k);
  const colorSpecs = specGroups.filter((g) => isColorSpec(g.def.code, g.def.label));
  const otherSpecs = specGroups.filter((g) => !isColorSpec(g.def.code, g.def.label));
  const specOn = (g: SpecGroup) => (g.kind === "enum" ? g.opts.filter((o) => o.on).length : g.cur.min != null || g.cur.max != null ? 1 : 0);
  const hist = priceHistogram(base.map((p) => p.price));
  const bucket = current.price ? current.price.split("-").map((x) => (x ? Number(x) : null)) : null;
  const lo = bucket ? bucket[0] : readPriceBound(current.pmin);
  const hi = bucket ? bucket[1] : (() => { const m = readPriceBound(current.pmax); return m == null ? null : m + 1; })();
  type Pane = { tab: FilterTab; body: React.ReactNode };
  const paneList: Pane[] = [];
  const use = grp("use");
  if (use)
    paneList.push({
      tab: { key: "use", label: "การใช้งาน", icon: "drop", n: current.use ? 1 : 0 },
      body: (
        <fieldset className="lst-group">
          {head("การใช้งาน", "ติดตั้งที่ไหน — เลือกงานที่จะใช้")}
          <div className="lst-chips lf-tiles">{use.opts.map((o) => tile(o.v, toggle("use", o.v), o.on, o.label, o.n, vi(USE_ICON[o.v] ?? "drop")))}</div>
        </fieldset>
      ),
    });
  const color = grp("color");
  if (color || colorSpecs.length)
    paneList.push({
      tab: { key: "color", label: "สีแสง", icon: "sun", n: (current.color ? 1 : 0) + colorSpecs.reduce((a, g) => a + specOn(g), 0) },
      body: (
        <>
          {color && (
            <fieldset className="lst-group">
              {head("สีแสง", "เลือกจากสีของแสงไฟ")}
              <div className="lst-chips lf-tiles">{color.opts.map((o) => tile(o.v, toggle("color", o.v), o.on, o.label, o.n, colorVis(o.label)))}</div>
            </fieldset>
          )}
          {colorSpecs.map((g) => specFieldset(g, "ละเอียดตามอุณหภูมิสี — เลือกได้หลายค่า"))}
        </>
      ),
    });
  const price = grp("price");
  if (price || hist)
    paneList.push({
      tab: { key: "price", label: "ช่วงราคา", icon: "tag", n: current.price || current.pmin || current.pmax ? 1 : 0 },
      body: (
        <fieldset className="lst-group">
          {head("ช่วงราคา", "งบประมาณต่อชิ้น — กดช่วงสำเร็จรูป หรือพิมพ์เอง")}
          {hist && (
            <div className="lf-hist" aria-hidden="true">
              <div className="lf-bars">
                {hist.counts.map((c, i) => (
                  <i key={i} className={binInRange(i, hist.step, lo, hi) ? "in" : undefined} style={{ height: `${Math.max(4, Math.round((c / hist.peak) * 100))}%` }} />
                ))}
              </div>
              <div className="lf-axis">
                <span>฿0</span>
                <span>฿{hist.cap.toLocaleString("th-TH")}+</span>
              </div>
            </div>
          )}
          {price && <div className="lst-chips lf-tiles lf-prices">{price.opts.map((o) => tile(o.v, toggle("price", o.v), o.on, o.label, o.n, null, " lf-sm"))}</div>}
          <form className="lst-range lf-range" action={basePath} method="get" data-price-range>
            {hidden(["price", "pmin", "pmax"], sf)}
            <label>
              <span className="lf-rl">ต่ำสุด (บาท)</span>
              <input name="pmin" type="number" inputMode="numeric" min={0} step={1} defaultValue={current.pmin} placeholder="0" aria-label="ราคาต่ำสุด" />
            </label>
            <span className="lf-dash" aria-hidden="true">–</span>
            <label>
              <span className="lf-rl">สูงสุด (บาท)</span>
              <input name="pmax" type="number" inputMode="numeric" min={0} step={1} defaultValue={current.pmax} placeholder={hist ? String(hist.cap) : ""} aria-label="ราคาสูงสุด" />
            </label>
            <button type="submit" className="chip lf-apply">
              กรอง
            </button>
          </form>
        </fieldset>
      ),
    });
  for (const g of otherSpecs)
    paneList.push({ tab: { key: `s-${g.def.code}`, label: g.def.label, icon: specIcon(g.def.code, g.def.label), n: specOn(g) }, body: specFieldset(g) });
  const stock = grp("stock");
  if (stock)
    paneList.push({
      tab: { key: "stock", label: "สถานะสินค้า", icon: "truck", n: current.stock ? 1 : 0 },
      body: (
        <fieldset className="lst-group">
          {head("สถานะสินค้า", "แสดงเฉพาะสินค้าที่ส่งได้ทันที")}
          <div className="lst-chips lf-tiles lf-one">
            {stock.opts.map((o) =>
              tile(o.v, toggle("stock", o.v), o.on, o.label, o.n, <span className="lf-sw" aria-hidden="true" />, " lf-switch"),
            )}
          </div>
        </fieldset>
      ),
    });
  const tabs = paneList.map((p) => p.tab);
  const initialTab = (tabs.find((t) => t.n > 0) ?? tabs[0])?.key ?? "";
  const panes = paneList.map((p) => (
    <div key={p.tab.key} className="lf-pane" data-lf-pane={p.tab.key} id={`lfp-${p.tab.key}`} role="tabpanel" aria-labelledby={`lft-${p.tab.key}`} data-cur={p.tab.key === initialTab ? "" : undefined}>
      {p.body}
    </div>
  ));

  return (
    <>
      <div className="lst-bar">
        <p className="lst-count" role="status">
          พบ <b>{all.length.toLocaleString("th-TH")}</b> รายการ
          {pages > 1 && <span className="lst-page"> · หน้า {page}/{pages}</span>}
        </p>
        <SortToolbar
          sort={{
            label: "เรียงตาม",
            options: Object.entries(SORTS).filter(([v]) => v !== "rating" || shopExtras.reviewsOn).map(([v, label]) => ({ value: v, label, on: v === sortKey, href: url({ sort: v, dir: "", page: 1 }) })),
          }}
          dir={{
            desc: effDir === "desc",
            href: sortKey ? url({ dir: flip === SORT_DIR[sortKey] ? "" : flip, page: 1 }) : null,
            disabled: sortKey ? undefined : "เรียงแบบแนะนำ ใช้ลำดับที่ร้านจัดไว้ — เลือกแบบเรียงอื่นเพื่อสลับทิศ",
          }}
          per={{ label: "จำนวนสินค้าต่อหน้า", options: PER_OPTIONS.map((n) => ({ n, on: n === per, href: url({ per: n, page: 1 }) })) }}
          views={{ value: view, cookie: SHOP_VIEW_COOKIE, mode: "attr", target: ".prod-grid[data-listing]", options: VIEWS }}
        />
        <FilterPanel activeCount={active.length} total={all.length} tabs={tabs} initial={initialTab} clearHref={clearAll}>
          {panes}
        </FilterPanel>
      </div>
      {active.length > 0 && (
        <div className="lst-active" aria-label="ตัวกรองที่เลือก">
          {active.map((a) => (
            <a key={a.key} className="chip chip-x" href={a.href} rel="nofollow" aria-label={`เอาตัวกรอง ${a.label} ออก`}>
              {a.label} <span aria-hidden="true">×</span>
            </a>
          ))}
          <a className="lst-clear" href={clearAll}>
            ล้างตัวกรองทั้งหมด
          </a>
        </div>
      )}
      <ProductGrid
        view={view}
        items={items}
        options={options}
        eager={4}
        empty={
          active.length ? (
            <>
              <b>ไม่พบสินค้าตามตัวกรองนี้</b>
              ลอง{" "}
              <a href={clearAll} className="link-more">
                ล้างตัวกรอง
              </a>{" "}
              หรือ{" "}
              <a href="/#finder" className="link-more">
                ให้เราช่วยเลือกรุ่น
              </a>
            </>
          ) : (
            <>
              <b>ยังไม่มีสินค้าในหมวดนี้บนหน้าเว็บ</b>
              สอบถามรุ่นและราคาได้ทาง{" "}
              <a href="#" data-line target="_blank" rel="noopener" className="link-more">
                LINE
              </a>
            </>
          )
        }
      />
      {pages > 1 && (
        <nav className="pager-shop" aria-label="แบ่งหน้า">
          {page > 1 && (
            <a href={url({ page: page - 1 })} rel="prev">
              ← ก่อนหน้า
            </a>
          )}
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <a key={n} href={url({ page: n })} aria-current={n === page ? "page" : undefined} aria-label={`หน้า ${n}`}>
              {n}
            </a>
          ))}
          {page < pages && (
            <a href={url({ page: page + 1 })} rel="next">
              ถัดไป →
            </a>
          )}
        </nav>
      )}
    </>
  );
}

const Svg = ({ icon }: { icon: FilterIcon }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: FILTER_ICON[icon] }} />
);

export function ListingFallback() {
  // จองความสูงไว้ก่อนรายการสินค้ามาถึง (stream) — ท้ายเว็บจะได้ไม่กระโดด (CLS, U14)
  return <div className="pg-empty" style={{ minHeight: "150vh" }}>กำลังโหลดสินค้า…</div>;
}
