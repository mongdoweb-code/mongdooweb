// โลโก้ลูกค้าองค์กร — ส่วนแสดงผลชุดเดียว ใช้ทั้งหน้าแรก, หน้า /clients และตัวอย่างสดในหลังบ้าน (ไม่มี hook — ใช้ได้ทั้ง server/client)
// รูปแบบ (เลื่อนอัตโนมัติ 1–2 แถว / ตาราง) ขนาด กรอบ สี ชื่อ ความเร็ว ทิศทาง มาจาก LogoStyle (src/lib/trust-logos.ts) · CSS ใน trust-logos.css
import type { CSSProperties } from "react";
import { logoStyleClass, logoStyleVars, marqueeItems, splitRows, type LogoStyle } from "@/lib/trust-logos";
import "./trust-logos.css";

export type LogoItem = { name: string; url: string; href: string | null };

function Item({ l, dup, eager }: { l: LogoItem; dup?: boolean; eager?: boolean }) {
  const inner = (
    <>
      <span className="hl-box">
        {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้ WebP จาก /media */}
        <img src={l.url} alt={dup ? "" : l.name || "โลโก้ลูกค้า"} loading={eager ? "eager" : "lazy"} decoding="async" />
      </span>
      {l.name && <span className="hl-nm">{l.name}</span>}
    </>
  );
  return (
    <li className="hl-item" aria-hidden={dup || undefined}>
      {l.href ? (
        <a href={l.href} target={/^https?:/i.test(l.href) ? "_blank" : undefined} rel="noopener" tabIndex={dup ? -1 : undefined}>{inner}</a>
      ) : (
        <span className="hl-link">{inner}</span>
      )}
    </li>
  );
}

export function TrustLogosView({ logos, style, label = "ลูกค้าองค์กร", className = "" }: { logos: LogoItem[]; style: LogoStyle; label?: string; className?: string }) {
  if (!logos.length) return null;
  const cls = `hl-logos ${logoStyleClass(style)}${className ? ` ${className}` : ""}`;
  const vars = logoStyleVars(style) as CSSProperties;
  if (style.layout === "grid")
    return (
      <div className={`${cls} hl-is-grid`} style={vars}>
        <ul className="l10-logos hl-grid" aria-label={label}>
          {logos.map((l, i) => <Item key={i} l={l} eager={i < 10} />)}
        </ul>
      </div>
    );
  // แถวเลื่อน: ชุดที่ 2 (และตัวที่ต่อซ้ำ) มีไว้ให้วนต่อเนื่อง — ซ่อนจากโปรแกรมอ่านหน้าจอและปุ่ม Tab
  return (
    <div className={cls} style={vars}>
      {splitRows(logos, style.rows).map((row, r) => {
        const items = marqueeItems(row);
        return (
          <div key={r} className={`hl-mq${r ? " hl-row2" : ""}`}>
            <ul className="l10-logos hl-track" aria-label={r ? `${label} (แถวที่ 2)` : label} style={{ "--n": items.length } as CSSProperties}>
              {[...items, ...items].map((l, i) => <Item key={i} l={l} dup={i >= items.length || l.rep} />)}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
