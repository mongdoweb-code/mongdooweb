"use client";
// หน้าคำสั่งซื้อ: สวิตช์ แสดง/ซ่อน "กราฟยอดขาย 7 วัน" และ "รายละเอียดยอดรวม" (จำนวน · ค่าส่ง · หมายเหตุใต้การ์ดยอดรวม)
// แบบเดียวกับสวิตช์ "ซ่อนใบที่ยกเลิก" ของเอกสารขาย — เปลี่ยนทันที (data-* บน #page-orders) + จำค่าในคุกกี้ (server อ่านตอนเปิดหน้า ไม่กระพริบ)
import { useState } from "react";

const ORDERS_VIEW_COOKIE = "mdw_orders_view"; // หน้าคำสั่งซื้อ (page.tsx) อ่านชื่อเดียวกัน
type View = { chart: boolean; sum: boolean };

function save(v: View) {
  try {
    document.cookie = `${ORDERS_VIEW_COOKIE}=${v.chart ? "c1" : "c0"}.${v.sum ? "s1" : "s0"}; path=/admin; max-age=${365 * 864e2}; samesite=lax`;
  } catch {}
  const el = document.getElementById("page-orders");
  if (el) {
    el.toggleAttribute("data-hide-chart", !v.chart);
    el.toggleAttribute("data-hide-sumstats", !v.sum);
  }
}

function Sw({ on, label, onClick, id }: { on: boolean; label: string; onClick: () => void; id: string }) {
  return (
    <button type="button" className={`void-tg${on ? " on" : ""}`} role="switch" aria-checked={on} onClick={onClick} data-ov={id} title={on ? `กดเพื่อซ่อน${label}` : `กดเพื่อแสดง${label}`}>
      <span className="void-sw" aria-hidden="true"><i /></span>
      <span className="void-lbl">{on ? "แสดง" : "ซ่อน"}{label}</span>
    </button>
  );
}

export function OrdersViewToggles({ initial }: { initial: View }) {
  const [v, setV] = useState(initial);
  const set = (p: Partial<View>) => { const n = { ...v, ...p }; setV(n); save(n); };
  return (
    <div className="ov-bar" role="group" aria-label="แสดง/ซ่อนส่วนของหน้า">
      <Sw id="chart" on={v.chart} label="กราฟยอดขาย 7 วัน" onClick={() => set({ chart: !v.chart })} />
      <Sw id="sum" on={v.sum} label="รายละเอียดยอดรวม" onClick={() => set({ sum: !v.sum })} />
    </div>
  );
}
