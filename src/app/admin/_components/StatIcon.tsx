// ไอคอนเส้นของการ์ดสรุป/ปุ่มกลุ่มในหลังบ้าน (หน้าลูกค้า, หน้าคำสั่งซื้อ) — stroke 1.8, currentColor
// กล่องสีอ่อน + สีเส้นตามคีย์: .ci-* ใน admin.css
import type { ReactNode } from "react";

const P: Record<string, ReactNode> = {
  all: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c2 .6 3.5 2.4 3.5 5.2" /></>,
  new: <><circle cx="10" cy="8" r="3.4" /><path d="M3.5 20c0-3.6 2.9-6 6.5-6 1.3 0 2.5.3 3.5.9" /><path d="M18 14v6M15 17h6" /></>,
  spend: <><path d="M3 7.5h15.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11" /><path d="M16.5 12.5h4v3.5h-4a1.75 1.75 0 0 1 0-3.5Z" /></>,
  owe: <><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 8h8M8 12h5" /><circle cx="16" cy="16.5" r="0.4" fill="currentColor" /><path d="M16 13.5v1.5" /></>,
  vip: <><path d="M3.5 8.5 7.5 12 12 5.5 16.5 12l4-3.5-1.8 10H5.3Z" /><path d="M5.5 21h13" /></>,
  regular: <><path d="M4 11a8 8 0 0 1 13.7-5.3L20 8" /><path d="M20 3.5V8h-4.5" /><path d="M20 13a8 8 0 0 1-13.7 5.3L4 16" /><path d="M4 20.5V16h4.5" /></>,
  sleep: <><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /><path d="M15 3.5h4l-4 4h4" /></>,
  slip: <><path d="M6 3.5h9l3.5 3.5v13.5H6Z" /><path d="M14.5 3.5V7.5h4" /><path d="m9 13.5 2 2 4-4" /></>,
  cod: <><rect x="2.5" y="6.5" width="19" height="11" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>,
  box: <><path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4Z" /><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9" /><path d="m7.8 5.5 8.5 4" /></>,
  sales: <><path d="M3.5 20.5h17" /><path d="M5 16.5l4.5-5 3.5 3 6-7" /><path d="M15 7.5h4v4" /></>,
  truck: <><path d="M2.5 6.5h11v10h-11Z" /><path d="M13.5 10h4l3 3.5v3h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
};

export type StatIconKey = keyof typeof P;

export function StatIcon({ k, className = "" }: { k: string; className?: string }) {
  return (
    <i className={`ci ci-${k} ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{P[k] ?? P.all}</svg>
    </i>
  );
}

export function StatGlyph({ k, className = "" }: { k: string; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[k] ?? P.all}</svg>;
}
