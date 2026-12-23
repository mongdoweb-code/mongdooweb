"use client";
// แถบโหลดบนสุดของหลังร้าน: ขึ้นทันทีที่กดลิงก์ภายใน (เมนูซ้าย/ตาราง/แท็บ) จนหน้าใหม่มาแสดง — กดแล้วไม่ดูเหมือนค้าง
// ฟังคลิกระดับ document (ไม่แตะคอมโพเนนต์ลิงก์) · ซ่อนเมื่อ path/query เปลี่ยน หรือครบ 20 วินาที (กันค้าง)
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function NavProgress() {
  const path = usePathname();
  const qs = useSearchParams().toString();
  const [on, setOn] = useState(false);

  // หน้าใหม่มาแล้ว → ซ่อน
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ซ่อนแถบเมื่อ URL เปลี่ยน (หน้าใหม่แสดงแล้ว)
    setOn(false);
  }, [path, qs]);

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target && a.target !== "_self" || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || !u.pathname.startsWith("/admin") || u.pathname.startsWith("/admin/print")) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // ลิงก์ #hash / หน้าเดิม
      setOn(true);
    };
    // capture: next/link เรียก preventDefault ก่อนถึง document ช่วง bubble
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);

  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 20_000);
    return () => clearTimeout(t);
  }, [on]);

  return <div className={`navp${on ? " on" : ""}`} data-nav-progress={on ? "on" : "off"} role="progressbar" aria-hidden={!on} aria-label="กำลังโหลดหน้า" />;
}
