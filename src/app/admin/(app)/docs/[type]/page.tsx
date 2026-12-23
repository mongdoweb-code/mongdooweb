// /admin/docs/QUOTATION|INVOICE|RECEIPT|CREDIT_NOTE — รายการเอกสารขาย: KPI, แท็บสถานะ, ค้นหา, ช่วงวันที่, แบ่งหน้า, ส่งออก CSV
import { Fragment } from "react";
import Link from "@/app/admin/_components/AdminLink";
import { ConfirmSubmit } from "../../../_components/AdminClient";
import { Icons } from "../../../_components/RowActions";
import { deleteDraft, duplicateDoc, reviseQuote, toggleDocPin } from "../actions";
import { VoidIcon } from "../DocForms";
import { Pagination } from "../../../_components/Pagination";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { docDate, docDateTime, fromYmd, money, ymdBkk } from "@/lib/doc-calc";
import { DOC_META, DOC_ST, DOC_TABS } from "@/lib/doc-render";
import { cookies } from "next/headers";
import { DOC_VOID_COOKIE, NOT_VOID, docFilterChips, docTotals, hidesVoid, listDocs, parseDocFilter } from "@/lib/doc-list";
import { sumView } from "../DocTotals";
import { QuickRanges, SumCard, SumRows } from "../../../_components/SumTotals";
import "../../../_components/doc-status.css";
import { change, matchQuick, prevSpan, quickSpan } from "@/lib/date-ranges";
import { VoidSetLink, VoidToggle } from "../VoidToggle";
import { copyBlock, isDocType, quoteEditBlock, statusOf, statusWhere, todayYmd, ymdOf } from "@/lib/docs";
import { prisma } from "@/lib/prisma";
import { WORK_FILTERS, workWhere } from "@/lib/doc-work";
import { WorkIcon as WorkTagIcon, WorkTag } from "../WorkTag";
import { workNoteSuggestions } from "../work-data";
import { DateRange } from "../../../_components/DateRange";

export default async function DocsListPage({ params, searchParams }: PageProps<"/admin/docs/[type]">) {
  await requireAdmin();
  const [{ type }, sp] = await Promise.all([params, searchParams]);
  if (!isDocType(type)) notFound();
  const f = parseDocFilter(type, sp, (await cookies()).get(DOC_VOID_COOKIE)?.value);
  const meta = DOC_META[type];
  const today = todayYmd();
  const monthStart = fromYmd(today.slice(0, 8) + "01");
  const [{ rows, total, page, pages }, totals] = await Promise.all([listDocs(type, f), docTotals(type, f)]);
  const era = (await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { dateEra: true } }))?.dateEra ?? "AD";
  // แท็กคำที่ใช้บ่อยในหมายเหตุสถานะงาน (คำนวณครั้งเดียวต่อหน้า)
  const noteTags = await workNoteSuggestions(type);

  // KPI
  const sum = (w: Parameters<typeof prisma.salesDocument.aggregate>[0]["where"]) =>
    prisma.salesDocument.aggregate({ where: { type, ...w }, _count: { _all: true }, _sum: { grandSatang: true, paidSatang: true } });
  // แท็บ "ทั้งหมด" ตอนซ่อนใบที่ยกเลิก นับเฉพาะที่เห็น · ตัวเลขแท็บ "ยกเลิก" = จำนวนที่ถูกซ่อน
  const counts = await Promise.all(DOC_TABS[type].map(([k]) => prisma.salesDocument.count({ where: { AND: [{ type }, statusWhere(k), ...(k === "all" && !f.showVoid ? [NOT_VOID] : [])] } })));
  const voidCount = counts[DOC_TABS[type].findIndex(([k]) => k === "void")] ?? 0;
  const hiding = hidesVoid(f);
  // สถานะงาน: นับในแท็บสถานะเอกสารที่เลือกอยู่ (ไม่สนตัวกรองงานเอง) — ตัวเลขบนปุ่มตรงกับผลที่จะเห็นเมื่อกด
  const workCounts = await Promise.all(WORK_FILTERS.map(([k]) => prisma.salesDocument.count({ where: { AND: [{ type }, statusWhere(f.tab), ...(hiding ? [NOT_VOID] : []), workWhere(k)] } })));
  let kpis: { label: string; value: string; sub: string; tab?: string; hot?: boolean }[] = [];
  if (type === "QUOTATION") {
    // อัตราปิดการขาย 90 วัน = ตอบรับ ÷ ใบที่ออก (ไม่นับยกเลิก/ฉบับร่าง) ในช่วงนั้น
    const d90 = new Date(fromYmd(today).getTime() - 90 * 864e5);
    const [follow, open, expiring, exp, won, issued90] = await Promise.all([
      sum(statusWhere("follow")), sum(statusWhere("open")), sum(statusWhere("expiring")), sum(statusWhere("expired")),
      sum({ status: "ACCEPTED", issueDate: { gte: d90 } }), sum({ status: { in: ["ISSUED", "ACCEPTED", "REJECTED"] }, issueDate: { gte: d90 } }),
    ]);
    const n90 = issued90._count._all, w90 = won._count._all;
    kpis = [
      { label: "ต้องติดตามวันนี้", value: String(follow._count._all), sub: follow._count._all ? `มูลค่า ฿${money(follow._sum.grandSatang ?? 0)}` : "ไม่มีนัดค้าง", tab: "follow", hot: follow._count._all > 0 },
      { label: "รอตอบรับ", value: String(open._count._all), sub: `มูลค่า ฿${money(open._sum.grandSatang ?? 0)}`, tab: "open" },
      { label: "ใกล้หมดอายุ (7 วัน)", value: String(expiring._count._all), sub: expiring._count._all ? `฿${money(expiring._sum.grandSatang ?? 0)} · รีบติดตาม` : "—", tab: "expiring", hot: expiring._count._all > 0 },
      { label: "อัตราปิดการขาย (90 วัน)", value: n90 ? `${Math.round((w90 / n90) * 100)}%` : "—", sub: `ได้งาน ${w90} จาก ${n90} ใบ · ฿${money(won._sum.grandSatang ?? 0)}`, tab: "accepted" },
      { label: "หมดอายุ (ยังไม่ตอบ)", value: String(exp._count._all), sub: "สร้างฉบับแก้ไขเพื่อเสนอใหม่", tab: "expired" },
    ];
  } else if (type === "INVOICE") {
    const [owe, over, draft, paidMonth] = await Promise.all([
      sum({ status: { in: ["ISSUED", "PARTIAL"] } }), sum(statusWhere("overdue")), sum({ status: "DRAFT" }),
      prisma.docPayment.aggregate({ where: { voided: false, paidAt: { gte: monthStart } }, _sum: { amountSatang: true }, _count: { _all: true } }),
    ]);
    const outstanding = (a: typeof owe) => (a._sum.grandSatang ?? 0) - (a._sum.paidSatang ?? 0);
    kpis = [
      { label: "ยอดค้างชำระ", value: `฿${money(outstanding(owe))}`, sub: `${owe._count._all} ใบ`, tab: "unpaid" },
      { label: "เกินกำหนด", value: String(over._count._all), sub: `฿${money(outstanding(over))}`, tab: "overdue", hot: over._count._all > 0 },
      { label: "รับชำระเดือนนี้", value: `฿${money(paidMonth._sum.amountSatang ?? 0)}`, sub: `${paidMonth._count._all} รายการ` },
      { label: "ฉบับร่าง", value: String(draft._count._all), sub: "ยังไม่ออกเลขที่", tab: "draft" },
    ];
  } else if (type === "DELIVERY") {
    const [month, pending, done, draft] = await Promise.all([
      sum({ status: { in: ["ISSUED", "ACCEPTED"] }, issueDate: { gte: monthStart } }), sum({ status: "ISSUED" }), sum({ status: "ACCEPTED" }), sum({ status: "DRAFT" }),
    ]);
    kpis = [
      { label: "ส่งของเดือนนี้", value: String(month._count._all), sub: "ใบส่งของที่ออกแล้ว" },
      { label: "รอเซ็นรับ", value: String(pending._count._all), sub: "ตามเอกสารเซ็นรับคืนจากลูกค้า", tab: "shipping", hot: pending._count._all > 0 },
      { label: "ส่งมอบแล้ว", value: String(done._count._all), sub: "ลูกค้าเซ็นรับแล้ว", tab: "delivered" },
      { label: "ฉบับร่าง", value: String(draft._count._all), sub: "ยังไม่ออกเลขที่", tab: "draft" },
    ];
  } else {
    const [month, all, voids, draft] = await Promise.all([sum({ status: "ISSUED", issueDate: { gte: monthStart } }), sum({ status: "ISSUED" }), sum({ status: "VOID" }), sum({ status: "DRAFT" })]);
    kpis = [
      { label: "ออกเดือนนี้", value: String(month._count._all), sub: `฿${money(month._sum.grandSatang ?? 0)}`, tab: "issued" },
      { label: type === "CREDIT_NOTE" ? "ใบลดหนี้ทั้งหมด" : "ใบเสร็จทั้งหมด", value: String(all._count._all), sub: `฿${money(all._sum.grandSatang ?? 0)}` },
      { label: "ยกเลิก", value: String(voids._count._all), sub: "เลขที่ยังเก็บไว้", tab: "void" },
      { label: "ฉบับร่าง", value: String(draft._count._all), sub: "ยังไม่ออกเลขที่", tab: "draft" },
    ];
  }

  // ยอดรวมตามตัวกรอง (การ์ดมุมขวาบน + แถวท้ายตาราง) · ช่วงเวลาด่วน · เทียบช่วงก่อนหน้า (เมื่อเลือกช่วงวันที่ครบ)
  const quick = f.from && f.to ? matchQuick(f.from, f.to, today, f.rq) : null;
  const rangeKey = quick ?? (f.from || f.to ? "custom" : "all");
  const prev = f.from && f.to ? prevSpan({ from: f.from, to: f.to }, today, f.rq) : null;
  const prevTot = prev ? await docTotals(type, { ...f, from: prev.from, to: prev.to }) : null;
  const chips = docFilterChips(type, f, today, era);
  const sv = sumView(type, totals, chips, f.work, !!f.q, prev && prevTot ? change(totals.grand, prevTot.grand, prev.label) : null); // คำค้นอยู่ท้าย chips เสมอ
  const live = rows.filter((d) => f.tab === "void" || d.status !== "VOID");
  const liveSum = live.reduce((a, d) => a + d.grandSatang, 0);
  const pageSum = pages > 1 ? { count: live.length, amount: `${type === "CREDIT_NOTE" && f.tab !== "void" && liveSum > 0 ? "−" : ""}${money(liveSum)}`, note: f.tab === "void" ? "" : "ไม่รวมใบที่ยกเลิก" } : null;

  const qs = (patch: Record<string, string | number>) => {
    const v = new URLSearchParams(Object.entries({ tab: f.tab === "all" ? "" : f.tab, work: f.work, q: f.q, from: f.from, to: f.to, rq: quick ?? "", per: f.per === 20 ? "" : f.per, page: "", ...patch }).map(([k, x]) => [k, String(x)]).filter(([, x]) => x));
    const s = v.toString();
    return s ? `?${s}` : "";
  };
  const base = `/admin/docs/${type}`;
  const flash = sp.deleted === "1" ? "ลบฉบับร่างแล้ว" : "";

  return (
    <main className="main">
      <div className="page-head">
        <div>
          <h1>{meta.th}</h1>
          <p>{type === "QUOTATION" ? "เสนอราคา → ลูกค้าตอบรับ → แปลงเป็นใบแจ้งหนี้ได้ทันที" : type === "INVOICE" ? "วางบิล + QR พร้อมเพย์ตามยอดค้าง · บันทึกรับชำระแล้วออกใบเสร็จให้อัตโนมัติ" : type === "CREDIT_NOTE" ? "คืนสินค้า / ลดราคาหลังขาย / คืนเงิน — ออกจากหน้าใบเสร็จรับเงินเดิม (ปุ่ม “ออกใบลดหนี้ / คืนเงิน”) · รับสินค้าคืนเข้าสต็อกได้" : type === "DELIVERY" ? "ส่งมอบสินค้าพร้อมช่องให้ลูกค้าเซ็นรับ (ไม่พิมพ์ราคา) · สร้างจากใบเสนอราคา/ใบแจ้งหนี้/ใบเสร็จ (ปุ่ม “สร้างใบส่งของ”) หรือสร้างเอง" : "ใบเสร็จออกอัตโนมัติเมื่อบันทึกรับชำระ หรือออกจากคำสั่งซื้อหน้าเว็บ"}</p>
        </div>
        <div className="head-actions">
          <a className="btn btn-outline" href={`/admin/docs.csv${qs({ type, void: f.showVoid ? "show" : "hide" })}`}>ส่งออก CSV</a>
          {type === "CREDIT_NOTE" ? (
            <Link className="btn btn-primary" href="/admin/docs/RECEIPT?tab=issued">+ เลือกใบเสร็จที่จะลดหนี้</Link>
          ) : (
            <Link className="btn btn-primary" href={`${base}/new/edit`}>+ สร้าง{meta.th.split(" /")[0]}</Link>
          )}
        </div>
      </div>
      {flash && <div className="login-info" role="status" style={{ marginBottom: 12 }}>{flash}</div>}
      {typeof sp.err === "string" && <div className="login-err" role="alert" style={{ marginBottom: 12 }}>{sp.err.slice(0, 200)}</div>}

      <div className="kpis has-sum" style={{ "--kn": kpis.length } as React.CSSProperties}>
        {kpis.map((k) =>
          k.tab ? (
            <Link key={k.label} className={`kpi ${k.hot ? "hot" : ""}`} title={k.sub} href={`${base}${qs({ tab: k.tab })}`}><span>{k.label}</span><b className="num">{k.value}</b><small>{k.sub}</small></Link>
          ) : (
            <div key={k.label} className="kpi" title={k.sub}><span>{k.label}</span><b className="num">{k.value}</b><small>{k.sub}</small></div>
          ),
        )}
        <SumCard v={sv} />
      </div>

      <section className="panel">
        <div className="toolbar">
          <div className="tabs" role="tablist">
            {DOC_TABS[type].map(([k, l], i) => (
              <Link key={k} className={`tab ${f.tab === k ? "on" : ""}`} role="tab" aria-selected={f.tab === k} href={`${base}${qs({ tab: k === "all" ? "" : k })}`}>
                {l}<em>{counts[i]}</em>
              </Link>
            ))}
          </div>
        </div>
        <div className="work-filter" role="group" aria-label="กรองตามสถานะงาน">
          <span className="lbl">สถานะงาน</span>
          {WORK_FILTERS.map(([k, l], i) => (
            <Link key={k || "all"} className={`wf wf-${k || "all"}${f.work === k ? " on" : ""}`} aria-current={f.work === k ? "true" : undefined} href={`${base}${qs({ work: k })}`}>
              {k === "todo" || k === "done" ? <WorkTagIcon state={k === "todo" ? "TODO" : "DONE"} /> : null}{l}<em>{workCounts[i]}</em>
            </Link>
          ))}
          {f.tab !== "void" && <VoidToggle show={f.showVoid} count={voidCount} active={f.tab === "all"} href={`${base}${qs({ void: f.showVoid ? "hide" : "show" })}`} voidHref={`${base}${qs({ tab: "void" })}`} />}
        </div>
        <QuickRanges
          active={rangeKey}
          href={(k) => { const r = k === "all" ? { from: "", to: "" } : quickSpan(k, today); return `${base}${qs({ from: r.from, to: r.to, rq: k === "all" ? "" : k })}`; }}
          shown={f.from || f.to ? `${f.from ? docDate(f.from, era) : "…"} – ${f.to ? docDate(f.to, era) : "…"}` : undefined}
        />
        <form className="toolbar2 doc-filter" action={base}>
          {f.tab !== "all" && <input type="hidden" name="tab" value={f.tab} />}
          {f.work && <input type="hidden" name="work" value={f.work} />}
          <label className="df-search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <span className="sr-only">ค้นหาเอกสาร</span>
            <input name="q" type="search" defaultValue={f.q} placeholder="เลขที่, ชื่อ/รหัสลูกค้า, เบอร์โทร, เลขผู้เสียภาษี, สินค้า" />
          </label>
          <DateRange key={`${f.from}|${f.to}`} from={f.from} to={f.to} era={era} />
          <button className="df-go" type="submit">ค้นหา</button>
          {(f.q || f.from || f.to) && <Link className="df-clear" href={`${base}${qs({ q: "", from: "", to: "" })}`}>ล้างตัวกรอง</Link>}
        </form>
        <table className="tbl doc-tbl">
          <thead>
            <tr>
              <th>เลขที่ / วันที่</th><th>ลูกค้า</th>
              <th className="c-pin"><span className="pin-th" data-tip="ปักดาวไว้บนสุด">{STAR_ICON}</span><span className="sr-only">ปักดาว</span></th>
              <th>{type === "QUOTATION" ? "ยืนราคาถึง" : type === "INVOICE" ? "ครบกำหนด / ค้างชำระ" : type === "CREDIT_NOTE" ? "อ้างอิงใบเสร็จ / เหตุผล" : type === "DELIVERY" ? "อ้างอิง / เซ็นรับ" : "ชำระโดย / อ้างอิง"}</th>
              <th className="r">ยอดรวม</th><th>สถานะ</th><th className="r col-acts">การดำเนินการ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d, i) => {
              const st = statusOf(d, today);
              const [stl, stc] = DOC_ST[st];
              const href = `${base}/${d.id}`;
              const c4 =
                type === "QUOTATION" ? <QuoteTrack d={d} today={today} era={era} />
                : type === "INVOICE" ? (
                  <>{docDate(ymdOf(d.dueDate), era)}{d.status !== "DRAFT" && d.status !== "VOID" && d.grandSatang - d.paidSatang > 0 && <span className="sub owe">ค้าง ฿{money(d.grandSatang - d.paidSatang)}</span>}</>
                ) : type === "CREDIT_NOTE" ? (
                  <>{d.source?.docNo ?? "—"}{d.creditReason && <span className="sub">{d.creditReason}</span>}</>
                ) : type === "DELIVERY" ? (
                  <>{d.source?.docNo ?? "—"}{d.acceptedAt ? <span className="sub">รับ {docDate(ymdBkk(d.acceptedAt), era)} · {d.acceptedBy}</span> : d.carrier && <span className="sub">{d.carrier}</span>}</>
                ) : (
                  <><span className="dl-one" title={d.paymentMethod ?? undefined}>{d.paymentMethod ?? "—"}</span>{d.order && <span className="sub">{d.order.orderNo}</span>}</>
                );
              // เส้นแบ่งโซน: ใบที่ปักดาว (บนสุด) | ใบอื่น
              const sep = !d.pinnedAt && i > 0 && !!rows[i - 1].pinnedAt;
              return (
                <Fragment key={d.id}>
                {sep && (
                  <tr className="pin-sep" aria-hidden="true">
                    <td colSpan={7}><span>เอกสารอื่น ๆ</span></td>
                  </tr>
                )}
                <tr className={`ds-${st}${st === "void" ? " row-off" : ""}${d.pinnedAt ? " is-pinned" : ""}`} data-st={st} data-pinned={d.pinnedAt ? "" : undefined}>
                  <td className="dc-no">
                    <Link className="row-link" href={href}>
                      <b className={d.docNo ? "num" : "draft-no"}>{d.docNo ?? "ฉบับร่าง"}</b>{d.pinnedAt && <span className="pinned-tag">★ ปักไว้</span>}
                      <span className="sub">{d.issueDate ? docDate(ymdBkk(d.issueDate), era) : `สร้าง ${docDate(ymdBkk(d.createdAt), era)}`} · {d._count.items} รายการ</span>
                    </Link>
                  </td>
                  <td className="dc-cu">
                    {/* ชื่อลูกค้าคลิกเปิดเอกสารได้เหมือนเลขที่ */}
                    <Link className="row-link" href={href} tabIndex={-1}>
                      <b className="dl-cust" title={d.customer?.name ?? undefined}>{d.customer?.name ?? "—"}</b>{d.customer && !d.internalNote && <span className="sub">รหัส {d.customer.code}</span>}
                      {d.internalNote && <span className="dl-note" title={`โน้ตภายในร้าน: ${d.internalNote}`} data-dl-note>📝 {d.internalNote.replace(/\s+/g, " ").slice(0, 60)}</span>}
                    </Link>
                  </td>
                  <td className="c-pin">
                    {(d.pinnedAt || st !== "void") && (
                      <form action={toggleDocPin} data-no-popup>
                        <input type="hidden" name="id" value={d.id} />
                        <button type="submit" className={`pin-btn${d.pinnedAt ? " on" : ""}`} aria-pressed={!!d.pinnedAt} aria-label={`${d.pinnedAt ? "เลิกปักดาว" : "ปักดาวไว้บนสุด"} ${meta.th.split(" /")[0]} ${d.docNo ?? "ฉบับร่าง"}`} data-tip={d.pinnedAt ? "เลิกปักดาว" : "ปักดาวไว้บนสุด"}>{STAR_ICON}</button>
                      </form>
                    )}
                  </td>
                  <td className="num dc-c4" style={{ fontSize: 13.5 }}>{c4}</td>
                  <td className="r num dc-tot"><b style={st === "void" ? { textDecoration: "line-through" } : undefined}>{money(d.grandSatang)}</b></td>
                  <td className="dc-st">
                    <div className="st-cell">
                      <span className={`dst dst-${stc} ds-${st}`}>{stl}</span>
                      <WorkTag id={d.id} state={d.workState} note={d.workNote} by={d.workBy?.displayName} at={d.workAt ? docDateTime(d.workAt, era) : null} label={`${meta.th.split(" /")[0]} ${d.docNo ?? "ฉบับร่าง"}`} suggest={noteTags} />
                    </div>
                  </td>
                  <td className="r dc-ac">
                    <DocActions d={d} href={href} label={`${meta.th.split(" /")[0]} ${d.docNo ?? "ฉบับร่าง"}`} />
                  </td>
                </tr>
                </Fragment>
              );
            })}
          </tbody>
          {rows.length > 0 && <SumRows v={sv} page={pageSum} lead={4} trail={2} unit="ฉบับ" />}
        </table>
        {hiding && voidCount > 0 && rows.length > 0 && page === pages && (
          <p className="void-note" role="note">ซ่อนใบที่ยกเลิกไว้ {voidCount.toLocaleString("th-TH")} ฉบับ · <VoidSetLink show href={`${base}${qs({ void: "show" })}`}>แสดงด้วย</VoidSetLink> หรือ <Link className="link" href={`${base}${qs({ tab: "void" })}`}>ดูเฉพาะที่ยกเลิก</Link></p>
        )}
        {!rows.length && (
          <div className="empty">
            <b>{f.q || f.from || f.to || f.tab !== "all" || f.work ? "ไม่พบเอกสารตามตัวกรอง" : hiding && voidCount ? `มีเฉพาะ${meta.th.split(" /")[0]}ที่ยกเลิกแล้ว (ซ่อนอยู่ ${voidCount} ฉบับ)` : `ยังไม่มี${meta.th.split(" /")[0]}`}</b>
            {type === "RECEIPT" ? "ใบเสร็จจะออกอัตโนมัติเมื่อบันทึกรับชำระในใบแจ้งหนี้ หรือกด “ออกใบเสร็จ” ในคำสั่งซื้อ" : type === "CREDIT_NOTE" ? <>เปิดใบเสร็จรับเงินที่ต้องการลดหนี้ แล้วกด “ออกใบลดหนี้ / คืนเงิน” · <Link className="link" href="/admin/docs/RECEIPT?tab=issued">ไปที่ใบเสร็จรับเงิน</Link></> : <Link className="link" href={`${base}/new/edit`}>สร้างฉบับแรก</Link>}
          </div>
        )}
        <Pagination page={page} pages={pages} total={total} shown={rows.length} per={f.per} unit="ฉบับ" href={(n, pp) => `${base}${qs({ page: n > 1 ? n : "", per: pp === 20 ? "" : pp })}`} />
      </section>
    </main>
  );
}

/** ดาวปักไว้บนสุด (เส้น) — ปักแล้วเติมสีทองด้วย CSS */
const STAR_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>
);

const PRINT = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="7" /></svg>
);

/** ทำสำเนา · ดู · แก้ไข · พิมพ์ · ยกเลิก · ลบ — ปุ่มที่ใช้ไม่ได้ตามสถานะจะจางพร้อมบอกเหตุผลเมื่อชี้ */
function DocActions({ d, href, label }: { d: { id: string; type: string; status: string; docNo: string | null; isDeposit: boolean; _count: { derived: number } }; href: string; label: string }) {
  const draft = d.status === "DRAFT", voided = d.status === "VOID";
  // ใบเสนอราคารอตอบรับที่ยังไม่มีเอกสารต่อเนื่อง → แก้ไขเลขที่เดิม (ฉบับแก้ไขเลขใหม่อยู่ในหน้าเอกสาร)
  const sameNo = d.type === "QUOTATION" && !quoteEditBlock(d, d._count.derived) && !draft;
  const off = (cls: string, icon: React.ReactNode, tip: string, name: string) => (
    <span className={`ra ${cls}`} aria-disabled="true" data-tip={tip}>{icon}<span className="sr-only">{name} ({tip})</span></span>
  );
  const revisable = d.type === "QUOTATION" && ["ISSUED", "REJECTED"].includes(d.status);
  return (
    <div className="row-acts">
      {/* ทำสำเนา = ฉบับร่างใหม่ (ลูกค้าเดิมสั่งซ้ำ): วันที่/วันยืนราคาตั้งใหม่ ข้อมูลลูกค้าล่าสุด แล้วเปิดตัวแก้ไขพร้อมแถบตรวจราคา */}
      {copyBlock(d) ? off("ra-dup", Icons.copy, copyBlock(d)!, "ทำสำเนา") : (
        <form action={duplicateDoc}>
          <input type="hidden" name="id" value={d.id} />
          <button type="submit" className="ra ra-dup" data-tip="ทำสำเนาเป็นฉบับใหม่ (ลูกค้าสั่งซ้ำ)" aria-label={`ทำสำเนา ${label}`}>{Icons.copy}</button>
        </form>
      )}
      <Link className="ra ra-view" href={href} data-tip="ดู" aria-label={`ดู ${label}`}>{Icons.eye}</Link>
      {draft ? (
        <Link className="ra ra-edit" href={`${href}/edit`} data-tip="แก้ไข" aria-label={`แก้ไข ${label}`}>{Icons.edit}</Link>
      ) : sameNo ? (
        <Link className="ra ra-edit" href={`${href}/edit`} data-tip="แก้ไข (เลขที่เดิม)" aria-label={`แก้ไข ${label} (เลขที่เดิม)`}>{Icons.edit}</Link>
      ) : revisable ? (
        <form action={reviseQuote}>
          <input type="hidden" name="id" value={d.id} />
          <button type="submit" className="ra ra-edit" data-tip="แก้ไข (สร้างฉบับแก้ไข)" aria-label={`แก้ไข ${label} (สร้างฉบับแก้ไข)`}>{Icons.edit}</button>
        </form>
      ) : (
        off("ra-edit", Icons.edit, voided ? "ยกเลิกแล้ว" : d.status === "ACCEPTED" ? "ลูกค้าตอบรับแล้ว — แก้ไม่ได้" : "ออกเลขแล้ว แก้ไม่ได้ — ยกเลิกแล้วออกใหม่", "แก้ไข")
      )}
      {draft ? off("ra-print", PRINT, "ออกเอกสารก่อนจึงพิมพ์ได้", "พิมพ์") : <a className="ra ra-print" href={`/admin/print/doc/${d.id}?auto=1`} target="_blank" rel="noopener" data-tip="พิมพ์ / PDF" aria-label={`พิมพ์ ${label}`}>{PRINT}</a>}
      {draft || voided ? off("ra-void", VOID_ICON, voided ? "ยกเลิกแล้ว" : "ฉบับร่าง — ใช้ลบแทน", "ยกเลิก") : <VoidIcon id={d.id} label={label} />}
      {draft ? (
        <form action={deleteDraft}>
          <input type="hidden" name="id" value={d.id} />
          <ConfirmSubmit className="ra ra-del" title="ลบฉบับร่างนี้?" body={`${label} — ยังไม่ได้ออกเลขที่ ลบแล้วกู้คืนไม่ได้`} confirmLabel="ลบฉบับร่าง" tip="ลบ" ariaLabel={`ลบ ${label}`}>
            {Icons.trash}
          </ConfirmSubmit>
        </form>
      ) : (
        off("ra-del", Icons.trash, "ออกเลขแล้วลบไม่ได้ (เลขที่ห้ามซ้ำ) — ใช้ยกเลิก", "ลบ")
      )}
    </div>
  );
}
const VOID_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m5.7 5.7 12.6 12.6" /></svg>
);

/** คอลัมน์ "ยืนราคาถึง" ของใบเสนอราคา + สถานะการติดตาม: เหลือกี่วัน · ลูกค้าเปิดดูแล้วไหม · วันนัดติดตาม · เหตุผลที่ไม่ได้งาน */
function QuoteTrack({ d, today, era }: { d: { status: string; validUntil: Date | null; viewCount: number; lastViewedAt: Date | null; followUpAt: Date | null; lostReason: string | null }; today: string; era: "AD" | "BE" }) {
  const vu = ymdOf(d.validUntil);
  const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
  const live = d.status === "ISSUED";
  const left = vu ? days(today, vu) : null;
  const fu = ymdOf(d.followUpAt);
  const fuIn = fu ? days(today, fu) : null;
  return (
    <>
      {docDate(vu, era)}
      <span className="qt-chips">
        {live && left !== null && left >= 0 && left <= 7 && <i className="qc warn">{left === 0 ? "วันสุดท้าย" : `เหลือ ${left} วัน`}</i>}
        {live && (d.viewCount ? <i className="qc ok" title={d.lastViewedAt ? `ล่าสุด ${docDate(ymdBkk(d.lastViewedAt), era)}` : undefined}>เปิดดู {d.viewCount} ครั้ง</i> : <i className="qc">ยังไม่เปิดดู</i>)}
        {live && fu && <i className={`qc ${fuIn !== null && fuIn <= 0 ? "bad" : ""}`}>{fuIn !== null && fuIn < 0 ? `เลยนัด ${-fuIn} วัน` : fuIn === 0 ? "นัดวันนี้" : `นัด ${docDate(fu, era)}`}</i>}
        {d.status === "REJECTED" && d.lostReason && <i className="qc bad" title={d.lostReason}>{d.lostReason.length > 26 ? `${d.lostReason.slice(0, 26)}…` : d.lostReason}</i>}
      </span>
    </>
  );
}
