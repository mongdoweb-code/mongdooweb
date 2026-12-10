"use client";
// โครงหน้าตั้งค่าร้าน: แท็บหมวด + ค้นหาการตั้งค่า + แถบบันทึกติดล่างจอ
// - กล่องทุกกล่องมี data-set-tab → CSS ซ่อนกล่องที่ไม่อยู่ในแท็บที่เลือก (ช่องที่ซ่อนยังอยู่ในฟอร์ม ส่งค่าตามปกติ)
// - #hash (เช่น /admin/settings#watermark) เปิดแท็บของกล่องนั้นให้อัตโนมัติ แล้วเลื่อนไปที่กล่อง
// - ช่องที่ผิด (เบราว์เซอร์ตรวจ required / เซิร์ฟเวอร์ส่ง fields กลับ) อยู่แท็บอื่น → สลับไปแท็บนั้นให้
// - นับช่องที่แก้ไขจาก event input/change ของฟอร์ม (ไม่ใช้ MutationObserver ทั้งหน้า)
import { useCallback, useEffect, useRef, useState } from "react";
import { SAVE_EVENT, type SaveNotice } from "../../_components/save-notify";
import { SET_TABS, type SetTab } from "./settings-tabs";

const ICON: Record<string, string> = {
  shop: "M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6",
  pay: "M2 6h20v12H2zM2 10h20M6 15h4",
  ship: "M1 6h13v10H1zM14 10h4l3 3v3h-7M5 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  front: "M3 4h18v12H3zM8 20h8M12 16v4",
  docs: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6",
  notify: "M18 16V11a6 6 0 10-12 0v5l-2 2h16zM10 20a2 2 0 004 0",
  email: "M3 5h18v14H3zM3 6l9 7 9-7",
  admin: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  all: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
};

/** ฟอร์มที่แถบล่างดูแล (ฟอร์มอื่น เช่น รูปแบบเมนู / ส่งอีเมลทดสอบ มีปุ่มของตัวเอง) */
const TRACKED = ["settingsMain", "checkoutSettings"];

const tabsOf = (el: Element | null): string[] => (el?.closest("[data-set-tab]")?.getAttribute("data-set-tab") ?? "").split(/\s+/).filter(Boolean);
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ");

export function SettingsShell({ initialTab, children }: { initialTab: SetTab; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [tab, setTabState] = useState<SetTab>(initialTab);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState(-1);
  const [dirty, setDirty] = useState<Record<string, string[]>>({}); // key ช่อง → แท็บของช่อง
  const [saving, setSaving] = useState(false);
  const searching = query.trim().length > 0;

  /** สลับแท็บทันที (ตั้ง attribute ตรงที่ DOM ด้วย เพื่อให้เบราว์เซอร์โฟกัสช่องที่ผิดได้ในจังหวะเดียวกัน) */
  const showTab = useCallback((t: SetTab, remember = true) => {
    root.current?.setAttribute("data-tab", t);
    setTabState(t);
    if (remember) {
      const u = new URL(window.location.href);
      u.searchParams.set("tab", t);
      u.hash = "";
      window.history.replaceState(window.history.state, "", u.pathname + u.search);
    }
  }, []);

  /** เปิดแท็บของ element (ถ้ายังมองไม่เห็น) — ใช้กับ #hash และช่องที่ผิด */
  const reveal = useCallback((el: Element | null, scroll: boolean) => {
    if (!el) return;
    const ts = tabsOf(el);
    const cur = root.current?.getAttribute("data-tab") ?? "";
    if (root.current?.hasAttribute("data-searching")) {
      root.current.removeAttribute("data-searching");
      setQuery("");
    }
    if (ts.length && cur !== "all" && !ts.includes(cur)) showTab(ts[0] as SetTab, false);
    if (scroll) requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
  }, [showTab]);

  // #hash → เปิดแท็บของกล่องนั้น
  useEffect(() => {
    const go = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (h) reveal(document.getElementById(h), true);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [reveal]);

  // ค้นหา: ทำเครื่องหมายกล่องที่ตรง (อ่านข้อความในกล่อง + ค่า placeholder/label)
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = norm(query.trim());
    let n = 0;
    el.querySelectorAll<HTMLElement>("[data-set-tab]").forEach((b) => {
      const hit = !!q && norm(b.textContent ?? "").includes(q);
      b.classList.toggle("set-hit", hit);
      if (hit) n++;
    });
    setHits(q ? n : -1);
  }, [query]);

  // นับช่องที่แก้ไข + ช่องที่ผิดจากเบราว์เซอร์
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onEdit = (e: Event) => {
      const t = e.target as HTMLInputElement | null;
      const form = t?.form;
      if (!t || !form || !TRACKED.includes(form.id) || t.type === "file" && !t.files?.length) return;
      const key = `${form.id}:${t.name || t.id || t.getAttribute("aria-label") || "x"}`;
      const ts = tabsOf(t);
      setDirty((d) => (d[key] ? d : { ...d, [key]: ts }));
    };
    const onInvalid = (e: Event) => { setSaving(false); reveal(e.target as Element, false); };
    el.addEventListener("input", onEdit, true);
    el.addEventListener("change", onEdit, true);
    el.addEventListener("invalid", onInvalid, true);
    return () => {
      el.removeEventListener("input", onEdit, true);
      el.removeEventListener("change", onEdit, true);
      el.removeEventListener("invalid", onInvalid, true);
    };
  }, [reveal]);

  // ผลการบันทึก: สำเร็จ = ล้างตัวนับ · ผิด = พาไปแท็บของช่องแรกที่ผิด
  useEffect(() => {
    const on = (e: Event) => {
      const n = (e as CustomEvent<SaveNotice>).detail;
      if (!n || n.silent) return;
      setSaving(false);
      if (n.ok) setDirty({});
      else if (n.fields?.length) {
        const f = n.fields[0];
        reveal(document.getElementById(f) ?? document.querySelector(`[name="${CSS.escape(f)}"]`), true);
      }
    };
    window.addEventListener(SAVE_EVENT, on);
    return () => window.removeEventListener(SAVE_EVENT, on);
  }, [reveal]);

  const dirtyKeys = Object.keys(dirty);
  const dirtyTabs = new Set(Object.values(dirty).flat());
  const checkoutDirty = dirtyKeys.some((k) => k.startsWith("checkoutSettings:"));
  const cur = SET_TABS.find((t) => t.key === tab);

  return (
    <div className="set-page" ref={root} data-tab={tab} data-searching={searching ? "" : undefined}>
      <div className="set-nav">
        <div className="set-tabs" role="tablist" aria-label="หมวดการตั้งค่า">
          {[...SET_TABS, { key: "all", label: "ทั้งหมด", desc: "" } as const].map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              className="set-tab"
              data-set-tab-btn={t.key}
              aria-selected={!searching && tab === t.key}
              onClick={() => { setQuery(""); showTab(t.key); }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[t.key]} /></svg>
              <span>{t.label}</span>
              {t.key !== "all" && dirtyTabs.has(t.key) && <i className="set-dot" title="มีการแก้ไขที่ยังไม่บันทึก" />}
            </button>
          ))}
        </div>
        <label className="set-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4" /></svg>
          <input
            type="search"
            data-set-search
            placeholder="ค้นหา เช่น ลายเซ็น, COD"
            aria-label="ค้นหาการตั้งค่า"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
              if (e.key === "Enter") {
                e.preventDefault();
                root.current?.querySelector(".set-hit")?.scrollIntoView({ block: "start", behavior: "smooth" });
              }
            }}
          />
        </label>
      </div>
      <p className="set-cap" aria-live="polite">
        {searching
          ? hits > 0 ? <>พบ <b>{hits}</b> กล่องที่ตรงกับ “{query.trim()}”</> : <>ไม่พบการตั้งค่าที่ตรงกับ “{query.trim()}” — ลองคำอื่น หรือกดแท็บ “ทั้งหมด”</>
          : cur ? <><b>{cur.label}</b> · {cur.desc}</> : <><b>ทั้งหมด</b> · แสดงการตั้งค่าทุกหมวดในหน้าเดียว</>}
      </p>

      {children}

      <div className="set-foot set-bar" data-set-bar>
        <span className={`set-state${dirtyKeys.length ? " on" : ""}`} data-set-dirty={dirtyKeys.length}>
          {dirtyKeys.length ? <><i className="set-dot" /> มีการแก้ไข {dirtyKeys.length} ช่อง ยังไม่บันทึก</> : "ยังไม่มีการแก้ไข"}
        </span>
        {dirtyKeys.length > 0 && (
          <button type="button" className="btn btn-outline" data-set-reset onClick={() => window.location.reload()}>ยกเลิกการแก้ไข</button>
        )}
        <button
          className="btn btn-primary"
          type="submit"
          form="settingsMain"
          aria-busy={saving}
          onClick={() => {
            // ห้าม disabled ทันที: React อัปเดตก่อนเบราว์เซอร์ส่งฟอร์ม → ปุ่มที่ถูกปิดจะยกเลิกการส่ง
            window.setTimeout(() => setSaving(true), 0);
            window.setTimeout(() => setSaving(false), 15000);
            if (checkoutDirty) (document.getElementById("checkoutSettings") as HTMLFormElement | null)?.requestSubmit();
          }}
        >
          {saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
        </button>
      </div>
    </div>
  );
}
