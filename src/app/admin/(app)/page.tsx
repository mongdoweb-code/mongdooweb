// หน้าคำสั่งซื้อ (หน้าแรกของหลังบ้าน) — โครงและ CSS ตามต้นแบบ, ข้อมูลจากฐานข้อมูล
// ตัวกรองทั้งหมดอยู่ใน URL (?tab=&q=&range=&page=&open=) จึงรีเฟรช/แชร์ลิงก์ได้
import { StatIcon } from "../_components/StatIcon";
import { Icons, RowActions } from "../_components/RowActions";
import { Pagination } from "../_components/Pagination";
import {
  CANCEL_REASONS,
  CANCELLABLE,
  EDITABLE,
  REFUNDABLE,
  REFUND_REASONS,
  REJECT_REASONS,
  STATUS_LABEL,
  TABS,
  OPTIONAL_TABS,
  filterQuery,
  getOrderDetail,
  listOrders,
  neighbours,
  nextPending,
  orderStats,
  parseFilter,
  branchLabel,
  parseTaxInvoice,
  type OrderFilter,
  QUICK_RANGE,
  RANGE_QUICK,
  bkkToday,
  orderSpan,
  orderTotals,
  type OrderTotals,
  type Tab,
} from "@/lib/admin-orders";
import { QUICK_LABEL, change, prevSpan, type Change } from "@/lib/date-ranges";
import { cookies } from "next/headers";
import { HEALTH_LABEL, activeCarrierNames, carrierTrackUrl, findCarrier, healthOf, parseCarriers, parseHealth, type Carrier, type CarrierHealth } from "@/lib/carriers";
import { OrdersViewToggles } from "./OrdersViewToggles";
import { QuickRanges, SumCard, SumRows, type SumTone, type SumView } from "../_components/SumTotals";
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { addrText as addrLine, fmtTaxId } from "@/lib/doc-calc";
import { isValidThaiTaxId } from "@/lib/format";
import { formatPhone } from "@/lib/orders";
import { AutoRefresh, ConfirmSubmit, CopyButton, DrawerKeys, SlipViewer } from "../_components/AdminClient";
import { LabelOptions } from "../_components/LabelOptions";
import { docFromOrder } from "./docs/actions";
import { addOrderNote, approveOrder, cancelOrder, markPaid, pickupOrder, refundOrder, rejectOrder, reopenOrder, shipOrder } from "./order-actions";
import { BulkLabels, EditOrderForm } from "./orders/OrderForms";
import { BulkStatus, FocusField, StatusMenu } from "./orders/StatusMenu";
import { SENT_STATES, TO_SHIP, isPaidState, statusOptions, statusText } from "@/lib/order-status";
import type { OrderStatus } from "../../../../generated/prisma/enums";
import { confirmCodOrder, settleCod } from "./orders/cod-actions";
import "../lot3.css";
import { TaskPanel } from "./tasks/TaskPanel";
import { DateRangeFilter } from "../_components/DateRangeFilter";
import { prisma } from "@/lib/prisma";
import { mediaUrl } from "@/lib/media";
import { shipImgUrl } from "@/lib/doc-ship-img";
import { shopProductHref } from "@/lib/order-item-link";

type Mode = "reject" | "edit" | "pay" | "cancel" | "refund" | "ship" | null;
const MODES = ["reject", "edit", "pay", "cancel", "refund", "ship"] as const;

const baht = (satang: number) =>
  "฿" + (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 });
/** "YYYY-MM-DD" → "DD/MM/YYYY" */
const dmy = (ymd: string) => ymd.split("-").reverse().join("/");

const TAB_TONE: Record<Tab, SumTone> = { PENDING_VERIFICATION: "orange", COD: "orange", PAID: "blue", PROCESSING: "blue", ON_HOLD: "orange", SHIPPED: "green", DELIVERED: "green", REJECTED: "red", AWAITING_SLIP: "gray", CANCELLED: "gray", ALL: "violet" };
/** แท็บที่ติ๊กเลือกหลายรายการได้ → เปลี่ยนสถานะได้เป็น… (พิมพ์ใบปะหน้าเฉพาะที่รอส่ง) */
const BULK_TO: Partial<Record<Tab, OrderStatus[]>> = { PAID: ["PROCESSING"], PROCESSING: ["PAID"], ON_HOLD: ["PAID", "PROCESSING"], SHIPPED: ["DELIVERED"] };
/** ยอดรวมของคำสั่งซื้อตามตัวกรอง → การ์ด/แถวท้ายตาราง (ใช้ SumTotals ร่วมกับหน้าเอกสารขาย) */
function orderSumView(tab: Tab, t: OrderTotals, chips: string[], searching: boolean, cmp: Change | null): SumView {
  const stats: [string, string][] = [["จำนวน", `${t.count.toLocaleString("th-TH")} คำสั่งซื้อ`], ["ค่าส่ง", baht(t.shipping)]];
  if (t.discount > 0) stats.push(["ส่วนลด", baht(t.discount)]);
  if (tab === "PENDING_VERIFICATION") stats.push(["ยอดตามสลิป", baht(t.slips)]);
  if (t.codFee > 0) stats.push(["ค่าธรรมเนียม COD", baht(t.codFee)]);
  return {
    tone: TAB_TONE[tab],
    chips,
    rowChips: searching ? [...chips.slice(0, -1), "ผลการค้นหา"] : chips,
    label: tab === "SHIPPED" ? "ยอดขายที่จัดส่งแล้ว" : tab === "DELIVERED" ? "ยอดขายที่สำเร็จแล้ว" : tab === "COD" ? "ยอดเก็บเงินปลายทางรวม" : tab === "CANCELLED" ? "ยอดที่ยกเลิก" : "ยอดคำสั่งซื้อรวม",
    amount: baht(t.total),
    stats,
    note: t.cancelled ? `ไม่รวมที่ยกเลิก ${t.cancelled.toLocaleString("th-TH")} รายการ` : "รวมทุกหน้าตามตัวกรอง",
    cmp,
  };
}

const fmt = (d: Date, opt: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) =>
  d.toLocaleString("th-TH", { ...opt, timeZone: "Asia/Bangkok" });

const ICON = {
  ok: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>
  ),
  bad: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></svg>
  ),
  warn: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.5" /></svg>
  ),
  copy: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="8" y="8" width="12" height="12" /><path d="M16 8V4H4v12h4" /></svg>
  ),
  phone: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1" /></svg>
  ),
};

export default async function OrdersPage({ searchParams }: PageProps<"/admin">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  // แสดง/ซ่อน กราฟยอดขาย + รายละเอียดใต้การ์ดยอดรวม (จำค่าในคุกกี้ — OrdersViewToggles)
  const vc = (await cookies()).get("mdw_orders_view")?.value ?? ""; // = คุกกี้ใน OrdersViewToggles.tsx
  const view = { chart: !vc.includes("c0"), sum: !vc.includes("s0") };
  const f = parseFilter(sp);
  const open = typeof sp.open === "string" ? sp.open.slice(0, 40) : null;
  const mode: Mode = MODES.find((m) => m === sp.mode) ?? null;
  const bulkTo = BULK_TO[f.tab] ?? [];
  const bulk = bulkTo.length > 0;
  const owner = admin.role === "OWNER";
  const today = bkkToday();
  const span = orderSpan(f, today);
  const quick = f.range in RANGE_QUICK ? RANGE_QUICK[f.range as keyof typeof RANGE_QUICK] : null;
  // ปุ่มที่กด (range) บอกการเทียบ — วันสุดท้ายของเดือน 30 วัน "เดือนนี้" ต้องเทียบเดือนก่อน ไม่ใช่ 30 วันก่อนหน้า
  const prev = span ? prevSpan(span, today, quick) : null;
  const [list, stats, totals, prevTot] = await Promise.all([listOrders(f), orderStats(), orderTotals(f), prev ? orderTotals(f, prev) : Promise.resolve(null)]);
  const rangeChip = quick ? QUICK_LABEL[quick] : span ? `${dmy(span.from)} – ${dmy(span.to)}` : f.range === "custom" && (f.from || f.to) ? `${f.from ? dmy(f.from) : "…"} – ${f.to ? dmy(f.to) : "…"}` : "";
  const sv = orderSumView(f.tab, totals, [TABS.find(([k]) => k === f.tab)![1], rangeChip, f.q ? `ค้นหา “${f.q.length > 18 ? `${f.q.slice(0, 18)}…` : f.q}”` : ""].filter(Boolean), !!f.q, prev && prevTot ? change(totals.total, prevTot.total, prev.label) : null);
  const liveRows = list.rows.filter((o) => o.status !== "CANCELLED");
  const count = (s: keyof typeof STATUS_LABEL | "COD") => stats.count[s] ?? 0;
  const allCount = Object.values(stats.count).reduce((a, b) => a + (b ?? 0), 0);
  const pend = count("PENDING_VERIFICATION");
  const firstPending = pend ? await nextPending() : null;
  const href = (patch: Parameters<typeof filterQuery>[1]) => `/admin${filterQuery(f, patch)}`;

  return (
    <main className="main" id="page-orders" data-hide-chart={view.chart ? undefined : ""} data-hide-sumstats={view.sum ? undefined : ""}>
      <AutoRefresh pending={pend} />
      <div className="page-head">
        <div>
          <h1>คำสั่งซื้อ</h1>
          <p>{fmt(new Date(), { dateStyle: "full" })}</p>
        </div>
        <div className="head-actions">
          <Link className="btn btn-outline" href="/admin/orders/new">+ สร้างคำสั่งซื้อ</Link>
          <Link className="btn btn-outline" href="/admin/orders/cod">กระทบยอด COD</Link>
          <a className="btn btn-outline" href={`/admin/orders.csv${filterQuery({ ...f, page: 1 })}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 4v12M7 11l5 5 5-5" /><path d="M4 20h16" /></svg>
            ส่งออก CSV
          </a>
          {stats.toShip > 0 && (
            <a className="btn btn-outline" id="bulkLabels" href="/admin/print/labels?status=PAID&auto=1" target="_blank" rel="noopener" title="ใบปะหน้า A6 ของทุกคำสั่งซื้อที่ชำระแล้วรอจัดส่ง (ไม่รวมรับที่ร้าน · คำสั่งซื้อ COD แสดงยอดเก็บเงินของแต่ละใบ)">
              พิมพ์ใบปะหน้ารอส่ง ({stats.toShip})
            </a>
          )}
          {count("PAID") + count("PROCESSING") > 0 && (
            <Link className="btn btn-outline" href="/admin/orders/shipping">ใส่เลขพัสดุหลายรายการ (CSV)</Link>
          )}
          {firstPending ? (
            <a className="btn btn-primary" href={`/admin${filterQuery({ ...f, tab: "PENDING_VERIFICATION", q: "", page: 1 }, { open: firstPending })}`}>
              ตรวจสลิปที่ค้างอยู่ →
            </a>
          ) : (
            <button className="btn btn-primary" type="button" disabled>
              ตรวจสลิปที่ค้างอยู่ →
            </button>
          )}
        </div>
      </div>

      {sp.created === "1" && open && <div className="ok-box" role="status" style={{ marginBottom: 12 }} id="createdMsg">สร้างคำสั่งซื้อ {open} แล้ว</div>}
      <div className="kpis has-sum" style={{ "--kn": count("COD") > 0 ? 5 : 4 } as React.CSSProperties}>
        <a className={`kpi kpi-ic ${pend ? "hot" : ""}`} href={href({ tab: "PENDING_VERIFICATION", page: 1 })} title={pend ? "ตรวจคิวเก่าสุดก่อน" : "ไม่มีงานค้าง"}>
          <StatIcon k="slip" />
          <div>
          <span>รอตรวจสลิป</span>
          <b className="num">{pend}</b>
          <small>{pend ? "ตรวจคิวเก่าสุดก่อน" : "ไม่มีงานค้าง"}</small>
          </div>
        </a>
        {count("COD") > 0 && (
          <a className="kpi kpi-ic hot" href={href({ tab: "COD", page: 1 })} id="kpiCod" title="โทรยืนยันก่อนจัดส่ง">
          <StatIcon k="cod" />
          <div>
            <span>รอยืนยัน COD</span>
            <b className="num">{count("COD")}</b>
            <small>โทรยืนยันก่อนจัดส่ง</small>
          </div>
        </a>
        )}
        <a className="kpi kpi-ic" href={href({ tab: "PAID", page: 1 })} title={(count("PROCESSING") ? `กำลังดำเนินการ ${count("PROCESSING")}` : "ต้องใส่เลขพัสดุ") + (count("ON_HOLD") ? ` · พักไว้ ${count("ON_HOLD")}` : "")}>
          <StatIcon k="box" />
          <div>
          <span>ชำระแล้ว รอจัดส่ง</span>
          <b className="num">{count("PAID") + count("PROCESSING")}</b>
          <small>{count("PROCESSING") ? `กำลังดำเนินการ ${count("PROCESSING")}` : "ต้องใส่เลขพัสดุ"}{count("ON_HOLD") ? ` · พักไว้ ${count("ON_HOLD")}` : ""}</small>
          </div>
        </a>
        <div className="kpi kpi-ic" title={`ยอดขายวันนี้ที่ยืนยันการชำระแล้ว · ${stats.todayOrders} คำสั่งซื้อ`}>
          <StatIcon k="sales" />
          <div>
          <span>ยอดขายวันนี้</span>
          <b className="num">{baht(stats.todaySalesSatang)}</b>
          <small>ยืนยันแล้ว · {stats.todayOrders} คำสั่งซื้อ</small>
          </div>
        </div>
        <a className="kpi kpi-ic" href={href({ tab: "SHIPPED", page: 1 })} title="คำสั่งซื้อที่จัดส่งแล้วทั้งหมด">
          <StatIcon k="truck" />
          <div>
          <span>จัดส่งแล้ว</span>
          <b className="num">{count("SHIPPED")}</b>
          <small>ทั้งหมด</small>
          </div>
        </a>
        <SumCard v={sv} />
      </div>

      <OrdersViewToggles initial={view} />
      <SalesChart days={stats.days} />

      <section className="panel">
        <div className="toolbar">
          <div className="tabs" role="tablist">
            {TABS.filter(([k]) => !OPTIONAL_TABS.has(k) || f.tab === k || (k !== "ALL" && count(k) > 0)).map(([k, l]) => (
              <a key={k} className={`tab ${f.tab === k ? "on" : ""}`} role="tab" aria-selected={f.tab === k} href={href({ tab: k, page: 1 })}>
                {l}
                <em>{k === "ALL" ? allCount : count(k)}</em>
              </a>
            ))}
          </div>
          <form className="search" role="search" action="/admin">
            {f.tab !== "ALL" && <input type="hidden" name="tab" value={f.tab} />}
            {f.range !== "all" && <input type="hidden" name="range" value={f.range} />}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <label className="sr-only" htmlFor="q">ค้นหาคำสั่งซื้อ</label>
            <input id="q" name="q" type="search" defaultValue={f.q} placeholder="ค้นหาเลขที่, ชื่อ, เบอร์โทร, เลขพัสดุ" />
          </form>
        </div>
        <QuickRanges
          active={f.range === "all" ? "all" : quick ?? "custom"}
          href={(k) => href({ range: k === "all" ? "all" : QUICK_RANGE[k], page: 1 })}
          custom={<a className={`rgq${f.range === "custom" ? " on" : ""}`} href={href({ range: "custom", page: 1 })} aria-current={f.range === "custom" ? "true" : undefined} data-range="custom">กำหนดเอง</a>}
          shown={span ? `${dmy(span.from)} – ${dmy(span.to)}` : undefined}
        />
        {(f.range === "custom" || list.badRange) && (
          <form className="toolbar2" action="/admin">
            {f.tab !== "ALL" && <input type="hidden" name="tab" value={f.tab} />}
            {f.q && <input type="hidden" name="q" value={f.q} />}
            <input type="hidden" name="range" value="custom" />
            <DateRangeFilter key={`${f.from}|${f.to}`} from={f.from} to={f.to} />
            <span className="err-msg">{list.badRange ? "วันที่เริ่มต้องไม่อยู่หลังวันที่สิ้นสุด" : ""}</span>
          </form>
        )}
        {bulk && list.rows.length > 0 && (
          <div className="bulk-wrap">
            <form id="bulkForm" hidden />
            {TO_SHIP.includes(f.tab as OrderStatus) && <BulkLabels formId="bulkForm" />}
            <BulkStatus formId="bulkForm" targets={bulkTo} />
          </div>
        )}

        <table className="tbl" id="ordersTbl">
          <thead>
            <tr>
              {bulk && list.rows.length > 0 && (
                <th className="c-sel">
                  <input type="checkbox" className="cb" id="bulkForm-all" aria-label="เลือกทั้งหมดในหน้านี้" />
                </th>
              )}
              <th>เลขที่ / วันที่</th>
              <th>ลูกค้า</th>
              <th>รายการ</th>
              <th className="r">ยอดรวม</th>
              <th>สถานะ</th>
              <th>ตรวจพบ</th>
              <th className="r col-acts">การดำเนินการ</th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((o) => {
              const link = href({}).replace(/^\/admin\??/, "");
              const rowHref = `/admin?${new URLSearchParams([...new URLSearchParams(link), ["open", o.orderNo]]).toString()}`;
              return (
                <tr key={o.orderNo} className={o.orderNo === open ? "sel" : ""}>
                  {bulk && (
                    <td className="c-sel">
                      <input type="checkbox" className="cb" form="bulkForm" name="pick" value={o.orderNo} aria-label={`เลือก ${o.orderNo}`} />
                    </td>
                  )}
                  <td className="c-id">
                    <a className="row-link" href={rowHref}>
                      <span className="oid">{o.orderNo}</span>
                      <span className="sub">{fmt(o.createdAt)}</span>
                    </a>
                  </td>
                  <td className="c-cust">
                    <a className="row-link" href={rowHref} tabIndex={-1} title={o.customerName}>
                      {o.customerName}
                      <span className="sub">
                        {formatPhone(o.phone)} · {o.province}
                      </span>
                    </a>
                  </td>
                  <td className="c-items">
                    {o.itemCount} ชิ้น<span className="sub">{o.shippingName}</span>
                  </td>
                  <td className="c-total r num">
                    <b>{baht(o.totalSatang)}</b>
                  </td>
                  <td className="c-st">
                    <span className={`st st-${o.status}`}>{statusText(o.status, o.refunded)}</span>
                  </td>
                  <td className="c-flags">
                    <div className="flags">
                      {o.noSlip && <span className="chip bad">ไม่มีสลิป</span>}
                      {o.check && o.check.dupOrderNos.length > 0 && <span className="chip bad">สลิปซ้ำ</span>}
                      {o.check && o.check.diffSatang !== 0 && (
                        <span className="chip warn">
                          ยอด{o.check.diffSatang > 0 ? "เกิน" : "ขาด"} {baht(Math.abs(o.check.diffSatang))}
                        </span>
                      )}
                      {o.check?.late && <span className="chip warn">วันที่โอนเก่า</span>}
                      {o.hasNote && <span className="chip gray">มีโน้ตภายใน</span>}
                      {o.channel === "ADMIN" && <span className="chip gray">สร้างจากหลังร้าน</span>}
                      {o.paymentMethod === "COD" && <span className="chip warn">COD{o.codSettled ? " · รับเงินแล้ว" : ""}</span>}
                      {o.couponCode && <span className="chip gray">คูปอง {o.couponCode}</span>}
                      {o.slipCount > 1 && <span className="chip gray">{o.slipCount} สลิป</span>}
                    </div>
                  </td>
                  <td className="r c-acts">
                    <RowActions
                      name={o.orderNo}
                      before={
                        <>
                        <StatusMenu orderNo={o.orderNo} status={o.status} label={statusText(o.status, o.refunded)} openHref={rowHref} options={statusOptions({ status: o.status, paymentMethod: o.paymentMethod, shippingMethod: o.shippingMethod, codSettled: o.codSettled }, owner)} />
                        {o.status !== "ON_HOLD" && isPaidState(o.status) && o.shippingMethod !== "pickup" ? (
                          <a className="ra ra-print" href={`/admin/print/labels?orders=${encodeURIComponent(o.orderNo)}&size=A6&auto=1`} target="_blank" rel="noopener" data-tip="พิมพ์ใบปะหน้า" aria-label={`พิมพ์ใบปะหน้า ${o.orderNo}`}>
                            {Icons.print}
                          </a>
                        ) : null}
                        </>
                      }
                      viewHref={rowHref}
                      viewNewTab={false}
                      viewTip="ดู / ตรวจสลิป / จัดการ"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
          {list.rows.length > 0 && (
            <SumRows
              v={sv}
              lead={bulk ? 4 : 3}
              trail={3}
              unit="คำสั่งซื้อ"
              page={list.pages > 1 ? { count: liveRows.length, amount: baht(liveRows.reduce((a, o) => a + o.totalSatang, 0)), note: f.tab === "ALL" ? "ไม่รวมที่ยกเลิก" : "" } : null}
            />
          )}
        </table>
        {list.rows.length === 0 && (
          <div className="empty">
            <div className="e-ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>
            </div>
            {f.q ? (
              <>
                <b>ไม่พบคำสั่งซื้อที่ตรงกับ &quot;{f.q}&quot;</b>ลองค้นด้วยเลขที่ ชื่อ หรือเบอร์โทร
              </>
            ) : f.range !== "all" && allCount ? (
              <>
                <b>ไม่มีคำสั่งซื้อในช่วงวันที่ที่เลือก</b>ลองเลือกช่วงวันที่กว้างขึ้น
                <br />
                <a className="btn btn-outline" href={href({ range: "all", page: 1 })}>
                  แสดงทุกช่วงวันที่
                </a>
              </>
            ) : f.tab === "PENDING_VERIFICATION" && allCount ? (
              <>
                <b>ไม่มีสลิปรอตรวจ</b>เยี่ยมเลย งานค้างเคลียร์หมดแล้ว
              </>
            ) : allCount ? (
              <b>ยังไม่มีคำสั่งซื้อในสถานะนี้</b>
            ) : (
              <>
                <b>ยังไม่มีคำสั่งซื้อ</b>คำสั่งซื้อจากหน้าร้านจะแสดงที่นี่
              </>
            )}
          </div>
        )}
        <Pagination page={list.page} pages={list.pages} total={list.total} shown={list.rows.length} per={f.size} href={(page, size) => href({ page, size })} note={f.tab === "PENDING_VERIFICATION" ? " · เรียงจากเก่าสุด" : undefined} />
      </section>

      {open && (
        <OrderDrawer
          f={f} orderNo={open} mode={mode} done={sp.done === "1"} err={typeof sp.err === "string" ? sp.err : ""} owner={admin.role === "OWNER"}
          flash={sp.refunded === "1" ? "refunded" : sp.edited === "1" ? "edited" : null}
        />
      )}
    </main>
  );
}

/* ---------- กราฟยอดขาย 7 วัน (เฉพาะที่ยืนยันแล้ว) ---------- */
function SalesChart({ days }: { days: { start: Date; satang: number; orders: number }[] }) {
  const total = days.reduce((s, d) => s + d.satang, 0);
  const max = Math.max(...days.map((d) => d.satang), 1);
  const W = 1000, H = 230, top = 22, bottom = 30, left = 8, slot = (W - left * 2) / days.length;
  return (
    <section className="chart-panel" aria-labelledby="chTitle">
      <div className="chart-head">
        <div>
          <h2 id="chTitle">ยอดขาย 7 วันล่าสุด</h2>
          <p>เฉพาะคำสั่งซื้อที่ยืนยันแล้ว (ชำระแล้ว + จัดส่งแล้ว) ตามวันที่สั่งซื้อ</p>
        </div>
        <div className="tot">
          <b className="num">{baht(total)}</b>
          <p>{days.reduce((s, d) => s + d.orders, 0)} คำสั่งซื้อ</p>
        </div>
      </div>
      <div className="chart-wrap">
        <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} style={{ height: "auto" }} role="img" aria-label={`ยอดขาย 7 วันล่าสุด รวม ${baht(total)}`}>
          <line className="base" x1={0} x2={W} y1={H - bottom} y2={H - bottom} />
          {days.map((d, i) => {
            const h = ((H - top - bottom) * d.satang) / max;
            const x = left + i * slot + slot * 0.2;
            const isToday = i === days.length - 1;
            return (
              <g key={i} className="day">
                <title>{`${fmt(d.start, { weekday: "short", day: "numeric", month: "short" })}: ${baht(d.satang)} (${d.orders} คำสั่งซื้อ)`}</title>
                <rect className="bar" x={x} y={H - bottom - h} width={slot * 0.6} height={h} />
                {d.satang > 0 && (
                  <text className="vlab" x={x + slot * 0.3} y={H - bottom - h - 6} textAnchor="middle">
                    {(d.satang / 100).toLocaleString("th-TH", { notation: "compact" })}
                  </text>
                )}
                <text className={isToday ? "today" : ""} x={x + slot * 0.3} y={H - 10} textAnchor="middle">
                  {isToday ? "วันนี้" : fmt(d.start, { weekday: "short", day: "numeric" })}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

/* ---------- รายละเอียดคำสั่งซื้อ / ตรวจสลิป ---------- */
async function OrderDrawer({ f, orderNo, mode, done, err, owner, flash }: {
  f: OrderFilter; orderNo: string; mode: Mode; done: boolean; err: string; owner: boolean; flash: "refunded" | "edited" | null;
}) {
  const trackErr = err === "tracking";
  const [o, shipSet] = await Promise.all([getOrderDetail(orderNo), prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { shipLineImg: true, carriers: true, carrierHealth: true } })]);
  const shipIc = shipImgUrl(shipSet?.shipLineImg, (k) => mediaUrl(k));
  const carriers = parseCarriers(shipSet?.carriers).list;
  const carrierHealth = parseHealth(shipSet?.carrierHealth);
  const close = `/admin${filterQuery(f)}`;
  if (!o) {
    return (
      <div className="drawer open" aria-hidden="false">
        <a className="drawer-bg" href={close} aria-label="ปิด" />
        <section className="drawer-panel" role="dialog" aria-modal="true" aria-label="ไม่พบคำสั่งซื้อ">
          <div className="empty">
            <b>ไม่พบคำสั่งซื้อ {orderNo}</b>
            <a className="btn btn-outline" href={close}>ปิด</a>
          </div>
        </section>
      </div>
    );
  }
  const nb = await neighbours(f, o.orderNo);
  const ret = filterQuery(f, { open: o.orderNo });
  const link = (no: string | null) => (no ? `/admin${filterQuery(f, { open: no })}` : null);
  const c = o.check;
  const addrText = [o.addressLine, o.subdistrict, o.district, o.province, o.postalCode].filter(Boolean).join(" ");
  const notes = o.events.filter((e) => e.type === "NOTE");
  const itemCount = o.items.reduce((n, i) => n + i.qty, 0);
  const anomaly = c
    ? c.dupOrderNos.length
      ? `สลิปนี้ถูกใช้กับคำสั่งซื้ออื่นแล้ว (${c.dupOrderNos.join(", ")}) ยืนยันอนุมัติต่อหรือไม่?`
      : c.diffSatang
        ? `ยอดในสลิปไม่ตรงกับยอดสั่งซื้อ (${c.diffSatang > 0 ? "เกิน" : "ขาด"} ${baht(Math.abs(c.diffSatang))}) ยืนยันอนุมัติต่อหรือไม่?`
        : null
    : null;
  const preReason = c?.dupOrderNos.length ? 1 : c?.diffSatang ? 0 : 4;
  const tel = o.phone.replace(/[^\d+]/g, "");
  const tax = parseTaxInvoice(o.taxInvoice);
  const here = (m?: Mode) => `/admin${filterQuery(f, { open: o.orderNo, ...(m ? { mode: m } : {}) })}`;
  const liveDocs = o.documents.filter((d) => d.status !== "VOID" && d.docNo);
  const editable = EDITABLE.includes(o.status);

  return (
    <div className="drawer open" aria-hidden="false">
      <DrawerKeys close={close} prev={link(nb.prev)} next={link(nb.next)} />
      <a className="drawer-bg" href={close} aria-label="ปิดรายละเอียด" tabIndex={-1} />
      <section className="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="dTitle">
        <div className="d-head">
          <div>
            <h2>
              <span id="dTitle">{o.orderNo}</span>
              <CopyButton text={o.orderNo} label="คัดลอกเลขที่คำสั่งซื้อ" done={`คัดลอกเลขที่ ${o.orderNo} แล้ว`} className="icon-btn sm">
                {ICON.copy}
              </CopyButton>
            </h2>
            <span className="sub">
              <StatusMenu variant="pill" orderNo={o.orderNo} status={o.status} label={statusText(o.status, !!o.refundedAt)} openHref={here()}
                options={statusOptions({ status: o.status, paymentMethod: o.paymentMethod, shippingMethod: o.shippingMethod, codSettled: !!o.codSettledAt }, owner)} /> <span className="d-when">· {fmt(o.createdAt)}</span>
              {o.channel === "ADMIN" && " · สร้างจากหลังร้าน"}
              {o.paymentMethod === "COD" && <> · <span className="chip warn" id="codChip">เก็บเงินปลายทาง</span></>}
              {o.shippingMethod === "pickup" && <> · <span className="chip gray">รับที่ร้าน</span></>}
            </span>
          </div>
          <div className="d-nav">
            {nb.prev ? (
              <a className="icon-btn" href={link(nb.prev)!} aria-label="คำสั่งซื้อก่อนหน้า">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m15 6-6 6 6 6" /></svg>
              </a>
            ) : null}
            {nb.next ? (
              <a className="icon-btn" href={link(nb.next)!} aria-label="คำสั่งซื้อถัดไป">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>
              </a>
            ) : null}
            <a className="icon-btn" href={close} aria-label="ปิด">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </a>
          </div>
        </div>

        <div className="d-body">
          <div className="d-col">
            <div className="box">
              <h3>
                สลิปการโอน {o.slipCount > 1 && <span className="sub">ครั้งที่ {o.slipCount}</span>}
              </h3>
              {o.slip ? (
                <>
                  <div className="l3-amt" id="slipAmounts">
                    <div><span>ยอดที่ต้องชำระ</span><b>{baht(o.totalSatang)}</b></div>
                    <div className={o.slipSumSatang === o.totalSatang ? "ok" : "bad"} id="slipSum">
                      <span>{o.slipCount > 1 ? `ยอดรวมสลิปที่ยังไม่ถูกปฏิเสธ (${o.slips.filter((x) => x.status !== "REJECTED").length} สลิป)` : "ยอดในสลิป (ลูกค้าแจ้ง)"}</span>
                      <b>{baht(o.slipSumSatang)}</b>
                    </div>
                  </div>
                  <SlipViewer src={`/admin/slips/${o.slip.id}`} alt={`สลิปของ ${o.orderNo}`} orderSatang={o.totalSatang} slipSatang={o.slipSumSatang} />
                  {o.slipCount > 1 && (
                    <div className="l3-slips" aria-label="สลิปทั้งหมด">
                      {o.slips.map((x, i) => (
                        <a key={x.id} href={`/admin/slips/${x.id}`} target="_blank" rel="noopener" aria-current={x.id === o.slip!.id ? "true" : undefined}>
                          สลิปครั้งที่ {i + 1} · {baht(x.declaredAmountSatang)}{x.status === "REJECTED" ? " · ไม่ผ่าน" : x.status === "ACCEPTED" ? " · ผ่าน" : " · รอตรวจ"}
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="slip-meta">
                    <span>
                      ยอดที่ลูกค้าแจ้ง: <b>{baht(o.slip.declaredAmountSatang)}</b>
                    </span>
                    <span>อัปโหลด: {fmt(o.slip.uploadedAt)}</span>
                    <span>
                      SHA-256: <code>{o.slip.sha256}</code>
                    </span>
                  </div>
                </>
              ) : (
                <div className="empty">{o.paymentMethod === "COD" ? "เก็บเงินปลายทาง — ไม่ต้องแนบสลิป" : o.status === "AWAITING_SLIP" ? "ลูกค้ายังไม่แนบสลิป" : "ไม่มีภาพสลิป"}</div>
              )}
            </div>
          </div>

          <div className="d-col">
            {done && (
              <div className="ck ok">
                {ICON.ok}
                <div>
                  <b>เคลียร์สลิปที่รอตรวจหมดแล้ว</b>
                </div>
              </div>
            )}
            {flash === "edited" && <div className="ok-box" role="status">บันทึกการแก้ไขแล้ว (ดูค่าเดิมได้ในประวัติ)</div>}
            {(flash === "refunded" || o.status === "CANCELLED") && liveDocs.length > 0 && (
              <div className="warn-box" role="alert" id="voidDocsWarn">
                <b>คำสั่งซื้อนี้ถูกยกเลิกแล้ว แต่ยังมีเอกสารที่ไม่ได้ยกเลิก</b> — กรุณาเปิดเอกสารแล้วกด &quot;ยกเลิกเอกสาร&quot; (เลขที่เดิมจะถูกเก็บไว้):{" "}
                {liveDocs.map((d, i) => (
                  <span key={d.id}>{i > 0 && ", "}<Link href={`/admin/docs/${d.type}/${d.id}`}>{d.docNo}</Link></span>
                ))}
              </div>
            )}
            {o.slip && c && (
              <div className="box">
                <h3>ตรวจอัตโนมัติ</h3>
                <div className="checks">
                  {c.diffSatang === 0 ? (
                    <div className="ck ok">{ICON.ok}<div><b>ยอดในสลิปตรงกับยอดสั่งซื้อ</b><small>{baht(o.slipSumSatang)}{o.slipCount > 1 ? ` (รวม ${o.slipCount} สลิป)` : ""}</small></div></div>
                  ) : (
                    <div className="ck bad">
                      {ICON.bad}
                      <div>
                        <b>ยอด{c.diffSatang > 0 ? "เกิน" : "ขาด"} {baht(Math.abs(c.diffSatang))}</b>
                        <small>สลิป{o.slipCount > 1 ? "รวม" : ""} {baht(o.slipSumSatang)} · ต้องชำระ {baht(o.totalSatang)}</small>
                      </div>
                    </div>
                  )}
                  {c.dupOrderNos.length ? (
                    <div className="ck bad">
                      {ICON.bad}
                      <div>
                        <b>สลิปนี้ถูกใช้กับคำสั่งซื้ออื่นแล้ว</b>
                        <small>
                          {c.dupOrderNos.map((no, i) => (
                            <span key={no}>
                              {i > 0 && ", "}
                              <a className="jump" href={`/admin${filterQuery({ ...f, tab: "ALL", q: "", page: 1 }, { open: no })}`}>{no}</a>
                            </span>
                          ))}
                        </small>
                      </div>
                    </div>
                  ) : (
                    <div className="ck ok">{ICON.ok}<div><b>ไม่พบสลิปซ้ำ</b><small>ตรวจกับคำสั่งซื้อทั้งหมด {o.totalOrders} รายการ</small></div></div>
                  )}
                  {c.late ? (
                    <div className="ck warn">{ICON.warn}<div><b>วันที่โอนเก่ากว่า 3 วันก่อนสั่งซื้อ</b><small>{fmt(o.slip.transferredAt)}</small></div></div>
                  ) : (
                    <div className="ck ok">{ICON.ok}<div><b>เวลาโอน</b><small>{fmt(o.slip.transferredAt)}</small></div></div>
                  )}
                  {o.status === "PENDING_VERIFICATION" && (
                    <div className="ck warn">{ICON.warn}<div><b>เช็กยอดเข้าบัญชีจริงในแอปธนาคาร</b><small>ระบบตรวจได้แค่ข้อมูลบนสลิป ยืนยันการรับเงินจริงก่อนอนุมัติเสมอ</small></div></div>
                  )}
                </div>
              </div>
            )}

            {o.status === "PENDING_VERIFICATION" && o.paymentMethod === "COD" && (
              <div className="act" id="codConfirmBox">
                <h3>ยืนยันคำสั่งซื้อเก็บเงินปลายทาง (COD)</h3>
                <p className="l3-note">โทรยืนยันกับลูกค้า ({formatPhone(o.phone)}) ก่อน — ยอดเก็บปลายทาง <b>{baht(o.totalSatang)}</b> (รวมค่าธรรมเนียม COD {baht(o.codFeeSatang)}) · ยืนยันแล้วระบบตัดสต็อกและย้ายไป &quot;รอจัดส่ง&quot;</p>
                <form action={confirmCodOrder} className="reject-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <div className="field">
                    <label htmlFor="codNote">บันทึกการยืนยัน (ไม่บังคับ)</label>
                    <input id="codNote" name="note" maxLength={200} placeholder="เช่น โทรยืนยันแล้ว 14:20 ลูกค้าสะดวกรับวันพรุ่งนี้" />
                  </div>
                  <div className="act-row">
                    <button className="btn btn-ok" type="submit">ยืนยันคำสั่งซื้อ COD</button>
                    <a className="btn btn-danger" href={here("cancel")}>ยกเลิก (ติดต่อไม่ได้/ลูกค้าไม่รับ)</a>
                  </div>
                </form>
              </div>
            )}
            {o.paymentMethod === "COD" && SENT_STATES.includes(o.status) && (
              <div className="box" id="codSettleBox">
                <h3>เงินเก็บปลายทาง</h3>
                {o.codSettledAt ? (
                  <p>ขนส่งโอนเงินคืนแล้วเมื่อ {fmt(o.codSettledAt)}</p>
                ) : (
                  <form action={settleCod} className="act-row">
                    <input type="hidden" name="pick" value={o.orderNo} />
                    <input type="hidden" name="from" value="drawer" />
                    <input type="hidden" name="ret" value={ret} />
                    <span className="sub">ยังไม่ได้รับเงิน {baht(o.totalSatang)} จากขนส่ง</span>
                    <button className="btn btn-ok btn-sm" type="submit">รับเงินแล้ว</button>
                  </form>
                )}
              </div>
            )}
            {o.status === "PENDING_VERIFICATION" && o.paymentMethod !== "COD" && mode !== "reject" && (
              <div className="act">
                <h3>ผลการตรวจสลิป</h3>
                <form action={approveOrder} className="act-row">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <ConfirmSubmit className="btn btn-ok" title="ระบบพบความผิดปกติในสลิปนี้" body={anomaly} confirmLabel="ยืนยันอนุมัติ">
                    อนุมัติการชำระเงิน
                  </ConfirmSubmit>
                  <a className="btn btn-danger" href={`/admin${filterQuery(f, { open: o.orderNo, mode: "reject" })}`}>
                    ปฏิเสธสลิป
                  </a>
                </form>
                <p className="notify" style={{ marginTop: 12 }}>ลูกค้าดูสถานะได้ที่หน้าติดตามคำสั่งซื้อ (เลขที่คำสั่งซื้อ + เบอร์โทร) — หลังอนุมัติ ออกใบเสร็จและพิมพ์ใบปะหน้าได้ด้านล่าง</p>
              </div>
            )}
            {o.status === "PENDING_VERIFICATION" && mode === "reject" && (
              <div className="act">
                <h3>ปฏิเสธสลิป</h3>
                <form action={rejectOrder} className="reject-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <div className="field">
                    <label htmlFor="rReason">เหตุผล (ลูกค้าจะเห็นข้อความนี้)</label>
                    <select id="rReason" name="reason" defaultValue={REJECT_REASONS[preReason]} autoFocus>
                      {REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="rNote">ข้อความเพิ่มเติม (ไม่บังคับ)</label>
                    <textarea id="rNote" name="note" maxLength={300} placeholder="เช่น กรุณาโอนเพิ่มอีก 100 บาท แล้วแนบสลิปใหม่" />
                  </div>
                  <div className="act-row">
                    <a className="btn btn-outline" href={`/admin${ret}`}>ยกเลิก</a>
                    <button className="btn btn-danger" type="submit">ยืนยันปฏิเสธ</button>
                  </div>
                </form>
              </div>
            )}
            {TO_SHIP.includes(o.status) && o.shippingMethod === "pickup" && (
              <div className="act" id="pickupBox">
                <h3>ลูกค้ารับสินค้าที่ร้าน</h3>
                <p className="l3-note">ไม่ต้องส่งพัสดุ — เมื่อลูกค้ามารับสินค้าแล้ว กดปุ่มด้านล่างเพื่อปิดคำสั่งซื้อ (สถานะ &quot;จัดส่งแล้ว&quot; · ไม่มีเลขพัสดุ)</p>
                <form action={pickupOrder} className="ship-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <div className="field">
                    <label htmlFor="pickupNote">บันทึก (ไม่บังคับ)</label>
                    <input id="pickupNote" name="note" maxLength={200} placeholder="เช่น ลูกค้ามารับเอง 15:30 / ฝากคุณสมชายมารับ" />
                  </div>
                  <div className="act-row">
                    <button className="btn btn-dark" type="submit" id="pickupDone">ลูกค้ารับสินค้าแล้ว</button>
                  </div>
                </form>
              </div>
            )}
            {TO_SHIP.includes(o.status) && o.shippingMethod !== "pickup" && (
              <div className="act" id="shipBox">
                <h3>จัดส่งสินค้า</h3>
                <form action={shipOrder} className="ship-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <div className="two">
                    <div className="field">
                      <label htmlFor="carrier">ขนส่ง</label>
                      <select id="carrier" name="carrier">{activeCarrierNames(carriers).map((c) => <option key={c}>{c}</option>)}</select>
                      {owner && <Link className="sub link" href="/admin/settings/carriers" style={{ fontSize: 12 }}>จัดการขนส่ง / ลิงก์ติดตาม</Link>}
                    </div>
                    <div className="field">
                      <label htmlFor="trackNo">เลขพัสดุ</label>
                      <input id="trackNo" name="trackingNo" autoComplete="off" required minLength={6} placeholder="สแกนหรือพิมพ์เลขพัสดุ" style={trackErr ? { borderColor: "var(--c-err)" } : undefined} />
                    </div>
                  </div>
                  {mode === "ship" && <FocusField id="trackNo" />}
                  {trackErr && <p className="err-msg" role="alert">กรุณากรอกเลขพัสดุให้ถูกต้อง (ตัวอักษร/ตัวเลขอย่างน้อย 6 ตัว)</p>}
                  <div className="act-row">
                    <button className="btn btn-dark" type="submit">บันทึกและแจ้งจัดส่ง</button>
                  </div>
                </form>
              </div>
            )}
            {SENT_STATES.includes(o.status) && (
              <div className="box" id="shippedBox">
                <h3>การจัดส่ง</h3>
                <ShipTrack carrier={o.carrier} trackingNo={o.trackingNo} carriers={carriers} health={carrierHealth} owner={owner} />
                {o.shippedAt && <p className="sub" style={{ marginTop: 6 }}>ส่งเมื่อ {fmt(o.shippedAt)}</p>}
                {o.status === "DELIVERED" ? (
                  <p className="ok-box" style={{ marginTop: 10 }} id="deliveredNote">ลูกค้าได้รับสินค้าแล้ว{o.deliveredAt ? ` · ${fmt(o.deliveredAt)}` : ""}</p>
                ) : (
                  <p className="l3-note" style={{ marginTop: 10 }}>ลูกค้าได้รับของแล้ว? เปลี่ยนสถานะเป็น &quot;สำเร็จ&quot; ได้จากป้ายสถานะด้านบน</p>
                )}
              </div>
            )}
            {o.status === "ON_HOLD" && (
              <div className="warn-box" id="holdBox" role="status">
                <b>พักไว้</b>{o.holdReason ? ` — ${o.holdReason}` : ""}
                <br />
                <span className="sub">ชำระเงินแล้ว (ตัดสต็อกแล้ว) · พร้อมส่งเมื่อไหร่ เปลี่ยนสถานะเป็น &quot;ชำระแล้ว · รอส่ง&quot; หรือ &quot;กำลังดำเนินการ&quot; จากป้ายสถานะด้านบน</span>
              </div>
            )}
            {o.status === "REJECTED" && (
              <div className="box">
                <h3>สลิปไม่ผ่าน</h3>
                <p style={{ fontSize: 14 }}>{o.rejectReason}</p>
                <p className="sub" style={{ margin: "6px 0 12px" }}>
                  รอลูกค้าแนบสลิปใหม่ (หน้าติดตามคำสั่งซื้อ) — เมื่อมีสลิปใหม่จะกลับเป็น &quot;รอตรวจสลิป&quot; อัตโนมัติ
                </p>
                <div className="act-row">
                  <form action={reopenOrder}>
                    <input type="hidden" name="orderNo" value={o.orderNo} />
                    <input type="hidden" name="ret" value={ret} />
                    <button className="btn btn-outline" type="submit">ตรวจสลิปนี้ใหม่อีกครั้ง</button>
                  </form>
                  <a className="btn btn-outline" href={here("pay")}>บันทึกรับชำระเอง</a>
                  <a className="btn btn-danger" href={here("cancel")}>ยกเลิกคำสั่งซื้อ</a>
                </div>
              </div>
            )}
            {o.status === "AWAITING_SLIP" && (
              <div className="box">
                <h3>รอลูกค้าโอนและแนบสลิป</h3>
                <p className="sub" style={{ margin: "6px 0 12px" }}>
                  {o.channel === "ADMIN" ? "คำสั่งซื้อจากหลังร้าน — ลูกค้าแนบสลิปได้ที่หน้าติดตามคำสั่งซื้อ หรือบันทึกรับชำระเองเมื่อได้รับเงิน" : "ลูกค้ากรอกที่อยู่แล้วแต่ยังไม่แนบสลิป"}
                </p>
                <div className="act-row">
                  <a className="btn btn-ok" href={here("pay")} id="payBtn">บันทึกรับชำระเอง</a>
                  <a className="btn btn-danger" href={here("cancel")}>ยกเลิกคำสั่งซื้อ</a>
                </div>
              </div>
            )}
            {mode === "pay" && (o.status === "AWAITING_SLIP" || o.status === "REJECTED") && (
              <div className="act" id="payForm">
                <h3>บันทึกรับชำระเอง</h3>
                <form action={markPaid} className="reject-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <p className="l3-note">ใช้เมื่อได้รับเงินแล้วแต่ลูกค้าไม่ได้แนบสลิปผ่านเว็บ (เช่น ส่งสลิปทาง LINE / จ่ายเงินสด) — ยอด {baht(o.totalSatang)} · ระบบจะตัดสต็อกทันที</p>
                  <div className="field">
                    <label htmlFor="payMethod">วิธีชำระ</label>
                    <select id="payMethod" name="method">{["โอนเงินผ่านธนาคาร", "QR PromptPay", "เงินสด", "อื่นๆ"].map((m) => <option key={m}>{m}</option>)}</select>
                  </div>
                  <div className="field">
                    <label htmlFor="payNote">หลักฐาน/หมายเหตุ (จำเป็น)</label>
                    <input id="payNote" name="note" required maxLength={200} placeholder="เช่น ลูกค้าส่งสลิปทาง LINE โอนเข้า KBANK 14:20" style={err === "paynote" ? { borderColor: "var(--c-err)" } : undefined} />
                  </div>
                  <div className="act-row">
                    <a className="btn btn-outline" href={here()}>ยกเลิก</a>
                    <button className="btn btn-ok" type="submit">ยืนยันรับชำระ</button>
                  </div>
                </form>
              </div>
            )}
            {o.status === "PENDING_VERIFICATION" && mode !== "cancel" && (
              <p className="l3-note">ลูกค้าขอยกเลิก? <a className="link" href={here("cancel")}>ยกเลิกคำสั่งซื้อนี้</a></p>
            )}
            {mode === "cancel" && CANCELLABLE.includes(o.status) && (
              <div className="act" id="cancelForm">
                <h3>ยกเลิกคำสั่งซื้อ</h3>
                <form action={cancelOrder} className="reject-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <div className="field">
                    <label htmlFor="cReason">เหตุผล (ลูกค้าเห็นในหน้าติดตาม)</label>
                    <select id="cReason" name="reason">{CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
                  </div>
                  <div className="field">
                    <label htmlFor="cNote">รายละเอียดเพิ่มเติม (ไม่บังคับ)</label>
                    <input id="cNote" name="note" maxLength={300} />
                  </div>
                  <div className="act-row">
                    <a className="btn btn-outline" href={here()}>ไม่ยกเลิก</a>
                    <ConfirmSubmit className="btn btn-danger" title="ยืนยันยกเลิกคำสั่งซื้อ?" body={`ยกเลิก ${o.orderNo} — ลูกค้าจะแนบสลิปไม่ได้อีก`} confirmLabel="ยกเลิกคำสั่งซื้อ">
                      ยืนยันยกเลิก
                    </ConfirmSubmit>
                  </div>
                </form>
              </div>
            )}
            {REFUNDABLE.includes(o.status) && mode !== "refund" && (
              <p className="l3-note" id="refundLink">
                ต้องการยกเลิก/คืนเงิน?{" "}
                {owner ? <a className="link" href={here("refund")}>ยกเลิกคำสั่งซื้อและคืนเงิน</a> : "เฉพาะเจ้าของร้านเท่านั้น"}
              </p>
            )}
            {mode === "refund" && owner && REFUNDABLE.includes(o.status) && (
              <div className="act" id="refundForm">
                <h3>ยกเลิกคำสั่งซื้อและคืนเงิน</h3>
                <form action={refundOrder} className="reject-form">
                  <input type="hidden" name="orderNo" value={o.orderNo} />
                  <input type="hidden" name="ret" value={ret} />
                  <div className="field">
                    <label htmlFor="rfReason">เหตุผล</label>
                    <select id="rfReason" name="reason">{REFUND_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
                  </div>
                  <div className="field">
                    <label htmlFor="rfNote">รายละเอียด (ไม่บังคับ)</label>
                    <input id="rfNote" name="note" maxLength={300} />
                  </div>
                  <div className="l3-form">
                    <div className="two">
                      <div className="field">
                        <label htmlFor="rfAmount">ยอดที่คืน (บาท)</label>
                        <input id="rfAmount" name="amount" inputMode="decimal" required defaultValue={(o.totalSatang / 100).toFixed(2)} style={err === "amount" ? { borderColor: "var(--c-err)" } : undefined} />
                        <small>ไม่เกิน {baht(o.totalSatang)}</small>
                      </div>
                      <div className="field">
                        <label htmlFor="rfRef">อ้างอิงการโอนคืน</label>
                        <input id="rfRef" name="ref" maxLength={100} placeholder="เช่น เลขที่รายการ" />
                      </div>
                    </div>
                  </div>
                  <label className="chk-row">
                    <input type="checkbox" name="restock" defaultChecked />
                    คืนสินค้าเข้าสต็อก{SENT_STATES.includes(o.status) ? " (ได้รับสินค้าคืนแล้ว)" : ""}
                  </label>
                  {liveDocs.length > 0 && (
                    <p className="warn-box">หลังยกเลิก ต้องยกเลิกเอกสารที่เกี่ยวข้องด้วย: {liveDocs.map((d) => d.docNo).join(", ")}</p>
                  )}
                  <div className="act-row">
                    <a className="btn btn-outline" href={here()}>ไม่ยกเลิก</a>
                    <ConfirmSubmit className="btn btn-danger" title="ยืนยันยกเลิกและคืนเงิน?" body={`${o.orderNo} จะเปลี่ยนเป็น "ยกเลิก" — การกระทำนี้ย้อนกลับไม่ได้`} confirmLabel="ยืนยันคืนเงิน">
                      ยืนยันยกเลิกและคืนเงิน
                    </ConfirmSubmit>
                  </div>
                </form>
              </div>
            )}
            {o.status === "CANCELLED" && (
              <div className="box" id="cancelledBox">
                <h3>ยกเลิกแล้ว</h3>
                <p style={{ fontSize: 14 }}>{o.cancelReason ?? "—"}</p>
              </div>
            )}

            {o.status !== "CANCELLED" || o.documents.length > 0 ? (
              <div className="box">
                <h3>เอกสารขายและใบปะหน้า</h3>
                {o.documents.length > 0 && (
                  <ul className="dv-links" style={{ marginBottom: 10 }}>
                    {o.documents.map((d) => (
                      <li key={d.id}>
                        <span className="sub">{d.type === "RECEIPT" ? "ใบเสร็จ" : d.type === "INVOICE" ? "ใบแจ้งหนี้" : d.type === "CREDIT_NOTE" ? "ใบลดหนี้" : "ใบเสนอราคา"}</span>
                        <Link className="link" href={`/admin/docs/${d.type}/${d.id}`}>{d.docNo ?? "ฉบับร่าง"}</Link>
                        {d.status === "VOID" && <span className="dst dst-void">ยกเลิก</span>}
                        {d.status !== "VOID" && d.docNo && <a className="link" href={`/admin/print/doc/${d.id}?auto=1`} target="_blank" rel="noopener">พิมพ์</a>}
                      </li>
                    ))}
                  </ul>
                )}
                {isPaidState(o.status) && (
                  <div className="act-row" style={{ marginBottom: 12 }}>
                    {!o.documents.some((d) => d.type === "RECEIPT" && d.status !== "VOID") && (
                      <form action={docFromOrder}>
                        <input type="hidden" name="orderNo" value={o.orderNo} />
                        <input type="hidden" name="type" value="RECEIPT" />
                        <ConfirmSubmit className="btn btn-outline" title="ออกใบเสร็จรับเงิน?" body={`ออกใบเสร็จจากคำสั่งซื้อ ${o.orderNo} ยอด ${baht(o.totalSatang)} (ระบบจะสร้างข้อมูลลูกค้าจากเบอร์โทรให้ ถ้ายังไม่มี)`} confirmLabel="ออกใบเสร็จ">ออกใบเสร็จรับเงิน</ConfirmSubmit>
                      </form>
                    )}
                    {!o.documents.some((d) => d.type === "INVOICE" && d.status !== "VOID") && (
                      <form action={docFromOrder}>
                        <input type="hidden" name="orderNo" value={o.orderNo} />
                        <input type="hidden" name="type" value="INVOICE" />
                        <button className="btn btn-outline" type="submit">สร้างใบแจ้งหนี้ (ฉบับร่าง)</button>
                      </form>
                    )}
                  </div>
                )}
                {/* ยังไม่ชำระ: ออกใบแจ้งหนี้ให้ลูกค้า (เช่น บริษัทที่ต้องการใบแจ้งหนี้ก่อนโอน) — รับชำระครบแล้วคำสั่งซื้อเป็น "ชำระแล้ว" อัตโนมัติ */}
                {(o.status === "AWAITING_SLIP" || o.status === "PENDING_VERIFICATION" || o.status === "REJECTED") && !o.documents.some((d) => d.type === "INVOICE" && d.status !== "VOID") && (
                  <div className="act-row" style={{ marginBottom: 12 }}>
                    <form action={docFromOrder}>
                      <input type="hidden" name="orderNo" value={o.orderNo} />
                      <input type="hidden" name="type" value="INVOICE" />
                      <button className="btn btn-outline" type="submit" id="ivFromOrder">สร้างใบแจ้งหนี้ (ฉบับร่าง)</button>
                    </form>
                    <span className="sub act-hint">สำหรับลูกค้าที่ต้องการใบแจ้งหนี้ก่อนโอน — รับชำระครบแล้วคำสั่งซื้อเปลี่ยนเป็น &quot;ชำระแล้ว&quot; เอง</span>
                  </div>
                )}
                {o.status !== "CANCELLED" && o.shippingMethod !== "pickup" && (isPaidState(o.status) || o.documents.length > 0) && (
                  // ยอดเก็บเงินปลายทาง = ยอดคำสั่งซื้อ COD (กำหนดตามคำสั่งซื้อ แก้ในใบปะหน้าไม่ได้)
                  <LabelOptions target={`orders=${encodeURIComponent(o.orderNo)}`} idKey={o.orderNo} codFixed={o.paymentMethod === "COD" ? o.totalSatang : 0}
                    to={{ name: o.customerName, phone: formatPhone(o.phone), addr: addrLine({ line: o.addressLine, sub: o.subdistrict, dist: o.district, prov: o.province }, { noZip: true }), zip: o.postalCode }} />
                )}
              </div>
            ) : null}

            <div className="box">
              <h3>
                รายการสินค้า <span className="sub">{itemCount} ชิ้น</span>
              </h3>
              <div className="items">
                {o.items.map((i) => {
                  // ชื่อ = ชื่อ ณ ตอนสั่ง · คลิกชื่อ/รูป = เปิดหน้าสินค้าหน้าร้านในแท็บใหม่ · ไอคอนดินสอ = แก้ไขสินค้าในหลังร้าน
                  const p = i.product;
                  const view = shopProductHref(p);
                  const edit = p ? `/admin/products/${p.id}` : null;
                  const img = mediaUrl(p?.images[0], "sm");
                  const href = view ?? edit;
                  const ext = view ? { target: "_blank", rel: "noopener" } : {};
                  // eslint-disable-next-line @next/next/no-img-element
                  const pic = img ? <img src={img} alt="" loading="lazy" /> : <span className="it-noimg" aria-hidden="true">—</span>;
                  return (
                    <div className="it it-x" key={i.id} data-order-item={p?.id ?? ""}>
                      {href ? <a className="it-img" href={href} {...ext} tabIndex={-1} aria-hidden="true">{pic}</a> : <span className="it-img">{pic}</span>}
                      <span className="it-main">
                        {href ? (
                          <a className="it-nm" href={href} {...ext} data-item-link={view ? "view" : "edit"} title={view ? "เปิดหน้าสินค้า (แท็บใหม่)" : "สินค้านี้ปิดการขาย — เปิดหน้าแก้ไขสินค้า"}>
                            {i.nameSnapshot}
                            {view && <svg className="it-ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></svg>}
                          </a>
                        ) : (
                          <span className="it-nm">{i.nameSnapshot}</span>
                        )}
                        <span className="sub">
                          {p?.sku ? <span className="it-sku">{p.sku}</span> : null}
                          <span className="num">{baht(i.priceSatang)}/{p?.unit ?? "ชิ้น"}</span>
                          {!p && <i className="it-tag" data-item-gone>ลบสินค้าแล้ว</i>}
                          {p && !view && !p.isService && <i className="it-tag" data-item-off>ปิดการขาย</i>}
                        </span>
                      </span>
                      <span className="q">× {i.qty}</span>
                      <b className="num">{baht(i.priceSatang * i.qty)}</b>
                      {edit ? (
                        <a className="it-edit" href={edit} data-tip="แก้ไขสินค้า" aria-label={`แก้ไขสินค้า ${i.nameSnapshot}`} data-item-edit>{Icons.edit}</a>
                      ) : <span className="it-edit" aria-hidden="true" />}
                    </div>
                  );
                })}
              </div>
              <div className="totals">
                <div><span>ค่าสินค้า</span><b className="num">{baht(o.subtotalSatang)}</b></div>
                {o.discountSatang > 0 && (
                  <div id="drawerDiscount">
                    <span>ส่วนลดคูปอง {o.coupon ? <Link className="link" href={`/admin/coupons/${o.coupon.couponId}`}>{o.couponCode}</Link> : o.couponCode}</span>
                    <b className="num">−{baht(o.discountSatang)}</b>
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <div data-ship-row><span>{shipIc && o.shippingMethod !== "pickup" && <img className="ship-ic" src={shipIc} alt="" />}ค่าจัดส่ง ({o.shippingName}){o.remoteFeeSatang > 0 ? ` · รวมพื้นที่ห่างไกล ${baht(o.remoteFeeSatang)}` : ""}</span><b className="num">{o.shippingSatang ? baht(o.shippingSatang) : "ฟรี"}</b></div>
                {o.codFeeSatang > 0 && <div><span>ค่าธรรมเนียมเก็บเงินปลายทาง</span><b className="num">{baht(o.codFeeSatang)}</b></div>}
                <div className="g"><span>ยอดชำระ</span><b className="num">{baht(o.totalSatang)}</b></div>
              </div>
            </div>

            {tax && (
              <div className="box" id="taxBox">
                <h3>ขอใบกำกับภาษี</h3>
                <div className="l3-tax">
                  <b>{tax.name}</b>
                  <span>{tax.kind === "COMPANY" ? "นิติบุคคล" : "บุคคลธรรมดา"}{branchLabel(tax.kind, tax.branch) ? ` · ${branchLabel(tax.kind, tax.branch)}` : ""}</span>
                  <span>
                    เลขผู้เสียภาษี <span className="tid">{fmtTaxId(tax.taxId)}</span>{" "}
                    {isValidThaiTaxId(tax.taxId) ? <span className="chip gray">ตรวจแล้ว ✓</span> : <span className="chip bad">เลขไม่ถูกต้อง</span>}
                  </span>
                  <span className="sub">{tax.address}</span>
                </div>
                <div className="mini-acts">
                  <CopyButton text={`${tax.name}\nเลขประจำตัวผู้เสียภาษี ${tax.taxId}${branchLabel(tax.kind, tax.branch) ? ` (${branchLabel(tax.kind, tax.branch)})` : ""}\n${tax.address}`} done="คัดลอกข้อมูลใบกำกับภาษีแล้ว">
                    {ICON.copy} คัดลอก
                  </CopyButton>
                </div>
                <p className="l3-note" style={{ marginTop: 8 }}>ใบเสร็จที่ออกจากคำสั่งซื้อนี้จะออกในนามผู้ขอ พร้อมเลขผู้เสียภาษีและสาขา</p>
              </div>
            )}

            {mode === "edit" && editable ? (
              <div className="act" id="editBox">
                <h3>แก้ไขข้อมูลผู้รับ</h3>
                <EditOrderForm
                  orderNo={o.orderNo}
                  ret={ret}
                  cancelHref={here()}
                  init={{ name: o.customerName, phone: o.phone, email: o.email ?? "", addr: o.addressLine, sub: o.subdistrict, dist: o.district, prov: o.province, zip: o.postalCode, note: o.note ?? "" }}
                  tax={tax ? { want: true, ...tax } : null}
                  pickup={o.shippingMethod === "pickup"}
                />
              </div>
            ) : (
            <div className="box">
              <h3 style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                ผู้รับ
                {editable ? (
                  <a className="btn btn-ghost btn-sm" href={here("edit")} id="editBtn">แก้ไข</a>
                ) : (
                  <span className="sub" style={{ fontWeight: 400 }} id="editLocked">{SENT_STATES.includes(o.status) ? "จัดส่งแล้ว — แก้ไขไม่ได้" : "แก้ไขไม่ได้"}</span>
                )}
              </h3>
              <div className="kv">
                <span>ชื่อ</span><b>{o.customerName}</b>
                <span>โทร</span><a href={`tel:${tel}`} className="num" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>{formatPhone(o.phone)}</a>
                {o.email && (<><span>อีเมล</span><span style={{ color: "inherit" }}>{o.email}</span></>)}
                <span>ที่อยู่</span><span style={{ color: "inherit" }}>{addrText}</span>
              </div>
              <div className="mini-acts">
                <CopyButton text={`${o.customerName} ${formatPhone(o.phone)}\n${addrText}`} done="คัดลอกชื่อ เบอร์โทร และที่อยู่แล้ว">
                  {ICON.copy} คัดลอกที่อยู่
                </CopyButton>
                <a className="btn btn-outline btn-sm" href={`tel:${tel}`}>{ICON.phone} โทรหาลูกค้า</a>
              </div>
              {o.note && (
                <div className="note-box"><b>หมายเหตุจากลูกค้า:</b> {o.note}</div>
              )}
            </div>
            )}

            <div className="box inote">
              <h3>โน้ตภายใน <small>ลูกค้าไม่เห็น</small></h3>
              {notes.length > 0 && (
                <ul className="inote-list">
                  {[...notes].reverse().map((n) => (
                    <li key={n.id}>
                      {n.note}
                      <small>{fmt(n.createdAt)} · {n.admin?.displayName ?? "—"}</small>
                    </li>
                  ))}
                </ul>
              )}
              <form action={addOrderNote}>
                <input type="hidden" name="orderNo" value={o.orderNo} />
                <input type="hidden" name="ret" value={ret} />
                <label className="sr-only" htmlFor="noteText">เพิ่มโน้ตภายใน</label>
                <textarea id="noteText" name="text" required maxLength={500} placeholder="เช่น โทรยืนยันกับลูกค้าแล้ว รอโอนส่วนต่าง" style={{ border: "1.5px solid var(--c-line)", padding: "10px 12px", minHeight: 64, width: "100%", outline: "none", resize: "vertical" }} />
                <div className="row">
                  <span className="cnt">สูงสุด 500 ตัวอักษร</span>
                  <button className="btn btn-dark btn-sm" type="submit">บันทึกโน้ต</button>
                </div>
              </form>
            </div>

            {/* A25: งานที่ต้องทำของคำสั่งซื้อนี้ + ลิงก์ประวัติการแก้ไข (A29) */}
            <TaskPanel orderId={o.id} orderNo={o.orderNo} ret={here()} />

            <div className="box">
              <h3>ประวัติ</h3>
              <ul className="timeline">
                {[...o.events].reverse().map((ev) => (
                  <li key={ev.id} className={`t-${ev.type}`}>
                    {ev.type === "NOTE" ? `โน้ตภายใน: ${ev.note}` : ev.note ?? STATUS_LABEL[o.status]}
                    <small>{fmt(ev.createdAt)} · {ev.admin?.displayName ?? "ลูกค้า/ระบบ"}</small>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------- กล่องการจัดส่ง: ชื่อขนส่ง + เลขพัสดุคลิกไปเว็บขนส่ง (ลิงก์จาก /admin/settings/carriers) ---------- */
function ShipTrack({ carrier, trackingNo, carriers, health, owner }: {
  carrier: string | null; trackingNo: string | null; carriers: Carrier[]; health: CarrierHealth; owner: boolean;
}) {
  const c = findCarrier(carriers, carrier);
  const url = carrierTrackUrl(carriers, carrier, trackingNo);
  const h = c ? healthOf(health, c) : null;
  const warn = h && (h.status === "broken" || h.status === "moved");
  return (
    <div className="trk-box" data-ship-track>
      <div className="trk-carrier">
        {c && <i className="trk-dot" style={{ background: c.color }} aria-hidden="true" />}
        <span data-track-carrier>{carrier ?? "—"}</span>
      </div>
      {trackingNo && (
        <div className="trk-line">
          {url ? (
            <a className="trk-link num" href={url} target="_blank" rel="noopener noreferrer" data-track-link title={`เปิดหน้าติดตามพัสดุของ ${c?.name ?? carrier}`}>
              {trackingNo}
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
            </a>
          ) : (
            <b className="num">{trackingNo}</b>
          )}
          <CopyButton text={trackingNo} label="คัดลอกเลขพัสดุ" done={`คัดลอกเลขพัสดุ ${trackingNo} แล้ว`} className="icon-btn sm">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h10" /></svg>
          </CopyButton>
        </div>
      )}
      {trackingNo && url && (
        <a className="btn btn-outline btn-sm trk-open" href={url} target="_blank" rel="noopener noreferrer">ติดตามสถานะพัสดุ ↗</a>
      )}
      {trackingNo && !url && (
        <p className="sub trk-nolink" data-track-nolink>
          {c ? "เลขพัสดุรูปแบบนี้สร้างลิงก์ไม่ได้" : "ยังไม่มีลิงก์ติดตามของขนส่งนี้"}
          {owner && <> — <Link className="link" href="/admin/settings/carriers">{c ? "ดูการตั้งค่า" : "เพิ่มขนส่ง"}</Link></>}
        </p>
      )}
      {warn && (
        <p className="warn-box trk-warn" role="status" data-track-warn>
          ลิงก์ของ {c!.name} อาจใช้ไม่ได้ ({HEALTH_LABEL[h!.status]}){owner && <> — <Link className="link" href="/admin/settings/carriers">ตรวจ/แก้ลิงก์</Link></>}
        </p>
      )}
    </div>
  );
}
