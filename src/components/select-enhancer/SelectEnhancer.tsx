"use client";
// ช่องเลือก (<select>) ทุกช่อง (หลังบ้าน + หน้าร้าน/หน้าชำระเงิน): เปิดเป็นรายการตามธีมแทนรายการของเบราว์เซอร์/Windows
// variant "admin" = สไตล์ใน admin.css · "shop" = select-enhancer.css (คลาส .sx-shop) ใช้ตัวแปรสีหน้าร้าน + ธีมกลางคืน
// - ไม่เปลี่ยน HTML ของหน้าเดิม: ดักการกด (เมาส์/ปากกา) และปุ่ม Enter/Space/Alt+↓/F4 ที่ <select> แล้วแสดงรายการของเราเอง
//   เลือกแล้วตั้งค่าให้ <select> จริง + ส่ง event input/change → ฟอร์ม server action, onChange ของ React และฟอร์มที่ส่งเองทำงานเหมือนเดิม
// - อ่านตัวเลือกตอนเปิดทุกครั้ง (จึงไม่ต้องเฝ้าดู DOM) · ตัวเลือกเกิน 8 รายการมีช่องค้นหา · หัวกลุ่ม (optgroup) · ตัวที่ปิดใช้ · ✓ ตัวที่เลือก
// - มือถือ/แท็บเล็ต (สัมผัส) ใช้ตัวเลือกของเครื่องเหมือนเดิม (ใช้ง่ายกว่าบนจอเล็ก) · ไม่ใช้กับ select หลายค่า/size > 1/[data-native]
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Item = { i: number; value: string; label: string; disabled: boolean; group: string };
type Open = { sel: HTMLSelectElement; items: Item[]; current: number };

const SEARCH_MIN = 9;
const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

const eligible = (t: EventTarget | null): t is HTMLSelectElement =>
  t instanceof HTMLSelectElement && !t.multiple && t.size <= 1 && !t.disabled && !t.hasAttribute("data-native") && !t.closest("[data-native-selects]");

/** ตั้งค่าให้ <select> จริงแล้วส่ง event เหมือนผู้ใช้เลือกเอง (React onChange / ฟอร์มที่ส่งเองทำงาน) */
function applyChoice(sel: HTMLSelectElement, index: number) {
  if (sel.selectedIndex === index) return;
  sel.selectedIndex = index;
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

function readItems(sel: HTMLSelectElement): Item[] {
  return [...sel.options].map((o, i) => ({
    i,
    value: o.value,
    label: (o.label || o.textContent || "").trim() || "—",
    disabled: o.disabled || (o.parentElement instanceof HTMLOptGroupElement && o.parentElement.disabled),
    group: o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : "",
  }));
}

export function SelectEnhancer({ variant = "admin" }: { variant?: "admin" | "shop" }) {
  const [open, setOpenState] = useState<Open | null>(null);
  const openRef = useRef<Open | null>(null);
  const lastPointer = useRef<string>("mouse");
  const setOpen = useCallback((v: Open | null) => { openRef.current = v; setOpenState(v); }, []);

  const show = useCallback((sel: HTMLSelectElement) => {
    sel.focus({ preventScroll: true });
    setOpen({ sel, items: readItems(sel), current: sel.selectedIndex });
  }, [setOpen]);
  const close = useCallback((focus: boolean) => {
    const sel = openRef.current?.sel;
    setOpen(null);
    if (focus) sel?.focus({ preventScroll: true });
  }, [setOpen]);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => { lastPointer.current = e.pointerType || "mouse"; };
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0 || !eligible(e.target) || lastPointer.current === "touch") return;
      e.preventDefault(); // ไม่ให้รายการของเบราว์เซอร์เปิด
      if (openRef.current?.sel === e.target) close(false);
      else show(e.target);
    };
    const onKey = (e: KeyboardEvent) => {
      if (!eligible(e.target) || e.ctrlKey || e.metaKey) return;
      const k = e.key;
      if (k === "Enter" || k === " " || k === "F4" || (e.altKey && (k === "ArrowDown" || k === "ArrowUp"))) {
        // Enter ในช่องที่อยู่ในฟอร์ม GET ปกติไม่ทำอะไร → ใช้เปิดรายการ
        e.preventDefault();
        show(e.target);
      }
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [show, close]);

  useEffect(() => {
    if (!open) return;
    open.sel.setAttribute("aria-expanded", "true");
    return () => open.sel.removeAttribute("aria-expanded");
  }, [open]);

  if (!open) return null;
  return createPortal(<SelectPop key={`${open.sel.id || open.sel.name}-${open.current}-${open.items.length}`} o={open} close={close} variant={variant} />, document.body);
}

function SelectPop({ o, close, variant }: { o: Open; close: (focus: boolean) => void; variant: "admin" | "shop" }) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number; up: boolean } | null>(null);
  const hasSearch = o.items.length >= SEARCH_MIN;
  const shown = q ? o.items.filter((it) => norm(`${it.label} ${it.group}`).includes(norm(q))) : o.items;
  const firstOk = (from: number, dir: 1 | -1) => {
    for (let k = from; k >= 0 && k < shown.length; k += dir) if (!shown[k].disabled) return k;
    return -1;
  };
  const startAt = Math.max(0, shown.findIndex((it) => it.i === o.current));
  const [hi, setHi] = useState(() => (shown[startAt]?.disabled ? firstOk(0, 1) : startAt));
  const typed = useRef({ s: "", t: 0 });

  // ตำแหน่ง: ใต้ช่อง (พื้นที่ไม่พอ = ด้านบน) · กว้างอย่างน้อยเท่าช่อง · ขยับตามเมื่อเลื่อนหน้า
  useLayoutEffect(() => {
    const place = () => {
      const r = o.sel.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) { close(false); return; }
      const vw = window.innerWidth, vh = window.innerHeight;
      const width = Math.min(Math.max(r.width, 220), 420, vw - 16);
      const left = Math.max(8, Math.min(vw - width - 8, r.left));
      const below = vh - r.bottom - 12, above = r.top - 12;
      const up = below < 240 && above > below;
      const maxH = Math.max(160, Math.min(420, up ? above : below));
      setPos({ top: up ? r.top - 6 : r.bottom + 6, left, width, maxH, up });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [o.sel, close]);

  // โฟกัสหลังวางตำแหน่งแล้ว (ตอนซ่อนอยู่ โฟกัสไม่ได้)
  const ready = !!pos;
  useEffect(() => {
    if (ready) (hasSearch ? search.current : list.current)?.focus({ preventScroll: true });
  }, [ready, hasSearch]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || t === o.sel) return;
      close(false);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [hasSearch, o.sel, close]);

  // เลื่อนรายการให้เห็นตัวที่ไฮไลต์
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-k="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi, pos]);

  const choose = (it: Item | undefined) => {
    if (!it || it.disabled) return;
    close(true);
    applyChoice(o.sel, it.i);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (k === "Tab") { close(false); return; }
    if (k === "ArrowDown" || k === "ArrowUp") {
      e.preventDefault();
      const d = k === "ArrowDown" ? 1 : -1;
      const n = firstOk(hi < 0 ? (d === 1 ? 0 : shown.length - 1) : hi + d, d);
      if (n >= 0) setHi(n);
      return;
    }
    if (k === "Home" || k === "End") {
      if (hasSearch && e.target === search.current) return; // เลื่อนเคอร์เซอร์ในช่องค้นหา
      e.preventDefault();
      const n = k === "Home" ? firstOk(0, 1) : firstOk(shown.length - 1, -1);
      if (n >= 0) setHi(n);
      return;
    }
    if (k === "PageDown" || k === "PageUp") {
      e.preventDefault();
      const n = firstOk(Math.max(0, Math.min(shown.length - 1, hi + (k === "PageDown" ? 8 : -8))), k === "PageDown" ? 1 : -1);
      if (n >= 0) setHi(n);
      return;
    }
    if (k === "Enter") { e.preventDefault(); choose(shown[hi]); return; }
    // ไม่มีช่องค้นหา: พิมพ์ตัวอักษรเพื่อกระโดดไปตัวเลือกที่ขึ้นต้นด้วยคำนั้น
    if (!hasSearch && k.length === 1 && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const now = Date.now();
      typed.current = { s: (now - typed.current.t < 700 ? typed.current.s : "") + k.toLowerCase(), t: now };
      const n = shown.findIndex((it) => !it.disabled && norm(it.label).startsWith(typed.current.s));
      if (n >= 0) setHi(n);
    }
  };

  const listId = "sxList";
  const heads = shown.map((it, k) => (it.group && (k === 0 || shown[k - 1].group !== it.group) ? it.group : ""));
  return (
    <div
      ref={box} className={`sx-pop${variant === "shop" ? " sx-shop" : ""}${pos?.up ? " up" : ""}`} data-select-pop onKeyDown={onKey}
      style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH } : { visibility: "hidden" }}
    >
      {hasSearch && (
        <div className="sx-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            ref={search} type="search" value={q} placeholder="พิมพ์เพื่อค้นหา…" aria-label="ค้นหาตัวเลือก" aria-controls={listId} autoComplete="off"
            aria-activedescendant={hi >= 0 ? `sx-o-${hi}` : undefined}
            onChange={(e) => { const v = e.target.value; setQ(v); const f = v ? o.items.filter((it) => norm(`${it.label} ${it.group}`).includes(norm(v))) : o.items; setHi(f.findIndex((it) => !it.disabled)); }}
            data-sx-search
          />
          <span className="sx-count">{shown.length}/{o.items.length}</span>
        </div>
      )}
      <ul ref={list} id={listId} className="sx-list" role="listbox" tabIndex={-1} aria-label={o.sel.getAttribute("aria-label") || o.sel.labels?.[0]?.textContent || "ตัวเลือก"} aria-activedescendant={hi >= 0 ? `sx-o-${hi}` : undefined}>
        {shown.map((it, k) => {
          const head = heads[k];
          const cur = it.i === o.current;
          return (
            <li key={it.i} role="presentation">
              {head && <div className="sx-group" role="presentation">{head}</div>}
              <div
                id={`sx-o-${k}`} role="option" aria-selected={cur} aria-disabled={it.disabled || undefined} data-k={k} data-sx-opt data-value={it.value}
                className={`sx-opt${k === hi ? " hi" : ""}${cur ? " cur" : ""}${it.disabled ? " dis" : ""}${it.group ? " in" : ""}`}
                onMouseMove={() => { if (!it.disabled && k !== hi) setHi(k); }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(it)}
              >
                <span className="sx-lbl">{it.label}</span>
                {cur && <svg className="sx-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
              </div>
            </li>
          );
        })}
        {!shown.length && <li className="sx-none" role="presentation">ไม่พบตัวเลือกที่ตรงกับ “{q}”</li>}
      </ul>
    </div>
  );
}
