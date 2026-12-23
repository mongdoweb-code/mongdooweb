// /admin/products/pairs — "ซื้อคู่กัน" ภาพรวม: ตัวเลขสรุป · ตั้งค่าทั้งร้าน (แหล่งคู่อัตโนมัติ, เตือนในตะกร้า, สินค้าหมวดเดียวกัน)
// · รายการสินค้า (โหมด, คู่ที่แสดงตอนนี้, ใส่ตะกร้าจากซื้อคู่กัน 30 วัน, คู่ที่ปักหมุดแต่หมด/ปิดขาย) → แก้ต่อสินค้าที่กล่อง "ซื้อคู่กัน"
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { htmlToText } from "@/lib/html";
import { mediaUrl } from "@/lib/media";
import {
  PAIR_MODE_LABEL, PAIR_SOURCES, PAIR_SOURCE_LABEL, RELATED_SORTS, RELATED_SORT_LABEL, buildPairs, parseProductPairs, type PairMode,
} from "@/lib/pairs";
import { getCoBought, getPairSettings, pairEventStats } from "@/lib/pairs-db";
import { prisma } from "@/lib/prisma";
import { getShopData } from "@/lib/storefront";
import "../pairs.css";
import { savePairSettings } from "./actions";

const TABS = [
  ["all", "ทั้งหมด"], ["auto", "อัตโนมัติ"], ["mix", "ผสม"], ["manual", "กำหนดเอง"], ["off", "ปิด"], ["none", "ไม่มีคู่"], ["issue", "ต้องตรวจ"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function PairsPage({ searchParams }: PageProps<"/admin/products/pairs">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = (TABS.some(([k]) => k === sp.tab) ? sp.tab : "all") as Tab;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const [settings, cobuy, { catalog }, rows, stats] = await Promise.all([
    getPairSettings(),
    getCoBought(),
    getShopData(),
    prisma.product.findMany({
      where: { isActive: true, isService: false, category: { isActive: true } },
      select: { id: true, slug: true, sku: true, name: true, images: true, pairs: true, isAccessory: true, includesPsu: true, lightColor: true, shortDescription: true, description: true, category: { select: { slug: true, nameTh: true } } },
      orderBy: { name: "asc" },
    }),
    pairEventStats(30),
  ]);
  // ปักหมุด/ซ่อน → slug + สถานะสินค้าที่ถูกปักหมุด (หมด/ปิดขาย = ต้องตรวจ)
  const cfgs = new Map(rows.map((r) => [r.id, parseProductPairs(r.pairs)]));
  const refIds = [...new Set([...cfgs.values()].flatMap((c) => [...c.pins.map((x) => x.id), ...c.hide]))];
  const refs = new Map(
    (refIds.length ? await prisma.product.findMany({ where: { id: { in: refIds } }, select: { id: true, slug: true, name: true } }) : []).map((r) => [r.id, r]),
  );
  const buyable = new Set(catalog.filter((x) => x.price > 0 && x.inStock).map((x) => x.id));
  const imgOf = new Map(catalog.map((x) => [x.id, x.img]));

  const list = rows.map((r) => {
    const cfg = cfgs.get(r.id)!;
    const pairs = buildPairs({
      product: { ...r, lightColor: r.lightColor.toLowerCase() },
      catalog,
      text: htmlToText(`${r.shortDescription ?? ""} ${r.description ?? ""}`),
      settings: { ...settings, on: true },
      cfg,
      pins: cfg.pins.flatMap((x) => (refs.has(x.id) ? [{ slug: refs.get(x.id)!.slug, note: x.note }] : [])),
      hide: cfg.hide.flatMap((id) => (refs.has(id) ? [refs.get(id)!.slug] : [])),
      cobuy: cobuy[r.slug] ?? [],
    });
    const broken = cfg.mode === "off" ? [] : cfg.pins.filter((x) => !refs.has(x.id) || !buyable.has(refs.get(x.id)!.slug));
    return { r, cfg, pairs, broken, adds: stats.byProduct.get(r.slug) ?? 0 };
  });
  const count = (t: Tab) =>
    list.filter((x) => (t === "all" ? true : t === "none" ? x.cfg.mode !== "off" && !x.pairs.length : t === "issue" ? x.broken.length > 0 : x.cfg.mode === t)).length;
  const shown = list
    .filter((x) => (tab === "all" ? true : tab === "none" ? x.cfg.mode !== "off" && !x.pairs.length : tab === "issue" ? x.broken.length > 0 : x.cfg.mode === tab))
    .filter((x) => !q || x.r.name.toLowerCase().includes(q.toLowerCase()) || x.r.sku.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.adds - a.adds || b.broken.length - a.broken.length);
  const withPairs = list.filter((x) => x.pairs.length).length;
  const realPairs = new Set(
    Object.entries(cobuy).flatMap(([a, row]) => row.filter(([, n]) => n >= settings.minCobuy).map(([b]) => (a < b ? `${a}|${b}` : `${b}|${a}`))),
  ).size;
  const issues = list.filter((x) => x.broken.length).length;
  const href = (t: Tab) => `/admin/products/pairs?${new URLSearchParams({ ...(t !== "all" ? { tab: t } : {}), ...(q ? { q } : {}) })}`;

  return (
    <main className="main" id="page-pairs">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/products">← สินค้าทั้งหมด</Link></p>
          <h1>ซื้อคู่กัน</h1>
          <p>ระบบเลือกอุปกรณ์ที่ใช้คู่กันให้อัตโนมัติ (หม้อแปลงตรงแรงดัน รีโมท ท่อหด) และเรียนรู้จากคำสั่งซื้อจริงว่าลูกค้าซื้ออะไรคู่กัน — อัปเดตเองทุกวัน ตัดสินค้าหมด/ปิดขายออกเอง · แก้รายสินค้าได้ที่กล่อง &quot;ซื้อคู่กัน&quot; ในหน้าแก้ไขสินค้า</p>
        </div>
      </div>
      {sp.saved === "1" && <div className="ok-box">บันทึกตั้งค่าซื้อคู่กันแล้ว — หน้าร้านเปลี่ยนทันที</div>}

      <div className="pv-kpis">
        <div className="pv-kpi" data-kpi="with"><span>สินค้าที่มีคู่แนะนำ</span><b>{withPairs} / {list.length}</b></div>
        <div className="pv-kpi g" data-kpi="adds"><span>ใส่ตะกร้าจาก &quot;ซื้อคู่กัน&quot; (30 วัน)</span><b>{stats.total.toLocaleString("th-TH")} ครั้ง</b></div>
        <div className="pv-kpi b" data-kpi="real"><span>คู่ที่ลูกค้าซื้อจริงบ่อย (≥ {settings.minCobuy} ครั้ง)</span><b>{realPairs} คู่</b></div>
        <div className="pv-kpi r" data-kpi="issue"><span>ต้องตรวจ (คู่ที่ปักหมุดหมด/ปิดขาย)</span><b>{issues} รายการ</b></div>
      </div>

      <form action={savePairSettings} className="box" id="pairSettings">
        <h3>ตั้งค่าทั้งร้าน</h3>
        <label className="chk-row"><input type="checkbox" name="on" defaultChecked={settings.on} data-pair-on /> เปิดใช้ &quot;ซื้อคู่กัน&quot; ในหน้าสินค้า</label>
        <div className="pv-set" style={{ marginTop: 12 }}>
          <div className="field"><label htmlFor="pTitle">หัวข้อ</label><input id="pTitle" name="title" defaultValue={settings.title} maxLength={40} /></div>
          <div className="field"><label htmlFor="pSub">ข้อความใต้หัวข้อ</label><input id="pSub" name="sub" defaultValue={settings.sub} maxLength={140} /></div>
          <div className="field">
            <label htmlFor="pMax">จำนวนสูงสุดต่อสินค้า</label>
            <select id="pMax" name="max" defaultValue={String(settings.max)}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} รายการ</option>)}</select>
          </div>
        </div>
        <div className="field">
          <span className="lbl">ระบบอัตโนมัติเลือกจาก</span>
          <div className="pv-src">
            {PAIR_SOURCES.map((k) => (
              <label key={k}><input type="checkbox" name={`src_${k}`} defaultChecked={settings.src[k]} /> {PAIR_SOURCE_LABEL[k]}</label>
            ))}
          </div>
          <p className="pv-sub">ไม่แน่ใจแรงดันไฟของโคม = ไม่แนะนำหม้อแปลง (แนะนำผิดอันตรายกว่าไม่แนะนำ) · ซื้อคู่กันจริงนับจากคำสั่งซื้อที่ชำระแล้วย้อนหลัง 1 ปี</p>
        </div>
        <div className="pv-set">
          <div className="field">
            <label htmlFor="pMin">นับเป็น &quot;ซื้อคู่กันจริง&quot; เมื่อซื้อพร้อมกันอย่างน้อย</label>
            <select id="pMin" name="minCobuy" defaultValue={String(settings.minCobuy)}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n} ครั้ง</option>)}</select>
          </div>
          <div className="field" style={{ gridColumn: "span 2" }}>
            <span className="lbl">ตะกร้า + หน้าชำระเงิน</span>
            <label className="chk-row"><input type="checkbox" name="warn" defaultChecked={settings.warn} /> เตือนเมื่อโคมที่ต้องใช้หม้อแปลงยังไม่มีหม้อแปลงแรงดันเดียวกันในตะกร้า (พร้อมปุ่ม + เพิ่ม)</label>
            <p className="pv-sub">เตือนเฉพาะไฟแรงดันต่ำที่ไม่มีหม้อแปลงในชุด · มีหม้อแปลงแรงดันเดียวกันในตะกร้าแล้ว = ไม่เตือน</p>
          </div>
        </div>
        <h3 style={{ marginTop: 18 }}>สินค้าในหมวดเดียวกัน (ท้ายหน้าสินค้า)</h3>
        <label className="chk-row"><input type="checkbox" name="rel_on" defaultChecked={settings.related.on} /> แสดง</label>
        <div className="pv-set" style={{ marginTop: 8 }}>
          <div className="field"><label htmlFor="rTitle">หัวข้อ</label><input id="rTitle" name="rel_title" defaultValue={settings.related.title} maxLength={40} /></div>
          <div className="field">
            <label htmlFor="rN">จำนวน</label>
            <select id="rN" name="rel_n" defaultValue={String(settings.related.n)}>{[2, 3, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{n} รายการ</option>)}</select>
          </div>
          <div className="field">
            <label htmlFor="rSort">เรียงตาม</label>
            <select id="rSort" name="rel_sort" defaultValue={settings.related.sort}>{RELATED_SORTS.map((k) => <option key={k} value={k}>{RELATED_SORT_LABEL[k]}</option>)}</select>
          </div>
        </div>
        <p className="pv-sub">ไม่ซ้ำกับ &quot;ซื้อคู่กัน&quot; · รวมสินค้าที่อยู่หลายหมวด (หมวดเพิ่มเติม) · ไม่แสดงสินค้าหมด</p>
        <p style={{ marginTop: 14 }}><button className="btn btn-primary" type="submit">บันทึกตั้งค่า</button></p>
      </form>

      <div className="box">
        <h3>รายการสินค้า</h3>
        <div className="tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <Link key={k} href={href(k)} className={`tab${tab === k ? " on" : ""}`} aria-current={tab === k ? "page" : undefined} data-pair-tab={k}>
              {label} <span className="cnt">{count(k)}</span>
            </Link>
          ))}
        </div>
        <form className="toolbar2" method="get" style={{ margin: "10px 0" }}>
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
          <input type="search" name="q" defaultValue={q} placeholder="ค้นหาชื่อ/รหัสสินค้า" aria-label="ค้นหาสินค้า" />
          <button className="btn btn-outline" type="submit">ค้นหา</button>
        </form>
        <div className="tbl-wrap">
          <table className="tbl" id="pairTbl">
            <thead><tr><th>สินค้า</th><th>โหมด</th><th>คู่ที่แสดงตอนนี้</th><th>ใส่ตะกร้า 30 วัน</th><th></th></tr></thead>
            <tbody>
              {shown.slice(0, 300).map(({ r, cfg, pairs, broken, adds }) => (
                <tr key={r.id} data-pair-row={r.slug}>
                  <td>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.images[0] ? <img className="pr-th" src={mediaUrl(r.images[0], "sm")!} alt="" width={40} height={40} loading="lazy" /> : <span className="pr-th" />}
                      <span><b>{r.name}</b><br /><small className="muted">{r.sku} · {r.category.nameTh}</small></span>
                    </div>
                  </td>
                  <td><span className={`pv-pill m-${cfg.mode}`} data-pair-mode-pill={cfg.mode}>{PAIR_MODE_LABEL[cfg.mode as PairMode]}</span></td>
                  <td>
                    {cfg.mode === "off" ? <span className="muted">—</span> : pairs.length ? (
                      <span className="pv-mini" title={pairs.map((x) => x.item.name).join("\n")}>
                        {pairs.map((x) => {
                          const img = imgOf.get(x.item.id);
                          // eslint-disable-next-line @next/next/no-img-element
                          return img ? <img key={x.item.id} src={img} alt={x.item.name} width={28} height={28} loading="lazy" /> : <span key={x.item.id} className="ph" title={x.item.name} />;
                        })}
                      </span>
                    ) : <span className="muted">ไม่มีคู่</span>}
                    {broken.length > 0 && <div><span className="pv-pill warn" data-pair-issue>{broken.length} รายการหมด/ปิดขาย</span></div>}
                  </td>
                  <td>{adds || <span className="muted">–</span>}</td>
                  <td><Link className="btn btn-outline btn-sm" href={`/admin/products/${r.id}#sec-pairs`}>{pairs.length || cfg.mode !== "auto" ? "แก้ไข" : "เพิ่มคู่"}</Link></td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={5} className="muted">ไม่มีสินค้าในแท็บนี้</td></tr>}
            </tbody>
          </table>
        </div>
        {shown.length > 300 && <p className="pv-sub">แสดง 300 จาก {shown.length} รายการ — ค้นหาเพื่อกรองให้แคบลง</p>}
      </div>
    </main>
  );
}
