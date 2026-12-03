"use client";
// "ซื้อคู่กัน" หน้าสินค้า: ติ๊กเลือกอุปกรณ์ → รวมราคา → "ใส่ตะกร้าทั้งชุด" (สินค้านี้ + ที่เลือก) · การ์ดแต่ละใบยังกดใส่ตะกร้าทีละชิ้นได้
// ใส่ตะกร้าผ่าน window.mdwCart (public/js/shell.js) · ราคาปัจจุบัน (ลดตามเวลา) จาก mdwCart.price ถ้ามี
// บันทึกการกดเพื่อดูผลในหลังบ้าน (POST /api/pairs/event ผ่าน sendBeacon — ไม่เก็บข้อมูลส่วนตัว)
import { useEffect, useMemo, useState } from "react";
import { formatBaht } from "../../_components/format";
import { canBuy, phClass } from "../../_components/ProductCard";
import type { CatalogItem } from "@/lib/storefront";
import type { PairKind } from "@/lib/pairs";

type Item = { item: CatalogItem; reason: string; source: PairKind };
type MdwCart = { add: (id: string, qty?: number, mode?: string) => boolean; price?: (id: string) => number | null; open?: () => void };
const cart = () => (typeof window !== "undefined" ? (window as unknown as { mdwCart?: MdwCart }).mdwCart : undefined);

function track(product: string, items: Item[], bundle: boolean) {
  try {
    const body = JSON.stringify({ product, bundle, items: items.map((x) => ({ slug: x.item.id, source: x.source })) });
    if (!navigator.sendBeacon?.("/api/pairs/event", new Blob([body], { type: "application/json" })))
      void fetch("/api/pairs/event", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {
    /* ไม่ต้องรบกวนลูกค้า */
  }
}

export function PairBundle({ main, items, title, sub }: { main: CatalogItem; items: Item[]; title: string; sub: string }) {
  const buyable = items.filter((x) => canBuy(x.item));
  // เลือกไว้ก่อน: ที่ร้านปักหมุด + หม้อแปลงตรงรุ่น (อุปกรณ์ที่ต้องใช้จริง)
  const [on, setOn] = useState<Set<string>>(() => new Set(buyable.filter((x) => x.source === "pin" || x.source === "psu").map((x) => x.item.id)));
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [done, setDone] = useState("");
  const mainOk = canBuy(main);

  // ราคาปัจจุบันจากตะกร้า (คิดราคาลดตามเวลาแบบเดียวกับตะกร้า)
  useEffect(() => {
    const read = () => {
      const c = cart();
      if (!c?.price) return false;
      const next: Record<string, number> = {};
      for (const p of [main, ...items.map((x) => x.item)]) {
        const v = c.price(p.id);
        if (typeof v === "number" && v > 0) next[p.id] = v;
      }
      setPrices(next);
      return true;
    };
    if (read()) return;
    const t = setInterval(() => read() && clearInterval(t), 400);
    return () => clearInterval(t);
  }, [main, items]);

  const price = (p: CatalogItem) => prices[p.id] ?? p.price;
  const chosen = buyable.filter((x) => on.has(x.item.id));
  const accSum = chosen.reduce((s, x) => s + price(x.item), 0);
  const total = (mainOk ? price(main) : 0) + accSum;
  const count = chosen.length + (mainOk ? 1 : 0);
  const toggle = (id: string) => setOn((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const addAll = () => {
    const c = cart();
    if (!c) return;
    let n = 0;
    if (mainOk && c.add(main.id, 1, "silent")) n++;
    for (const x of chosen) if (c.add(x.item.id, 1, "silent")) n++;
    if (chosen.length) track(main.id, chosen, true);
    setDone(n ? `ใส่ตะกร้าแล้ว ${n} รายการ` : "");
    if (n) c.open?.();
  };
  const addOne = (x: Item) => {
    const c = cart();
    if (c?.add(x.item.id, 1, "open")) track(main.id, [x], false);
  };

  const list = useMemo(() => items, [items]);
  return (
    <section className="pdp-related pdp-pair pb" aria-labelledby="pair-h" data-pair-bundle>
      <div className="sec-head">
        <h2 className="sec-title" id="pair-h">{title}</h2>
        {sub && <p className="sec-sub">{sub}</p>}
      </div>
      <div className="pb-grid">
        <ul className="pb-items">
          <li className="pb-it pb-main" data-pair-main>
            <span className="pb-tick on" aria-hidden="true">✓</span>
            <div className="pb-ph">{main.img ? <img src={main.img} alt="" width={160} height={160} loading="lazy" decoding="async" /> : <div className={phClass(main)} />}</div>
            <span className="pb-tag">สินค้านี้</span>
            <b className="pb-nm">{main.name}</b>
            <span className="pb-pr">{main.price > 0 ? formatBaht(price(main)) : "สอบถามราคา"}</span>
          </li>
          {list.map((x) => {
            const ok = canBuy(x.item);
            const href = `/product/${encodeURIComponent(x.item.id)}`;
            const id = `pb-${x.item.id}`;
            return (
              <li key={x.item.id} className={`pb-it${on.has(x.item.id) && ok ? " is-on" : ""}${ok ? "" : " is-off"}`} data-pair-item={x.item.id} data-pair-source={x.source}>
                <span className="pb-plus" aria-hidden="true">+</span>
                <input type="checkbox" id={id} className="pb-chk" checked={ok && on.has(x.item.id)} disabled={!ok} onChange={() => toggle(x.item.id)} aria-label={`เลือก ${x.item.name}`} />
                <label htmlFor={id} className="pb-tick" aria-hidden="true">✓</label>
                <a className="pb-ph" href={href} tabIndex={-1} aria-hidden="true">{x.item.img ? <img src={x.item.img} alt="" width={160} height={160} loading="lazy" decoding="async" /> : <div className={phClass(x.item)} />}</a>
                {x.reason && <span className="pb-note">{x.reason}</span>}
                <a className="pb-nm" href={href}>{x.item.name}</a>
                <span className="pb-pr">{formatBaht(price(x.item))}</span>
                {ok && (
                  <button type="button" className="pb-one" onClick={() => addOne(x)} aria-label={`ใส่ตะกร้าเฉพาะ ${x.item.name}`}>ใส่ตะกร้า</button>
                )}
              </li>
            );
          })}
        </ul>
        <aside className="pb-sum" aria-live="polite">
          {mainOk && <div className="pb-row"><span>สินค้านี้</span><b>{formatBaht(price(main))}</b></div>}
          <div className="pb-row"><span>อุปกรณ์ {chosen.length} รายการ</span><b>{formatBaht(accSum)}</b></div>
          <div className="pb-row pb-total"><span>รวม</span><b data-pair-total>{formatBaht(total)}</b></div>
          <button type="button" className="btn btn-primary pb-add" onClick={addAll} disabled={!count} data-pair-add-all>
            🛒 ใส่ตะกร้าทั้งชุด ({count} ชิ้น)
          </button>
          <small className="pb-hint">{done || "ติ๊กเลือก/ไม่เลือกได้ · การ์ดแต่ละใบกดใส่ตะกร้าทีละชิ้นได้"}</small>
        </aside>
      </div>
    </section>
  );
}
