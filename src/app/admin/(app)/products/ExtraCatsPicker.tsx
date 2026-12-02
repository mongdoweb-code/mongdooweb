"use client";
// หมวดเพิ่มเติมของสินค้า (สินค้าหนึ่งรายการอยู่ได้หลายหมวด): ชิปของหมวดที่เลือก + รายการติ๊กพร้อมช่องค้นหา
// ส่งค่าเป็น JSON array ของ id ใน <input name="extraCats"> · หมวดหลักเลือกที่ช่อง "หมวดหลัก" (ไม่อยู่ในรายการนี้)
import { useEffect, useMemo, useRef, useState } from "react";
import { EXTRA_CATS_MAX } from "@/lib/product-cats";

type Cat = { id: string; name: string; active?: boolean };

export function ExtraCatsPicker({ categories, primary, init, onMakePrimary }: { categories: Cat[]; primary: string; init: string[]; onMakePrimary: (id: string, oldPrimary: string) => void }) {
  const [sel, setSel] = useState<string[]>(() => init.filter((x) => x !== primary));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // หมวดหลักที่เปลี่ยนไปเป็นหมวดที่ติ๊กไว้ → เอาออกจากหมวดเพิ่มเติม
  const shown = sel.filter((x) => x !== primary);
  const name = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return categories.filter((c) => c.id !== primary && (!t || c.name.toLowerCase().includes(t)));
  }, [categories, primary, q]);
  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= EXTRA_CATS_MAX ? x : [...x, id]));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="field xc" ref={box} data-extra-cats>
      <span className="lbl" id="xcLbl">หมวดเพิ่มเติม <small className="sub">(สินค้าแสดงในหมวดเหล่านี้ด้วย · สูงสุด {EXTRA_CATS_MAX})</small></span>
      <input type="hidden" name="extraCats" value={JSON.stringify(shown)} />
      <div className="xc-chips" aria-labelledby="xcLbl">
        {shown.map((id) => (
          <span key={id} className="xc-chip" data-xc-chip={id}>
            {name(id)}
            <button type="button" className="xc-up" onClick={() => { onMakePrimary(id, primary); setSel((x) => [...x.filter((y) => y !== id), primary]); }} aria-label={`ตั้ง ${name(id)} เป็นหมวดหลัก`} data-tip="ตั้งเป็นหมวดหลัก">★</button>
            <button type="button" className="xc-x" onClick={() => toggle(id)} aria-label={`เอา ${name(id)} ออก`}>×</button>
          </span>
        ))}
        <button type="button" className="xc-add" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-xc-add>+ เพิ่มหมวด</button>
      </div>
      {open && (
        <div className="xc-pop" role="dialog" aria-label="เลือกหมวดเพิ่มเติม">
          <input type="search" className="xc-q" placeholder="ค้นหาหมวด…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus aria-label="ค้นหาหมวด" data-xc-q />
          <ul className="xc-list">
            {list.map((c) => {
              const on = shown.includes(c.id);
              return (
                <li key={c.id}>
                  <label className={on ? "on" : ""}>
                    <input type="checkbox" checked={on} disabled={!on && shown.length >= EXTRA_CATS_MAX} onChange={() => toggle(c.id)} data-xc-opt={c.id} />
                    <span>{c.name}{c.active === false && <small className="sub"> (ปิดอยู่)</small>}</span>
                  </label>
                </li>
              );
            })}
            {!list.length && <li className="xc-none">ไม่พบหมวด</li>}
          </ul>
          <div className="xc-foot"><span className="sub">เลือกแล้ว {shown.length}</span><button type="button" className="btn btn-dark btn-sm" onClick={() => setOpen(false)}>เสร็จ</button></div>
        </div>
      )}
    </div>
  );
}
