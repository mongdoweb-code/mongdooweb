"use client";
// ตัวเลขผลงานในส่วนความน่าเชื่อถือ: การ์ด 6 ช่อง (ตัวเลข + คำอธิบาย) + ตัวอย่างสดแบบหน้าแรก
// ชื่อช่อง statValue0..5 / statLabel0..5 เหมือนเดิม (saveTrust อ่านจาก FormData) — กรอกไม่ครบคู่จะเตือนทันที
import { useState } from "react";

type Stat = { value: string; label: string };
const HINT: Stat[] = [
  { value: "500+", label: "งานติดตั้งทั่วประเทศ" },
  { value: "10 ปี", label: "ประสบการณ์ด้านไฟ LED" },
  { value: "1 ปี", label: "รับประกันสินค้า" },
];

export function TrustStats({ initial, projects }: { initial: Stat[]; projects: number }) {
  const [rows, setRows] = useState<Stat[]>(() => Array.from({ length: 6 }, (_, i) => initial[i] ?? { value: "", label: "" }));
  const set = (i: number, k: keyof Stat, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const done = rows.filter((x) => x.value.trim() && x.label.trim());
  return (
    <fieldset className="tr-sec" data-trust-stats>
      <legend>
        ตัวเลขผลงาน <span className="tr-count">{done.length}/6</span>
      </legend>
      <p className="tr-note">กรอกทั้งตัวเลขและคำอธิบาย ช่องที่ว่างจะไม่แสดง{projects ? ` · ตอนนี้มีผลงานที่เผยแพร่ ${projects} งาน` : ""}</p>
      <div className="tr-stats">
        {rows.map((x, i) => {
          const half = !!x.value.trim() !== !!x.label.trim();
          return (
            <div key={i} className={`tr-stat${half ? " is-half" : ""}${x.value.trim() && x.label.trim() ? " is-on" : ""}`} data-trust-stat={i}>
              <span className="tr-no" aria-hidden="true">{i + 1}</span>
              <input className="tr-val" aria-label={`ตัวเลขที่ ${i + 1}`} name={`statValue${i}`} value={x.value} maxLength={20} placeholder={HINT[i]?.value ?? "ตัวเลข"} onChange={(e) => set(i, "value", e.target.value)} />
              <input className="tr-lbl" aria-label={`คำอธิบายตัวเลขที่ ${i + 1}`} name={`statLabel${i}`} value={x.label} maxLength={60} placeholder={HINT[i]?.label ?? "คำอธิบาย"} onChange={(e) => set(i, "label", e.target.value)} />
              {half && <small className="tr-warn" role="status">{x.value.trim() ? "ใส่คำอธิบายด้วย" : "ใส่ตัวเลขด้วย"}</small>}
            </div>
          );
        })}
      </div>
      {done.length > 0 && (
        <div className="tr-pv" aria-label="ตัวอย่างบนหน้าแรก">
          <span className="tr-pv-cap">ตัวอย่างบนหน้าแรก</span>
          <div className="tr-pv-row">
            {done.map((x, i) => (
              <div key={i}>
                <b>{x.value}</b>
                <span>{x.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  );
}
