"use client";
// ตัวกรองสินค้าแบบ "โชว์รูมแสงไฟ" (เจ้าของเลือกแบบ C 2026-12-21): ปุ่ม "ตัวกรอง" เปิด/ปิดห้องสีเข้ม
// ซ้าย = แท็บกลุ่มตัวกรอง (LIGHT FINDER) · ขวา = ตัวเลือกของแท็บนั้น (ลิงก์ธรรมดาที่ server ส่งมา — แชร์ URL ได้)
// แท็บที่เปิดอยู่จำไว้ใน sessionStorage ต่อหน้า (กดตัวกรองแล้วหน้าโหลดใหม่ยังอยู่แท็บเดิม)
// การเรียง/จำนวนต่อหน้า/มุมมองอยู่ที่ src/components/sort-toolbar
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FILTER_ICON, type FilterIcon } from "@/lib/filter-look";

export type FilterTab = { key: string; label: string; icon: FilterIcon; n: number };

const TAB_KEY = "mdw_ftab";
const storeKey = () => `${TAB_KEY}:${location.pathname}`;
const noSub = () => () => {};
const readSaved = () => {
  try {
    return sessionStorage.getItem(storeKey());
  } catch {
    return null;
  }
};
const Svg = ({ icon }: { icon: FilterIcon }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: FILTER_ICON[icon] }} />
);

export function FilterPanel({
  activeCount,
  total,
  tabs,
  initial,
  clearHref,
  children,
}: {
  activeCount: number;
  total: number;
  tabs: FilterTab[];
  initial: string;
  clearHref: string;
  children: React.ReactNode;
}) {
  // มีตัวกรองที่เลือกอยู่ = เปิดไว้ให้เห็นว่ากรองอะไรอยู่
  const [open, setOpen] = useState(activeCount > 0);
  const [chosen, setChosen] = useState<string | null>(null);
  // แท็บที่เปิดไว้ก่อนโหลดหน้าใหม่ (กดตัวกรอง = โหลดหน้าใหม่) — server ไม่รู้ จึงใช้แท็บเริ่มต้นตอน prerender
  const saved = useSyncExternalStore(noSub, readSaved, () => null);
  const tab = chosen ?? (saved && tabs.some((t) => t.key === saved) ? saved : initial);
  const root = useRef<HTMLDivElement>(null);

  // แผงตัวเลือกเป็นของ server (children) — สลับด้วย data-cur
  useEffect(() => {
    root.current?.querySelectorAll<HTMLElement>("[data-lf-pane]").forEach((p) => p.toggleAttribute("data-cur", p.dataset.lfPane === tab));
    // มือถือ: แถบแท็บเลื่อนแนวนอน — เลื่อนแท็บที่เลือกมาให้เห็น (เลื่อนเฉพาะแถบ ไม่เลื่อนทั้งหน้า)
    const t = root.current?.querySelector<HTMLElement>(`[data-lf-tab="${tab}"]`);
    const strip = t?.parentElement;
    if (t && strip && strip.scrollWidth > strip.clientWidth) {
      const r = t.getBoundingClientRect();
      const sr = strip.getBoundingClientRect();
      strip.scrollLeft += r.left - sr.left - (sr.width - r.width) / 2;
    }
  }, [tab]);

  const pick = (key: string, focus = false) => {
    setChosen(key);
    try {
      sessionStorage.setItem(storeKey(), key);
    } catch {}
    if (focus) root.current?.querySelector<HTMLElement>(`[data-lf-tab="${key}"]`)?.focus();
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = tabs.length;
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    pick(tabs[(to + n) % n].key, true);
  };
  const showResults = () => {
    setOpen(false);
    const grid = document.querySelector(".prod-grid[data-listing]") ?? document.querySelector(".lst-count");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    grid?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  };

  return (
    <div ref={root} className="lst-filters lf" data-open={open ? "true" : undefined}>
      <button type="button" className="lst-toggle" aria-expanded={open} aria-controls="lf-room" onClick={() => setOpen((o) => !o)}>
        <Svg icon="filter" />
        ตัวกรอง{activeCount > 0 && <span className="lst-badge">{activeCount}</span>}
        <svg className="lf-car" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div id="lf-room" className="lst-panel lf-room" role="group" aria-label="กรองสินค้า">
        <div className="lf-side">
          <p className="lf-eyebrow" aria-hidden="true">
            LIGHT FINDER
          </p>
          <div className="lf-tabs" role="tablist" aria-label="กลุ่มตัวกรอง" aria-orientation="vertical">
            {tabs.map((t, i) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`lft-${t.key}`}
                aria-controls={`lfp-${t.key}`}
                aria-selected={t.key === tab}
                tabIndex={t.key === tab ? 0 : -1}
                className="lf-tab"
                data-lf-tab={t.key}
                onClick={() => pick(t.key)}
                onKeyDown={(e) => onKey(e, i)}
              >
                <Svg icon={t.icon} />
                <span className="lf-tl">{t.label}</span>
                {t.n > 0 && (
                  <span className="lf-dot">
                    {t.n}
                    <span className="sr-only"> ตัวเลือกที่เลือกอยู่</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
        <div className="lf-main">
          {children}
          <div className="lf-foot">
            <p className="lf-live" aria-live="polite">
              ตรงตัวกรอง <b>{total.toLocaleString("th-TH")}</b> รายการ
            </p>
            {activeCount > 0 && (
              <a className="lf-clear" href={clearHref} rel="nofollow">
                ล้างทั้งหมด
              </a>
            )}
            <button type="button" className="lf-go" data-lf-go onClick={showResults}>
              ดูสินค้า {total.toLocaleString("th-TH")} รายการ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
