// /admin/stock — สต็อก: หน้าตา/เครื่องมือเดียวกับหน้าสินค้า (ค้นหา · หมวด · เรียง · ต่อหน้า · เลือกหลายรายการ · แก้ราคา/สต็อกในตาราง)
// แท็บ: นับสต็อก · ใกล้หมด (เกณฑ์ตั้งได้) · หมด · ยังไม่นับสต็อก · ประวัติการเคลื่อนไหว
import { Pagination, readPer } from "../../_components/Pagination";
import Link from "@/app/admin/_components/AdminLink";
import { InlineCell } from "../../_components/InlineCell";
import { Icons, RowActions } from "../../_components/RowActions";
import { SortTh } from "../../_components/SortTh";
import { AutoSelect } from "../../_components/AutoSelect";
import { SortToolbar } from "@/components/sort-toolbar/SortToolbar";
import { quickField } from "../products/quick-actions";
import { toggleProduct } from "../products/actions";
import { BulkBar } from "../products/BulkBar";
import type { Prisma } from "../../../../../generated/prisma/client";
import { requireAdmin } from "@/lib/auth";
import { fromYmd } from "@/lib/doc-calc";
import { bahtText } from "@/lib/format";
import { mediaUrl } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { productInCategory } from "@/lib/product-cats";
import { STOCK_REASONS, isStockReason } from "@/lib/stock";
import { MoveTable } from "./MoveTable";
import { saveLowStock } from "./actions";
import { STOCK_SORTS, STOCK_TABS, stockOrderBy, stockTabWhere, type StockSort, type StockTab } from "./stock-list";
import "../../lot3.css";
import { DateRangeFilter } from "../../_components/DateRangeFilter";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const fmt = (d: Date) => d.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
const PER = [20, 50, 100] as const;
/** ค่าเริ่มต้นของทิศทาง: คงเหลือ/มูลค่า/แก้ไขล่าสุด มาก→น้อย · อื่นๆ น้อย→มาก */
const DEF_DESC: Record<StockSort, boolean> = { name: false, sku: false, category: false, price: false, stock: false, updated: true };

export default async function StockPage({ searchParams }: PageProps<"/admin/stock">) {
  const admin = await requireAdmin();
  const owner = admin.role === "OWNER";
  const sp = await searchParams;
  const tab: StockTab = one(sp.tab) in STOCK_TABS ? (one(sp.tab) as StockTab) : "all";
  const q = one(sp.q).trim().slice(0, 80);
  const cat = one(sp.cat).slice(0, 40);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const per = (PER as readonly number[]).includes(readPer(sp.per, 50)) ? readPer(sp.per, 50) : 50;
  // ใกล้หมด/หมด: เรียงคงเหลือน้อยก่อน · อื่นๆ เรียงชื่อ
  const defSort: StockSort = tab === "low" || tab === "out" ? "stock" : "name";
  const sortKey: StockSort = one(sp.sort) in STOCK_SORTS ? (one(sp.sort) as StockSort) : defSort;
  const desc = one(sp.dir) === "desc" ? true : one(sp.dir) === "asc" ? false : tab === "low" || tab === "out" ? false : DEF_DESC[sortKey];
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { lowStockThreshold: true, lineLowStock: true } });
  const T = s?.lowStockThreshold ?? 5;
  const qWhere: Prisma.ProductWhereInput = q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { keywords: { contains: q, mode: "insensitive" } }] } : {};
  const cWhere: Prisma.ProductWhereInput = cat ? productInCategory(cat) : {};
  const [counts, cats] = await Promise.all([
    Promise.all((Object.keys(STOCK_TABS) as StockTab[]).filter((k) => k !== "moves").map(async (k) => [k, await prisma.product.count({ where: { AND: [stockTabWhere(k, T), qWhere, cWhere] } })] as const)),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, nameTh: true } }),
  ]);
  const count = Object.fromEntries(counts) as Record<Exclude<StockTab, "moves">, number>;
  const base = { tab: tab === "all" ? "" : tab, q, cat, sort: sortKey === defSort ? "" : sortKey, dir: one(sp.dir), per: per === 50 ? "" : String(per), reason: one(sp.reason), from: one(sp.from), to: one(sp.to) };
  const qs = (patch: Record<string, string>) => {
    const v = new URLSearchParams(Object.entries({ ...base, ...patch }).filter(([, x]) => x));
    return `/admin/stock${v.size ? `?${v}` : ""}`;
  };

  return (
    <main className="main" id="page-stock">
      <div className="page-head">
        <div>
          <h1>สต็อกสินค้า</h1>
          <p>นับสต็อก {count.all} รายการ · ใกล้หมด {count.low} · หมด {count.out} (เกณฑ์ใกล้หมด คงเหลือ ≤ {T}){q || cat ? " · ตามตัวกรอง" : ""}</p>
        </div>
        <div className="head-actions">
          <Link className="btn btn-outline" href="/admin/products">สินค้าทั้งหมด</Link>
          <Link className="btn btn-outline" href="/admin/purchase-orders">ใบสั่งซื้อ (PO)</Link>
          {tab !== "moves" && <a className="btn btn-outline" href={`/admin/stock/export${qs({ page: "", sort: "", dir: "", per: "" }).replace("/admin/stock", "")}`} download data-stock-export>ส่งออก CSV</a>}
          <Link className="btn btn-primary" href="/admin/stock/count">นับสต็อกทั้งร้าน</Link>
        </div>
      </div>
      {sp.saved === "1" && <div className="login-info" role="status" style={{ marginBottom: 12 }}>บันทึกเกณฑ์แล้ว</div>}

      <section className="panel">
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label="มุมมองสต็อก">
            {(Object.keys(STOCK_TABS) as StockTab[]).map((k) => (
              <a key={k} className={`tab ${tab === k ? "on" : ""}`} role="tab" aria-selected={tab === k} href={qs({ tab: k === "all" ? "" : k, page: "", sort: "", dir: "", reason: "", from: "", to: "" })} data-stock-tab={k}>
                {STOCK_TABS[k]}
                {k !== "moves" && <em className={k === "low" || k === "out" ? (count[k] ? "hot" : "") : ""}>{count[k]}</em>}
              </a>
            ))}
          </div>
        </div>
        {tab === "moves" ? (
          <Moves sp={sp} qs={qs} page={page} per={per} />
        ) : (
          <>
            <form className="toolbar2" action="/admin/stock">
              {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
              {base.sort && <input type="hidden" name="sort" value={base.sort} />}
              {base.dir && <input type="hidden" name="dir" value={base.dir} />}
              {base.per && <input type="hidden" name="per" value={base.per} />}
              <label className="search" style={{ flex: 1, minWidth: 220 }}>
                <span className="sr-only">ค้นหาสินค้า</span>
                <input id="sq" name="q" type="search" defaultValue={q} placeholder="ค้นหาชื่อ, รหัสสินค้า, คำค้น" />
              </label>
              <label className="sr-only" htmlFor="scat">หมวด</label>
              <AutoSelect id="scat" name="cat" defaultValue={cat} className="sel">
                <option value="">ทุกหมวด</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.nameTh}</option>)}
              </AutoSelect>
              <button className="btn btn-outline btn-sm" type="submit">ค้นหา</button>
            </form>
            {tab === "low" && (
              owner ? (
                <form className="stk-thr" action={saveLowStock}>
                  <label htmlFor="thr">เกณฑ์ใกล้หมด (คงเหลือ ≤)</label>
                  <input id="thr" name="threshold" type="number" min={0} max={9999} defaultValue={T} required />
                  <label className="chk-row"><input type="checkbox" name="lineLowStock" defaultChecked={s?.lineLowStock} /> แจ้ง LINE เมื่อสต็อกลดถึงเกณฑ์</label>
                  <button className="btn btn-dark btn-sm" type="submit">บันทึกเกณฑ์</button>
                </form>
              ) : (
                <p className="stk-thr sub">เกณฑ์ใกล้หมด: คงเหลือ ≤ {T} (เจ้าของร้านเปลี่ยนได้)</p>
              )
            )}
            <ProductList
              where={{ AND: [stockTabWhere(tab, T), qWhere, cWhere] }} tab={tab} page={page} per={per} T={T} qs={qs} owner={owner}
              sortKey={sortKey} desc={desc} defSort={defSort} cats={cats} filtered={!!(q || cat)}
            />
          </>
        )}
      </section>
    </main>
  );
}

type ListProps = {
  where: Prisma.ProductWhereInput; tab: StockTab; page: number; per: number; T: number; owner: boolean; filtered: boolean;
  qs: (p: Record<string, string>) => string; sortKey: StockSort; desc: boolean; defSort: StockSort; cats: { id: string; nameTh: string }[];
};

async function ProductList({ where, tab, page, per, T, qs, owner, sortKey, desc, defSort, cats, filtered }: ListProps) {
  const total = await prisma.product.count({ where });
  const pages = Math.max(1, Math.ceil(total / per));
  const pg = Math.min(page, pages);
  const [rows, all] = await Promise.all([
    prisma.product.findMany({
      where, orderBy: stockOrderBy(sortKey, desc), skip: (pg - 1) * per, take: per,
      select: {
        id: true, sku: true, name: true, slug: true, images: true, stock: true, trackStock: true, inStock: true, isActive: true, priceSatang: true, compareAtSatang: true, costSatang: true,
        category: { select: { nameTh: true } }, extraCats: { select: { nameTh: true } },
        stockMoves: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true, reason: true, change: true } },
      },
    }),
    // ยอดรวมของทุกหน้าตามตัวกรอง: จำนวนชิ้น + มูลค่าตามราคาขาย (+ ทุน เฉพาะเจ้าของร้าน)
    prisma.product.findMany({ where, select: { stock: true, trackStock: true, priceSatang: true, costSatang: true } }),
  ]);
  const units = all.reduce((n, p) => n + (p.trackStock ? Math.max(0, p.stock) : 0), 0);
  const value = all.reduce((n, p) => n + (p.trackStock ? Math.max(0, p.stock) * p.priceSatang : 0), 0);
  const cost = all.reduce((n, p) => n + (p.trackStock && p.costSatang ? Math.max(0, p.stock) * p.costSatang : 0), 0);
  const noCost = all.filter((p) => p.trackStock && p.stock > 0 && !p.costSatang).length;
  const sortHref = (k: StockSort, nextDesc: boolean) => qs({ sort: k === defSort ? "" : k, dir: nextDesc ? "desc" : "asc", page: "" });
  const th = (k: StockSort, label: string, className?: string) => {
    const on = sortKey === k;
    return <SortTh key={k} label={label} on={on} desc={desc} className={className} href={sortHref(k, on ? !desc : DEF_DESC[k])} />;
  };
  const untracked = tab === "untracked";
  return (
    <>
      <div className="ptools">
        <SortToolbar
          sort={{ label: "เรียงตาม", options: (Object.keys(STOCK_SORTS) as StockSort[]).map((k) => ({ value: k, label: STOCK_SORTS[k], on: k === sortKey, href: sortHref(k, DEF_DESC[k]) })) }}
          dir={{ desc, href: sortHref(sortKey, !desc) }}
          per={{ label: "จำนวนต่อหน้า", options: PER.map((n) => ({ n, on: n === per, href: qs({ per: n === 50 ? "" : String(n), page: "" }) })) }}
        />
      </div>
      {!untracked && (
        <div className="stk-sum" role="status" data-stock-sum>
          <span><small>สินค้า</small><b className="num">{total.toLocaleString("th-TH")}</b> รายการ</span>
          <span><small>คงเหลือรวม</small><b className="num">{units.toLocaleString("th-TH")}</b> ชิ้น</span>
          <span><small>มูลค่าตามราคาขาย</small><b className="num">{bahtText(value)}</b></span>
          {owner && <span><small>มูลค่าตามทุน</small><b className="num">{bahtText(cost)}</b>{noCost ? <em className="sub" title="สินค้ามีของแต่ยังไม่มีต้นทุน — ใส่ได้ในหน้าแก้ไขสินค้าหรือจากใบสั่งซื้อ"> · ไม่มีทุน {noCost}</em> : null}</span>}
          {filtered && <span className="sub">ตามตัวกรอง</span>}
        </div>
      )}
      {untracked && <p className="sort-hint" role="note">สินค้าที่ยังไม่นับสต็อก (ขายได้ไม่จำกัด) — ใส่ตัวเลขในช่อง “คงเหลือ” หรือเลือกหลายรายการแล้ว “เริ่มนับสต็อก” เพื่อเริ่มนับ</p>}
      <BulkBar stock categories={cats.map((c) => ({ id: c.id, name: c.nameTh }))} />
      <div className="tbl-wrap">
        {rows.length ? (
          <table className="tbl prod-tbl stk-tbl" id="stockTbl">
            <thead>
              <tr>
                <th style={{ width: 36 }}><input type="checkbox" id="bulkAll" aria-label="เลือกทั้งหมดในหน้านี้" /></th>
                <th style={{ width: 64 }}>รูป</th>
                {th("name", "สินค้า")}
                {th("category", "หมวด")}
                {th("price", "ราคา", "r")}
                {th("stock", "คงเหลือ", "r")}
                {!untracked && <th className="r">มูลค่า</th>}
                {th("updated", "เคลื่อนไหวล่าสุด")}
                <th>สถานะ</th>
                <th className="r col-acts">การดำเนินการ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const img = mediaUrl(p.images[0], "sm");
                const m = p.stockMoves[0];
                const out = p.trackStock ? p.stock <= 0 : !p.inStock;
                return (
                  <tr key={p.id} data-id={p.id} className={p.isActive ? "" : "row-off"}>
                    <td className="pc-sel"><input type="checkbox" name="ids" value={p.id} form="bulkForm" aria-label={`เลือก ${p.sku}`} /></td>
                    <td className="pc-img">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {img ? <img className="pthumb" src={img} alt="" loading="lazy" /> : <span className="pthumb" />}
                    </td>
                    <td className="p-name">
                      <a className="row-link" href={p.trackStock ? `/admin/stock/${p.id}` : `/admin/products/${p.id}`}><b>{p.name}</b></a>
                      <div className="row-quick">
                        <span className="sub">{p.sku}{p.isActive ? "" : " · ปิดขาย"}</span>
                        <span className="rq-links">
                          <a className="rq rq-main" href={`/admin/stock/${p.id}`}>{p.trackStock ? "รับเข้า / นับ / ปรับ" : "เริ่มนับสต็อก"}</a>
                          <a className="rq" href={`/admin/products/${p.id}`}>แก้ไขสินค้า</a>
                          {p.isActive && <a className="rq" href={`/product/${p.slug}`} target="_blank" rel="noopener">ดูหน้าร้าน</a>}
                        </span>
                      </div>
                    </td>
                    <td className="sub p-cat" style={{ fontSize: 13 }}>{p.category.nameTh}{p.extraCats.length > 0 && <span className="pr-xcats" title={p.extraCats.map((c) => c.nameTh).join(", ")}>+ {p.extraCats.map((c) => c.nameTh).join(", ")}</span>}</td>
                    <td className="r num pc-price">
                      <InlineCell
                        id={p.id} field="price" action={quickField} label={`ราคาขาย ${p.sku}`} value={p.priceSatang ? String(p.priceSatang / 100) : ""} placeholder="0 = สอบถามราคา"
                        display={p.priceSatang ? bahtText(p.priceSatang) : <span className="chip warn">สอบถามราคา</span>}
                      />
                      {p.compareAtSatang ? <span className="sub"><s>{bahtText(p.compareAtSatang)}</s></span> : null}
                    </td>
                    <td className="r num pc-stock" data-l="คงเหลือ">
                      {p.trackStock ? (
                        <>
                          <InlineCell id={p.id} field="stock" action={quickField} label={`สต็อก ${p.sku}`} value={String(p.stock)} inputMode="numeric" className={p.stock <= 0 ? "l3-neg" : p.stock <= T ? "ic-warn" : ""} display={<b>{p.stock}</b>} hint="Enter = บันทึก (มีประวัติ)" />
                          {p.stock <= T && <span className={`chip ${p.stock <= 0 ? "bad" : "warn"}`}>{p.stock <= 0 ? "หมด" : "ใกล้หมด"}</span>}
                        </>
                      ) : (
                        <InlineCell id={p.id} field="stock" action={quickField} label={`สต็อก ${p.sku}`} value="" inputMode="numeric" placeholder="จำนวน" hint="ใส่ตัวเลข = เริ่มนับสต็อก" display={<span className="sub">ไม่นับ</span>} />
                      )}
                    </td>
                    {!untracked && (
                      <td className="r num sub pc-val">
                        {p.trackStock && p.stock > 0 ? bahtText(p.stock * p.priceSatang) : "—"}
                        {owner && p.trackStock && p.stock > 0 && p.costSatang ? <span className="sub" style={{ display: "block", fontSize: 11.5 }}>ทุน {bahtText(p.stock * p.costSatang)}</span> : null}
                      </td>
                    )}
                    <td className="sub pc-move" style={{ fontSize: 13 }}>
                      {m ? <>{STOCK_REASONS[m.reason as keyof typeof STOCK_REASONS] ?? m.reason} <b className={m.change < 0 ? "l3-neg" : "stk-pos"}>{m.change > 0 ? "+" : ""}{m.change}</b><span style={{ display: "block" }}>{fmt(m.createdAt)}</span></> : "—"}
                    </td>
                    <td className="pc-st">
                      <div className="st-cell">
                        <form action={toggleProduct}>
                          <input type="hidden" name="id" value={p.id} />
                          <button className={`sw${p.isActive ? " on" : ""}`} type="submit" role="switch" aria-checked={p.isActive} aria-label={`เปิดขายบนหน้าร้าน ${p.sku}`} data-tip={p.isActive ? "เปิดขายอยู่ — กดเพื่อปิดขาย" : "ปิดขายอยู่ — กดเพื่อเปิดขาย"}>
                            <span className="sw-knob" aria-hidden="true" />
                          </button>
                        </form>
                        <span className={`sw-lbl${p.isActive ? " on" : ""}`} aria-hidden="true">{p.isActive ? "เปิดขาย" : "ปิดขาย"}</span>
                        {out && !p.trackStock && <span className="chip bad">หมด</span>}
                      </div>
                    </td>
                    <td className="r pc-ac">
                      <RowActions
                        name={p.sku}
                        before={<Link className="ra ra-dup" href={`/admin/stock/${p.id}`} data-tip={p.trackStock ? "รับเข้า / นับ / ปรับสต็อก" : "เริ่มนับสต็อก"} aria-label={`ปรับสต็อก ${p.sku}`}>{Icons.stock}</Link>}
                        viewHref={`/admin/stock/${p.id}`}
                        viewNewTab={false}
                        viewTip="ประวัติสต็อก"
                        editHref={`/admin/products/${p.id}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <b>{tab === "low" ? "ไม่มีสินค้าใกล้หมด" : tab === "out" ? "ไม่มีสินค้าหมด" : tab === "untracked" ? "ทุกสินค้านับสต็อกแล้ว" : filtered ? "ไม่พบสินค้าตามตัวกรอง" : "ไม่พบสินค้าที่นับสต็อก"}</b>
            {tab === "low" ? "สต็อกทุกรายการสูงกว่าเกณฑ์" : tab === "all" && !filtered ? "เปิด \"นับสต็อก\" ได้ในหน้าแก้ไขสินค้า หรือแท็บ \"ยังไม่นับสต็อก\"" : "ลองเปลี่ยนคำค้นหรือหมวด"}
          </div>
        )}
      </div>
      <Pagination page={pg} pages={pages} total={total} shown={rows.length} per={per} perOptions={PER} href={(n, pp) => qs({ page: n > 1 ? String(n) : "", per: pp === 50 ? "" : String(pp) })} />
    </>
  );
}

async function Moves({ sp, qs, page, per }: { sp: Record<string, string | string[] | undefined>; per: number; qs: (p: Record<string, string>) => string; page: number }) {
  const q = one(sp.q).trim().slice(0, 80);
  const reason = isStockReason(one(sp.reason)) ? one(sp.reason) : "";
  const from = ymdRe.test(one(sp.from)) ? one(sp.from) : "";
  const to = ymdRe.test(one(sp.to)) ? one(sp.to) : "";
  const where: Prisma.StockMovementWhereInput = {
    ...(reason ? { reason } : {}),
    ...(q ? { OR: [{ ref: { contains: q, mode: "insensitive" } }, { product: { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] } }] } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: fromYmd(from) } : {}), ...(to ? { lt: new Date(fromYmd(to).getTime() + 864e5) } : {}) } } : {}),
  };
  const total = await prisma.stockMovement.count({ where });
  const pages = Math.max(1, Math.ceil(total / per));
  const pg = Math.min(page, pages);
  const rows = await prisma.stockMovement.findMany({
    where, orderBy: { createdAt: "desc" }, skip: (pg - 1) * per, take: per,
    include: { product: { select: { id: true, name: true, sku: true } }, admin: { select: { displayName: true } } },
  });
  return (
    <>
      <form className="toolbar2 stk-moves-f" action="/admin/stock">
        <input type="hidden" name="tab" value="moves" />
        <label className="search" style={{ flex: 1, minWidth: 220 }}>
          <span className="sr-only">ค้นหาประวัติ</span>
          <input id="mq" name="q" type="search" defaultValue={q} placeholder="ค้นหาสินค้า, รหัส, เลขที่อ้างอิง" />
        </label>
        <label className="sr-only" htmlFor="mr">ประเภท</label>
        <select id="mr" name="reason" defaultValue={reason} className="sel">
          <option value="">ทุกประเภท</option>
          {Object.entries(STOCK_REASONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <DateRangeFilter key={`${from}|${to}`} from={from} to={to} fromId="mf" toId="mt" />
        <button className="btn btn-outline btn-sm" type="submit">กรอง</button>
      </form>
      <div className="l3-panel">
        {rows.length ? <MoveTable rows={rows} showProduct /> : <div className="empty"><b>ยังไม่มีประวัติการเคลื่อนไหว</b>การขาย ยกเลิก รับของเข้า และนับสต็อกจะแสดงที่นี่</div>}
      </div>
      <Pagination page={pg} pages={pages} total={total} shown={rows.length} per={per} href={(n, pp) => qs({ page: n > 1 ? String(n) : "", per: pp === 50 ? "" : String(pp) })} />
    </>
  );
}
