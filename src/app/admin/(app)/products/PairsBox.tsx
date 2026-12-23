"use client";
import "./pairs.css";
// กล่อง "ซื้อคู่กัน" ในหน้าแก้ไขสินค้า: โหมด (อัตโนมัติ/ผสม/กำหนดเอง/ปิด) · ปักหมุดสินค้า + ข้อความบนการ์ด · เรียงลำดับ
// · ซ่อนคู่อัตโนมัติที่ไม่ต้องการ · "ใส่คู่กลับด้วย" · ตัวอย่างสิ่งที่หน้าร้านจะแสดง
// ส่งค่าเป็น JSON ใน <input name="pairs"> (saveProduct ตรวจซ้ำ: id ต้องมีจริง, ≤ 8 ปักหมุด)
import Link from "@/app/admin/_components/AdminLink";
import { useMemo, useState } from "react";
import { PAIR_MODES, PAIR_MODE_HINT, PAIR_MODE_LABEL, PIN_MAX, type PairKind, type PairMode, type ProductPairs } from "@/lib/pairs";

export type PairProductLite = { id: string; slug: string; name: string; sku: string; img: string | null; price: number; ok: boolean };
export type PairsBoxData = {
  value: ProductPairs;
  /** คู่อัตโนมัติของสินค้านี้ตามตั้งค่าร้านปัจจุบัน (ยังไม่หักที่ซ่อน) */
  auto: { id: string; reason: string; source: PairKind }[];
  products: PairProductLite[];
  max: number;
  /** ร้านปิดซื้อคู่กันทั้งร้าน */
  shopOff: boolean;
};

const SOURCE_LABEL: Record<string, string> = { psu: "แรงดันตรงรุ่น", remote: "รีโมท", shrink: "กันน้ำ", cobuy: "ลูกค้าซื้อคู่กัน", fill: "หมวดเดียวกัน", pin: "ปักหมุด" };
const baht = (n: number) => (n > 0 ? `฿${n.toLocaleString("th-TH")}` : "สอบถามราคา");

export function PairsBox({ selfId, data }: { selfId: string; data: PairsBoxData }) {
  const [mode, setMode] = useState<PairMode>(data.value.mode);
  const [pins, setPins] = useState(data.value.pins);
  const [hide, setHide] = useState<string[]>(data.value.hide);
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const pinned = useMemo(() => new Set(pins.map((x) => x.id)), [pins]);
  const usePins = mode === "mix" || mode === "manual";
  const useAuto = mode === "auto" || mode === "mix";

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return data.products.filter((p) => p.id !== selfId && !pinned.has(p.id) && (p.name.toLowerCase().includes(t) || p.sku.toLowerCase().includes(t))).slice(0, 8);
  }, [q, data.products, selfId, pinned]);

  const pin = (id: string, note = "") => {
    if (pins.length >= PIN_MAX || pinned.has(id)) return;
    setPins([...pins, { id, note }]);
    setHide(hide.filter((x) => x !== id));
    if (mode === "auto" || mode === "off") setMode("mix");
    setQ("");
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= pins.length) return;
    const n = [...pins];
    [n[i], n[j]] = [n[j], n[i]];
    setPins(n);
  };

  // ตัวอย่างหน้าร้าน (ประมาณจากข้อมูลตอนเปิดหน้า)
  const preview: { id: string; label: string }[] = [];
  if (!data.shopOff && mode !== "off") {
    if (usePins) for (const x of pins) { const p = byId.get(x.id); if (p?.ok && preview.length < data.max) preview.push({ id: x.id, label: p.name }); }
    if (useAuto) for (const a of data.auto) {
      if (preview.length >= data.max) break;
      const p = byId.get(a.id);
      if (p?.ok && !hide.includes(a.id) && !preview.some((x) => x.id === a.id)) preview.push({ id: a.id, label: p.name });
    }
  }
  const value: ProductPairs = { mode, pins, hide };

  return (
    <div className="box pr-box" id="sec-pairs" data-pairs-box>
      <input type="hidden" name="pairs" value={JSON.stringify(value)} />
      <h3>ซื้อคู่กัน <Link className="pr-set" href="/admin/products/pairs">ตั้งค่าทั้งร้าน →</Link></h3>
      {data.shopOff && <p className="pr-warn">ตอนนี้ปิด &quot;ซื้อคู่กัน&quot; ทั้งร้านอยู่ — เปิดได้ที่ ตั้งค่าทั้งร้าน</p>}
      <div className="pr-modes" role="radiogroup" aria-label="โหมดซื้อคู่กัน">
        {PAIR_MODES.map((m) => (
          <label key={m} className={`pr-mode${mode === m ? " on" : ""}`} data-pair-mode={m}>
            <input type="radio" name="pairModeUi" value={m} checked={mode === m} onChange={() => setMode(m)} />
            <b>{PAIR_MODE_LABEL[m]}</b>
            <small>{PAIR_MODE_HINT[m]}</small>
          </label>
        ))}
      </div>

      {mode !== "off" && (
        <div className="pr-sec">
          {usePins && <>
          <h4>ปักหมุด ({pins.length}/{PIN_MAX}) <small>ขึ้นก่อนเสมอ · ข้อความบนการ์ดแก้ได้</small></h4>
          {pins.length === 0 && <p className="pr-empty">ยังไม่มีรายการ — ค้นหาสินค้าด้านล่าง หรือกด 📌 ที่รายการอัตโนมัติ</p>}
          <ul className="pr-list">
            {pins.map((x, i) => {
              const p = byId.get(x.id);
              return (
                <li key={x.id} className={`pr-item pin${p?.ok ? "" : " bad"}`} data-pair-pin={x.id}>
                  <Thumb p={p} />
                  <div className="pr-nm">
                    <b>{p?.name ?? "สินค้าถูกลบแล้ว"}</b>
                    <small>{p ? `${p.sku} · ${baht(p.price)}` : ""}{p && !p.ok && <em className="pr-bad"> · หมด/ปิดขาย — ไม่แสดงหน้าร้าน</em>}</small>
                    <input
                      className="pr-note" placeholder="ข้อความบนการ์ด เช่น หม้อแปลง AC24V สำหรับรุ่นนี้" maxLength={60} value={x.note}
                      aria-label={`ข้อความบนการ์ดของ ${p?.name ?? ""}`}
                      onChange={(e) => setPins(pins.map((y, k) => (k === i ? { ...y, note: e.target.value } : y)))}
                    />
                  </div>
                  <div className="pr-acts">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="เลื่อนขึ้น">↑</button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === pins.length - 1} aria-label="เลื่อนลง">↓</button>
                    <button type="button" onClick={() => setPins(pins.filter((_, k) => k !== i))} aria-label="เอาออก" data-pair-unpin>✕</button>
                  </div>
                </li>
              );
            })}
          </ul>
          </>}
          {pins.length < PIN_MAX && (
            <div className="pr-add">
              <span aria-hidden="true">＋</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={usePins ? "ค้นหาสินค้าด้วยชื่อหรือรหัส แล้วกดเพื่อปักหมุด" : "ปักหมุดสินค้าเอง: ค้นหาด้วยชื่อหรือรหัส (เปลี่ยนเป็นโหมดผสมให้)"} aria-label="ค้นหาสินค้าที่จะปักหมุด" data-pair-search
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (results[0]) pin(results[0].id); } }} />
              {results.length > 0 && (
                <ul className="pr-results" role="listbox">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => pin(p.id)} data-pair-result={p.id}>
                        <Thumb p={p} /> <span><b>{p.name}</b><small>{p.sku} · {baht(p.price)}{p.ok ? "" : " · หมด/ปิดขาย"}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {useAuto && (
        <div className="pr-sec">
          <h4>ระบบเลือกให้ {mode === "mix" ? "(เติมต่อจากที่ปักหมุด)" : ""} <small>ตามตั้งค่าร้าน · ซ่อนรายการที่ไม่ต้องการได้</small></h4>
          {data.auto.length === 0 && <p className="pr-empty">ไม่มีคู่อัตโนมัติสำหรับสินค้านี้ — ปักหมุดเองได้ (เปลี่ยนเป็นโหมดผสม)</p>}
          <ul className="pr-list">
            {data.auto.filter((a) => !pinned.has(a.id)).map((a) => {
              const p = byId.get(a.id);
              const hidden = hide.includes(a.id);
              return (
                <li key={a.id} className={`pr-item${hidden ? " hid" : ""}`} data-pair-auto={a.id}>
                  <Thumb p={p} />
                  <div className="pr-nm">
                    <b>{p?.name}</b>
                    <small>{a.reason && <>{a.reason} · </>}<span className={`pr-why w-${a.source}`}>{SOURCE_LABEL[a.source] ?? a.source}</span>{hidden && " · ซ่อนไว้ — จะไม่แสดงกับสินค้านี้"}</small>
                  </div>
                  <div className="pr-acts">
                    {!hidden && <button type="button" className="pr-txt" onClick={() => pin(a.id, a.reason)} data-pair-pin-auto>📌 ปักหมุด</button>}
                    <button type="button" className="pr-txt" onClick={() => setHide(hidden ? hide.filter((x) => x !== a.id) : [...hide, a.id])} data-pair-hide>{hidden ? "แสดง" : "ซ่อน"}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <label className="chk-row pr-back">
        <input type="checkbox" name="pairBack" disabled={!usePins || !pins.length} /> ＋ ใส่คู่กลับด้วย (สินค้าที่ปักหมุดไว้ จะแสดงสินค้านี้ในซื้อคู่กันของตัวเอง)
      </label>
      <p className="pr-pv" data-pair-preview>
        <b>หน้าร้านจะแสดง:</b> {preview.length ? preview.map((x) => x.label).join(" · ") : "— ไม่แสดงส่วนซื้อคู่กัน —"}
      </p>
    </div>
  );
}

function Thumb({ p }: { p?: PairProductLite }) {
  return p?.img ? (
    // eslint-disable-next-line @next/next/no-img-element -- รูปย่อจาก /media
    <img className="pr-th" src={p.img} alt="" width={40} height={40} loading="lazy" />
  ) : (
    <span className="pr-th" aria-hidden="true" />
  );
}
