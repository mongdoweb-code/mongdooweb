"use client";
// หน้าต่าง "เลือกสินค้า" ของตัวแก้ไขเอกสารขาย: ค้นหา + กรองหมวด + รูป/ราคา/สต็อก · ติ๊กหลายรายการพร้อมจำนวน แล้วเพิ่มทีเดียว
// แป้นพิมพ์: พิมพ์ค้นหาได้ทันที · ↑↓ เลื่อน · Space/Enter ติ๊ก · Ctrl+Enter เพิ่มที่เลือก · Esc ปิด
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { money } from "@/lib/doc-calc";

export type PickProd = {
  id: string; sku: string; name: string; unit: string; price: number; service: boolean; off: boolean;
  cat?: string; stock?: number | null; out?: boolean; imgs?: string[];
};

const thumb = (key: string) => (/^https:\/\//i.test(key) ? key : `/media/${key.replace(/\.webp$/, "-sm.webp")}`);
const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();

export function ProductPicker({ products, inDoc, onAdd, onClose }: {
  products: PickProd[];
  /** productId → จำนวนที่อยู่ในเอกสารแล้ว (แสดงป้าย "มีในเอกสาร") */
  inDoc: Map<string, number>;
  onAdd: (picks: { p: PickProd; qty: number }[]) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [hideOff, setHideOff] = useState(true);
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState<"" | "name" | "price">("");
  const [allCats, setAllCats] = useState(false);
  const [catsOver, setCatsOver] = useState(false);
  const catsRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Map<string, number>>(new Map());
  const [hi, setHi] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // หมวดเรียงต่อกันตามจำนวนสินค้า (มากไปน้อย) · นับตามตัวกรอง "ซ่อนสินค้าที่ปิดขาย"/"เฉพาะที่มีสต็อก"
  const usable = (p: PickProd) => (!hideOff || !p.off) && (!inStock || !p.out);
  const cats = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) if (p.cat && usable(p)) m.set(p.cat, (m.get(p.cat) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "th"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, hideOff, inStock]);
  const catTotal = cats.reduce((n, [, k]) => n + k, 0) + products.filter((p) => !p.cat && usable(p)).length;

  const list = useMemo(() => {
    const words = norm(q).split(" ").filter(Boolean);
    return products
      .filter((p) => (usable(p) || sel.has(p.id)) && (!cat || p.cat === cat))
      .filter((p) => {
        if (!words.length) return true;
        const hay = norm(`${p.sku} ${p.name} ${p.cat ?? ""}`);
        return words.every((w) => hay.includes(w));
      })
      .sort(sort === "name" ? (a, b) => a.name.localeCompare(b.name, "th") : sort === "price" ? (a, b) => (a.price || Infinity) - (b.price || Infinity) : () => 0)
      .slice(0, 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, q, cat, hideOff, inStock, sort, sel]);

  // มือถือ: ชิปหมวดแสดง 2 แถวแรก + ปุ่ม "ดูหมวดทั้งหมด" (เฉพาะตอนล้นจริง)
  useEffect(() => {
    const el = catsRef.current;
    if (!el) return;
    const check = () => setCatsOver(el.scrollHeight > el.clientHeight + 2);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cats.length, allCats]);

  // ตั้งค่าครั้งเดียวตอนเปิด (onClose จากหน้าแม่เปลี่ยนทุกครั้งที่ render — ใช้ผ่าน ref ไม่งั้นล็อก/ปลดล็อกการเลื่อนหน้าซ้ำ ๆ จนปุ่มขยับ)
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    search.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", esc);
    document.body.classList.add("modal-open");
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.classList.remove("modal-open");
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi]);

  const toggle = (p: PickProd) =>
    setSel((m) => {
      const n = new Map(m);
      if (n.has(p.id)) n.delete(p.id);
      else n.set(p.id, 1);
      return n;
    });
  const setQty = (id: string, qty: number) =>
    setSel((m) => {
      const n = new Map(m);
      if (qty <= 0) n.delete(id);
      else n.set(id, Math.min(99999, qty));
      return n;
    });

  const add = () => {
    if (!sel.size) return;
    const byId = new Map(products.map((p) => [p.id, p]));
    onAdd([...sel.entries()].flatMap(([id, qty]) => (byId.get(id) ? [{ p: byId.get(id)!, qty }] : [])));
  };
  const total = [...sel.entries()].reduce((s, [id, qty]) => s + (products.find((p) => p.id === id)?.price ?? 0) * qty, 0);

  return (
    <div className="pp-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pp" role="dialog" aria-modal="true" aria-labelledby="pp-t"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            add();
            return;
          }
          const t = e.target as HTMLElement;
          if (t.tagName === "INPUT" && t !== search.current) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(list.length - 1, h + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
          else if (e.key === "Enter" && list[hi]) { e.preventDefault(); toggle(list[hi]); }
        }}>
        <div className="pp-head">
          <h2 id="pp-t">เลือกสินค้า</h2>
          <button type="button" className="icon-btn" aria-label="ปิด" onClick={onClose}>✕</button>
        </div>
        <div className="pp-tools">
          <input ref={search} type="search" value={q} placeholder="ค้นหาชื่อ รหัสสินค้า หรือหมวด (พิมพ์หลายคำได้)" aria-label="ค้นหาสินค้า" aria-controls="pp-list"
            onChange={(e) => { setQ(e.target.value); setHi(0); }} />
          <div className="pp-opts">
            <label className="chk-row"><input type="checkbox" checked={hideOff} onChange={(e) => setHideOff(e.target.checked)} /> ซ่อนสินค้าที่ปิดขาย</label>
            <label className="chk-row"><input type="checkbox" checked={inStock} data-pp-instock onChange={(e) => { setInStock(e.target.checked); setHi(0); }} /> เฉพาะที่มีสต็อก</label>
            <div className="pp-sort" role="group" aria-label="เรียงลำดับ">
              {([["", "แนะนำ"], ["name", "ชื่อ"], ["price", "ราคา"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={sort === v} data-pp-sort={v || "default"} onClick={() => { setSort(v); setHi(0); }}>{l}</button>
              ))}
            </div>
          </div>
        </div>
        <div className={`pp-cats${allCats ? " all" : ""}`} ref={catsRef} id="pp-cats" role="group" aria-label="กรองตามหมวด">
          <button type="button" aria-pressed={!cat} data-pp-cat="" style={{ "--i": 0 } as CSSProperties} onClick={() => { setCat(""); setHi(0); }}>ทุกหมวด <span>{catTotal}</span></button>
          {cats.map(([c, n], k) => (
            <button key={c} type="button" aria-pressed={cat === c} data-pp-cat={c} style={{ "--i": Math.min(k + 1, 24) } as CSSProperties} onClick={() => { setCat(cat === c ? "" : c); setHi(0); }}>{c} <span>{n}</span></button>
          ))}
          {cat && !cats.some(([c]) => c === cat) && <button type="button" aria-pressed data-pp-cat={cat} onClick={() => setCat("")}>{cat} <span>0</span></button>}
        </div>
        {(catsOver || allCats) && (
          <button type="button" className="pp-more" aria-expanded={allCats} aria-controls="pp-cats" data-pp-more onClick={() => setAllCats((v) => !v)}>
            {allCats ? "ย่อหมวด" : `ดูหมวดทั้งหมด (${cats.length})`}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        )}
        <ul key={`${cat}|${sort}|${inStock}`} className="pp-list" id="pp-list" ref={listRef} role="listbox" aria-multiselectable="true" aria-label="รายการสินค้า">
          {list.map((p, i) => {
            const on = sel.has(p.id);
            const qty = sel.get(p.id) ?? 1;
            const have = inDoc.get(p.id);
            const short = on && p.stock != null && qty > p.stock;
            return (
              <li key={p.id} data-i={i} style={{ "--i": Math.min(i, 12) } as CSSProperties} role="option" aria-selected={on} className={`pp-row${on ? " on" : ""}${i === hi ? " hi" : ""}`}
                onMouseEnter={() => setHi(i)}>
                <label className="pp-pick">
                  <input type="checkbox" checked={on} onChange={() => toggle(p)} aria-label={`เลือก ${p.sku} ${p.name}`} />
                  <span className="pp-img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.imgs?.[0] ? <img src={thumb(p.imgs[0])} alt="" loading="lazy" /> : <span aria-hidden="true">—</span>}
                  </span>
                  <span className="pp-info">
                    <b>{p.name}</b>
                    <span className="sub">
                      {p.sku}{p.cat ? ` · ${p.cat}` : ""}
                      {p.service ? " · ค่าบริการ" : ""}
                    </span>
                    <span className="pp-tags">
                      {p.off && <i className="t-off">ปิดขายหน้าเว็บ</i>}
                      {p.out && <i className="t-out">หมด</i>}
                      {p.stock != null && !p.out && <i className={p.stock <= 5 ? "t-low" : ""}>คงเหลือ {p.stock.toLocaleString("th-TH")}</i>}
                      {have ? <i className="t-in">มีในเอกสารแล้ว ×{have}</i> : null}
                    </span>
                  </span>
                </label>
                <span className="pp-price">{p.price ? `฿${money(p.price)}` : <i className="t-ask">สอบถามราคา</i>}<small>/{p.unit}</small></span>
                {on ? (
                  <span className="pp-qty">
                    <button type="button" aria-label={`ลดจำนวน ${p.sku}`} onClick={() => setQty(p.id, qty - 1)}>−</button>
                    <input inputMode="numeric" value={qty} aria-label={`จำนวน ${p.sku}`} onChange={(e) => setQty(p.id, Math.max(0, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 0)))} />
                    <button type="button" aria-label={`เพิ่มจำนวน ${p.sku}`} onClick={() => setQty(p.id, qty + 1)}>+</button>
                    {short && <small className="err-msg">เกินสต็อก ({p.stock})</small>}
                  </span>
                ) : <span className="pp-qty-ph" />}
              </li>
            );
          })}
          {!list.length && <li className="pp-none">ไม่พบสินค้า “{q}”{cat ? ` ในหมวด ${cat}` : ""} — ปิดหน้าต่างนี้แล้วพิมพ์ชื่อรายการเองได้</li>}
        </ul>
        {sel.size > 0 && (
          <div className="pp-tray" data-pp-tray aria-label="สินค้าที่เลือก">
            {[...sel.entries()].map(([id, n]) => {
              const p = products.find((x) => x.id === id);
              return p ? (
                <span key={id} className="pp-chip">
                  <span className="pp-chip-t">{p.name}</span><b>×{n}</b>
                  <button type="button" aria-label={`เอา ${p.name} ออก`} onClick={() => setQty(id, 0)}>✕</button>
                </span>
              ) : null;
            })}
          </div>
        )}
        <div className="pp-foot">
          <span>{list.length >= 200 ? "แสดง 200 รายการแรก — พิมพ์ค้นหาเพื่อจำกัดผล" : `${list.length} รายการ`} · เลือกแล้ว <b>{sel.size}</b> รายการ{sel.size ? ` · ประมาณ ฿${money(total)}` : ""}</span>
          <span className="spacer" />
          {sel.size > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSel(new Map())}>ล้างที่เลือก</button>}
          <button type="button" className="btn btn-outline" onClick={onClose}>ยกเลิก</button>
          <button type="button" className="btn btn-primary" disabled={!sel.size} onClick={add}>เพิ่ม {sel.size || ""} รายการ</button>
        </div>
      </div>
    </div>
  );
}
