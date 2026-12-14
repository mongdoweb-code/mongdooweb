// /admin/customers — ลูกค้า: ค้นหา (ชื่อ/รหัส/เบอร์/เลขผู้เสียภาษี/แท็ก), ยอดค้างชำระ, จำนวนเอกสาร
// หน้าตา (2026-12-03): หัวส้ม + การ์ดสถิติ 4 ใบ (ลูกค้าทั้งร้าน) + ปุ่มกลุ่มอัตโนมัติ (customer-groups.ts) + แถวมีรูปย่อ/ป้ายกลุ่ม/แถบยอดซื้อ
// รอบ 3 (A23): กลุ่มลูกค้า — แท็ก, ยอดซื้อรวม, ซื้อล่าสุด, ตัวกรอง (แท็ก/ยอดซื้อ/วันที่ซื้อล่าสุด/มีเลขผู้เสียภาษี) + ส่งออกสำหรับบรอดแคสต์
import Link from "next/link";
import { DateRange } from "../../_components/DateRange";
import { Pagination, readPer } from "../../_components/Pagination";
import { Icons, RowActions } from "../../_components/RowActions";
import { deleteCustomer } from "./actions";
import { requireAdmin } from "@/lib/auth";
import { allTags, parseSegment, segmentActive, segmentCustomers, segmentQuery } from "@/lib/customer-segments";
import { money } from "@/lib/doc-calc";
import { customerPhones, formatPhoneEntry } from "@/lib/phones";
import { agoText, CUSTOMER_GROUPS, daysAgo, groupsOf, inGroup, initialOf, toneOf, type GroupKey } from "@/lib/customer-groups";
import "../../lot12.css";
import "./customers.css";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const day = (d: Date | null) => (d ? d.toLocaleDateString("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }) : "—");

const MONTH_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** วันที่ 1 ของเดือนนี้/เดือนก่อน ตามเวลาไทย */
function monthStarts(now = new Date()) {
  const b = new Date(now.getTime() + 7 * 36e5);
  const y = b.getUTCFullYear(), m = b.getUTCMonth();
  const at = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1) - 7 * 36e5);
  return { cur: at(y, m), prev: at(y, m - 1), label: MONTH_TH[m] };
}
/** เวลาปัจจุบัน (หน้านี้ dynamic อยู่แล้ว — อ่านคุกกี้ใน requireAdmin) */
const clockNow = () => Date.now();
const KIND_TABS = [["", "ทั้งหมด"], ["COMPANY", "นิติบุคคล"], ["PERSON", "บุคคลธรรมดา"]] as const;
const GROUP_ICON: Record<GroupKey, string> = { vip: "👑", regular: "🔁", new: "✨", sleep: "💤", owe: "⏰" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const owner = (await requireAdmin()).role === "OWNER";
  const sp = await searchParams;
  const PER = readPer(sp.per, 30);
  const f = parseSegment(sp);
  // base = ตามคำค้น/ตัวกรองเพิ่มเติม (ยังไม่แยกประเภท/กลุ่ม) → นับแท็บ + ปุ่มกลุ่ม
  const noFilter = !f.q && !segmentActive(f);
  const [base, tags] = await Promise.all([segmentCustomers({ ...f, kind: "", group: "" }), allTags()]);
  const everyone = noFilter ? base : await segmentCustomers({ ...f, q: "", kind: "", group: "", tag: "", taxId: "", minSpend: "", maxSpend: "", lastFrom: "", lastTo: "" });
  const now = clockNow();
  const kindCount = (k: string) => (k ? base.filter((c) => c.kind === k).length : base.length);
  const byKind = f.kind ? base.filter((c) => c.kind === f.kind) : base;
  const groupCount = (g: GroupKey) => byKind.filter((c) => inGroup(c, g, now)).length;
  const list = f.group ? byKind.filter((c) => inGroup(c, f.group, now)) : byKind;
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / PER));
  const page = Math.min(pages, Math.max(1, Number(one(sp.page)) || 1));
  const rows = list.slice((page - 1) * PER, page * PER);
  const qs = (patch: Record<string, string>) => `/admin/customers${segmentQuery(f, { per: PER === 30 ? "" : String(PER), ...patch })}`;
  const spendSum = list.reduce((s, c) => s + c.stats.spendSatang, 0);
  const maxSpend = Math.max(1, ...byKind.map((c) => c.stats.spendSatang));
  const seg = segmentActive(f);

  // การ์ดสถิติ = ลูกค้าทั้งร้าน (ไม่ขึ้นกับตัวกรอง)
  const ms = monthStarts();
  const allSpend = everyone.reduce((s, c) => s + c.stats.spendSatang, 0);
  const buyers = everyone.filter((c) => c.stats.spendSatang > 0).length;
  const newCur = everyone.filter((c) => c.createdAt >= ms.cur).length;
  const newPrev = everyone.filter((c) => c.createdAt >= ms.prev && c.createdAt < ms.cur).length;
  const owers = everyone.filter((c) => c.stats.oweSatang > 0);
  const oweSum = owers.reduce((s, c) => s + c.stats.oweSatang, 0);
  const overdue = owers.filter((c) => c.stats.overdue).length;
  const companies = everyone.filter((c) => c.kind === "COMPANY").length;
  const diff = newCur - newPrev;

  return (
    <main className="main cux" id="page-customers">
      <header className="cux-hero">
        <div className="cux-hero-t">
          <h1>ลูกค้า</h1>
          <p>ข้อมูลลูกค้าสำหรับใบเสนอราคา ใบแจ้งหนี้ และใบเสร็จ · {seg || f.q || f.kind || f.group ? "ตามตัวกรอง" : "ทั้งหมด"} <span id="cuTotal">{total}</span> ราย · ยอดซื้อรวม ฿{money(spendSum)}</p>
        </div>
        <div className="head-actions cux-acts">
          <a className="btn cux-btn" href={`/admin/customers/export.csv${segmentQuery(f, { sort: "" })}`} download>ส่งออก CSV</a>
          <a className="btn cux-btn" href={`/admin/customers/broadcast.csv${segmentQuery(f, { sort: "" })}`} download id="cuBroadcast">ส่งออกสำหรับบรอดแคสต์</a>
          <Link className="btn cux-btn cux-btn-main" href="/admin/customers/new">+ เพิ่มลูกค้า</Link>
        </div>
      </header>

      <div className="cux-kpis" data-cu-kpis>
        <Link className="cux-kpi k-all" href="/admin/customers" data-kpi="all">
          <i aria-hidden="true">👥</i>
          <div><span>ลูกค้าทั้งหมด</span><b>{everyone.length.toLocaleString("th-TH")} ราย</b><small>นิติบุคคล {companies} · บุคคล {everyone.length - companies}</small></div>
        </Link>
        <Link className="cux-kpi k-new" href={qs({ group: "new", page: "" })} data-kpi="new">
          <i aria-hidden="true">✨</i>
          <div><span>ลูกค้าใหม่เดือนนี้ ({ms.label})</span><b>{newCur} ราย</b>
            <small className={diff > 0 ? "up" : diff < 0 ? "down" : ""}>{diff > 0 ? `▲ ${diff}` : diff < 0 ? `▼ ${-diff}` : "เท่ากับ"} จากเดือนก่อน ({newPrev})</small></div>
        </Link>
        <div className="cux-kpi k-sum" data-kpi="spend">
          <i aria-hidden="true">💰</i>
          <div><span>ยอดซื้อรวม (ลูกค้าทั้งหมด)</span><b>฿{money(allSpend)}</b><small>{buyers ? `เฉลี่ย ฿${money(Math.round(allSpend / buyers))} / รายที่ซื้อ` : "ยังไม่มียอดซื้อ"}</small></div>
        </div>
        <Link className={`cux-kpi k-owe${oweSum ? " hot" : ""}`} href={qs({ group: "owe", page: "" })} data-kpi="owe">
          <i aria-hidden="true">⏰</i>
          <div><span>ค้างชำระ</span><b>฿{money(oweSum)}</b><small>{owers.length ? `${owers.length} ราย${overdue ? ` · เกินกำหนด ${overdue}` : ""}` : "ไม่มีค้างชำระ"}</small></div>
        </Link>
      </div>

      <nav className="cux-segs" aria-label="กลุ่มลูกค้า" data-cu-groups>
        <Link className={`cux-seg${!f.group ? " on" : ""}`} href={qs({ group: "", page: "" })} aria-current={!f.group ? "page" : undefined} data-group="">
          <i aria-hidden="true">👥</i><span><b>ทั้งหมด</b><small>{byKind.length} ราย</small></span>
        </Link>
        {CUSTOMER_GROUPS.map((g) => (
          <Link key={g.key} className={`cux-seg g-${g.key}${f.group === g.key ? " on" : ""}`} href={qs({ group: f.group === g.key ? "" : g.key, page: "" })} aria-current={f.group === g.key ? "page" : undefined} data-group={g.key} title={g.hint}>
            <i aria-hidden="true">{GROUP_ICON[g.key]}</i><span><b>{g.label}</b><small>{g.hint} · <em>{groupCount(g.key)}</em> ราย</small></span>
          </Link>
        ))}
      </nav>

      {sp.deleted === "1" && <div className="login-info" role="status" style={{ marginBottom: 12 }}>ลบลูกค้าแล้ว</div>}
      <section className="panel cux-panel">
        <div className="toolbar">
          <div className="tabs" role="tablist">
            {KIND_TABS.map(([k, l]) => (
              <Link key={k} className={`tab ${f.kind === k ? "on" : ""}`} role="tab" aria-selected={f.kind === k} href={qs({ kind: k, page: "" })}>{l}<em>{kindCount(k)}</em></Link>
            ))}
          </div>
          <form className="search" action="/admin/customers" role="search">
            {Object.entries({ ...f, q: "" }).filter(([, v]) => v && v !== "code").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <label className="sr-only" htmlFor="cq">ค้นหาลูกค้า</label>
            <input id="cq" name="q" type="search" defaultValue={f.q} placeholder="ชื่อ, รหัส, เบอร์โทร, เลขผู้เสียภาษี, แท็ก, โน้ต" />
          </form>
        </div>
        <details className="seg-box" open={seg}>
          <summary>กลุ่มลูกค้า / ตัวกรองเพิ่มเติม{seg ? " (กำลังกรอง)" : ""}</summary>
          <form className="seg-form cux-seg-form" action="/admin/customers" id="segForm">
            {f.q && <input type="hidden" name="q" value={f.q} />}
            {f.kind && <input type="hidden" name="kind" value={f.kind} />}
            {f.group && <input type="hidden" name="group" value={f.group} />}
            <div className="field">
              <label htmlFor="sgTag">แท็ก</label>
              <select id="sgTag" name="tag" defaultValue={f.tag}>
                <option value="">ทุกแท็ก</option>
                {tags.map((t) => <option key={t.tag} value={t.tag}>{t.tag} ({t.n})</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="sgMin">ยอดซื้อรวมตั้งแต่ (บาท)</label><input id="sgMin" name="minSpend" inputMode="decimal" defaultValue={f.minSpend} /></div>
            <div className="field"><label htmlFor="sgMax">ถึง (บาท)</label><input id="sgMax" name="maxSpend" inputMode="decimal" defaultValue={f.maxSpend} /></div>
            <div className="field seg-dates"><span className="seg-lbl">ซื้อล่าสุด</span><DateRange key={`${f.lastFrom}|${f.lastTo}`} from={f.lastFrom} to={f.lastTo} fromId="sgFrom" toId="sgTo" fromName="lastFrom" toName="lastTo" auto={false} /></div>
            <div className="field">
              <label htmlFor="sgTax">เลขผู้เสียภาษี</label>
              <select id="sgTax" name="taxId" defaultValue={f.taxId}><option value="">ทั้งหมด</option><option value="yes">มีเลขผู้เสียภาษี</option><option value="no">ไม่มี</option></select>
            </div>
            <div className="field">
              <label htmlFor="sgSort">เรียงตาม</label>
              <select id="sgSort" name="sort" defaultValue={f.sort}><option value="code">รหัสลูกค้า (ใหม่ก่อน)</option><option value="spend">ยอดซื้อรวมมากสุด</option><option value="last">ซื้อล่าสุด</option></select>
            </div>
            <div className="seg-acts">
              <button className="btn btn-primary seg-go" type="submit">กรอง</button>
              {seg && <Link className="link" href={`/admin/customers${segmentQuery({ ...f, tag: "", taxId: "", minSpend: "", maxSpend: "", lastFrom: "", lastTo: "" })}`}>ล้างตัวกรอง</Link>}
            </div>
          </form>
          {tags.length > 0 && (
            <div className="seg-tags" aria-label="แท็กที่ใช้บ่อย">
              {tags.slice(0, 20).map((t) => <Link key={t.tag} className={`tag-chip${f.tag === t.tag ? " on" : ""}`} href={qs({ tag: f.tag === t.tag ? "" : t.tag, page: "" })}>{t.tag} <small>{t.n}</small></Link>)}
            </div>
          )}
        </details>
        <div className="cux-scroll">
        <table className="tbl cux-tbl" id="cuTable">
          <thead><tr><th>ลูกค้า</th><th>กลุ่ม</th><th>ติดต่อ</th><th>ยอดซื้อรวม</th><th>ซื้อล่าสุด</th><th className="r">ค้างชำระ</th><th className="r col-acts">การดำเนินการ</th></tr></thead>
          <tbody>
            {rows.map((c) => {
              const o = c.stats.oweSatang;
              const gs = groupsOf(c, now).filter((g) => g !== "owe");
              const ago = daysAgo(c.stats.lastAt, now);
              const times = c.stats.orders + c.stats.receipts;
              return (
                <tr key={c.id} data-code={c.code} data-groups={groupsOf(c, now).join(" ")}>
                  <td>
                    <div className="cux-who">
                      <span className={`cux-av t${toneOf(c.id)}`} aria-hidden="true">{initialOf(c.name)}</span>
                      <div>
                        <Link className="row-link" href={`/admin/customers/${c.id}`}><b>{c.name}</b></Link>
                        <span className="sub"><span className="num cu-code">{c.code} · </span><span className={`cux-kind ${c.kind === "COMPANY" ? "co" : "pe"}`}>{c.kind === "COMPANY" ? "นิติบุคคล" : "บุคคล"}</span>{c.kind === "COMPANY" ? ` ${c.branch ?? "สำนักงานใหญ่"}` : ""}{c.taxId ? ` · ${c.taxId}` : ""}</span>
                        {c.note && <span className="dl-note cux-note" data-cu-list-note title={`โน้ตภายในร้าน (ลูกค้าไม่เห็น): ${c.note}`}>📝 {c.note.replace(/\s+/g, " ")}</span>}
                        {c.marketingOptOut && <span className="dst dst-bad cu-optout" title="คัดค้านการตลาด (PDPA) — ไม่อยู่ในไฟล์บรอดแคสต์">ไม่รับข่าวสาร</span>}
                        {c.tags.length > 0 && <span className="cu-tags">{c.tags.map((t) => <span key={t} className="tag-chip sm">{t}</span>)}</span>}
                      </div>
                    </div>
                  </td>
                  <td className="cux-gcell">{gs.length ? gs.map((g) => <span key={g} className={`cux-g g-${g}`}>{GROUP_ICON[g]} {CUSTOMER_GROUPS.find((x) => x.key === g)!.short}</span>) : <span className="sub">—</span>}</td>
                  <td className="sub" style={{ fontSize: 13.5 }}>{customerPhones(c).map(formatPhoneEntry).join(", ") || "—"}{c.province ? ` · ${c.province}` : ""}</td>
                  <td className="num cu-spend">
                    {c.stats.spendSatang ? <b>฿{money(c.stats.spendSatang)}</b> : <span className="sub">—</span>}
                    {c.stats.spendSatang > 0 && <span className="cux-bar" aria-hidden="true"><i style={{ width: `${Math.max(3, Math.round((c.stats.spendSatang / maxSpend) * 100))}%` }} /></span>}
                    <span className="sub">{times ? `${times} ครั้ง` : `เอกสาร ${c._count.documents}`}</span>
                  </td>
                  <td className="cux-lastc">{c.stats.lastAt ? <>{day(c.stats.lastAt)}<span className="sub cux-ago">{agoText(ago)}</span></> : <span className="sub">—</span>}</td>
                  <td className="r num">{o > 0 ? <><b className="owe">฿{money(o)}</b>{c.stats.overdue && <span className="cux-late">เกินกำหนด</span>}</> : <span className="sub">—</span>}</td>
                  <td className="r">
                    <RowActions
                      name={`${c.code} ${c.name}`}
                      before={<Link className="ra ra-dup" href={`/admin/docs/QUOTATION/new/edit?customer=${c.id}`} data-tip="สร้างใบเสนอราคา" aria-label={`สร้างใบเสนอราคาให้ ${c.name}`}>{Icons.plusDoc}</Link>}
                      viewHref={`/admin/customers/${c.id}`}
                      viewNewTab={false}
                      viewTip="ดูข้อมูลลูกค้า"
                      editHref={`/admin/customers/${c.id}#edit`}
                      del={{
                        action: deleteCustomer, id: c.id, title: "ลบลูกค้านี้?", body: `${c.code} ${c.name} — ลบถาวร`, label: "ลบลูกค้า",
                        disabled: !owner ? "ลบได้เฉพาะเจ้าของร้าน" : c._count.documents || c.stats.orders ? "มีเอกสาร/คำสั่งซื้อแล้ว — ลบไม่ได้ (ใช้รวมลูกค้าซ้ำแทน)" : undefined,
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        {!rows.length && <div className="empty"><b>{f.q || seg || f.group || f.kind ? "ไม่พบลูกค้าตามตัวกรอง" : "ยังไม่มีลูกค้า"}</b><Link className="link" href="/admin/customers/new">เพิ่มลูกค้า</Link></div>}
        <Pagination page={page} pages={pages} total={total} shown={rows.length} per={PER} unit="ราย" href={(n, pp) => qs({ page: n > 1 ? String(n) : "", per: pp === 30 ? "" : String(pp) })} />
      </section>
    </main>
  );
}
