"use client";
// กล่องคำอธิบายหมวด/คำโฆษณา ใต้แถบ "เลือกซื้อตามหมวดหมู่" (หน้าหมวด)
// HTML ผ่าน sanitizeDescription ตอนบันทึกในหลังบ้านแล้ว · ข้อความยาวย่อไว้ (เห็นราว 4 บรรทัด) + ปุ่ม อ่านต่อ/ย่อ
// เนื้อหาทั้งหมดอยู่ใน HTML ตั้งแต่แรก (Google อ่านได้) — แค่ตัดความสูงด้วย CSS
import { useLayoutEffect, useRef, useState } from "react";

export function CategoryIntro({ html, title }: { html: string; title: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 8);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <section className={`cat-intro${open ? " open" : ""}${long ? " long" : ""}`} aria-label={`เกี่ยวกับ${title}`} data-cat-intro>
      <div ref={body} id="catIntroBody" className="cat-intro-body prose-desc" dangerouslySetInnerHTML={{ __html: html }} />
      {(long || open) && (
        <button type="button" className="cat-intro-more" aria-expanded={open} aria-controls="catIntroBody" onClick={() => setOpen((o) => !o)} data-cat-intro-more>
          {open ? "ย่อข้อความ" : "อ่านต่อ"}
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      )}
    </section>
  );
}
