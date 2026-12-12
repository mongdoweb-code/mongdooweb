"use client";
// ตัวเลือกสีตัวอักษรชื่อร้าน/บรรทัดเล็ก: ค่าเดิม · สีเดียว (สีหลักของร้าน / สีแนะนำ / เฉดสีของสีที่เลือก / ตารางสีทั้งหมด + สีเอง + ดูดสี) · ไล่สี (ชุดสำเร็จรูป / แก้ทีละสี 2–4 สี / มุม / ไหล)
// ค่าที่ได้คือ BrandFill (src/lib/brand.ts) — หน้าร้านใช้ fillAttrs → คลาส nf-*/sf-* + CSS var (brand-logo.css)
import { useState } from "react";
import { FILL_DEFAULT, FILL_PRESETS, fillGradient, fillReadability, HEX_RE, type BrandFill } from "@/lib/brand";
import { BRAND, ColorPopover } from "../../../_components/ColorPalette";

const SUGGEST = ["#141414", "#3A3A3A", "#0B57D0", "#1E3A8A", "#0E7C86", "#16A37B", "#15803D", "#B7791F", "#C2410C", "#E8461F", "#B91C1C", "#7C3AED", "#C026D3", "#DB2777", "#FFFFFF", "#FFB547"];

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
/** เฉดสี 9 ระดับ: อ่อน → สีที่เลือก → เข้ม */
export function shades(h: string): string[] {
  if (!HEX_RE.test(h)) return [];
  const c = rgb(h);
  const mix = (t: number, to: number) => toHex(c.map((v) => v + (to - v) * t));
  return [mix(0.8, 255), mix(0.6, 255), mix(0.4, 255), mix(0.2, 255), h.toUpperCase(), mix(0.2, 0), mix(0.4, 0), mix(0.6, 0), mix(0.75, 0)];
}

const ANGLES = [{ v: 90, l: "→" }, { v: 135, l: "↘" }, { v: 180, l: "↓" }, { v: 45, l: "↗" }, { v: 270, l: "←" }];

export function FillPicker({ id, label, value, onChange, sample }: { id: string; label: string; value: BrandFill; onChange: (f: BrandFill) => void; sample: string }) {
  const [pop, setPop] = useState<string | null>(null); // "solid" | "stop-<i>"
  const f = value;
  const set = (p: Partial<BrandFill>) => onChange({ ...f, ...p });
  const read = fillReadability(f);
  const sw = (c: string, on: boolean, pick: () => void, title = c) => (
    <button key={title + c} type="button" className={`fp-sw${on ? " on" : ""}`} style={{ background: c }} title={title} aria-label={title} aria-pressed={on} onClick={pick} />
  );
  const solid = f.color || "#F26B38";
  return (
    <div className="fp" data-fill={id}>
      <div className="fp-h">
        <span className="fp-l">{label}</span>
        <div className="br-seg" role="radiogroup" aria-label={label}>
          {([["default", "ค่าเดิม"], ["solid", "สีเดียว"], ["grad", "ไล่สี"]] as const).map(([m, t]) => (
            <button key={m} type="button" role="radio" aria-checked={f.mode === m} className={f.mode === m ? "on" : ""} data-fill-mode={m}
              onClick={() => set(m === "solid" && !f.color ? { mode: m, color: "#F26B38" } : { mode: m })}>{t}</button>
          ))}
        </div>
        <span className="fp-pv" aria-hidden="true" style={f.mode === "solid" ? { color: f.color } : f.mode === "grad" ? { backgroundImage: fillGradient({ ...f, anim: false }) } : undefined} data-mode={f.mode}>{sample}</span>
      </div>

      {f.mode === "solid" && (
        <div className="fp-body">
          <div className="fp-row"><small>สีหลักของร้าน</small><div className="fp-sws">{BRAND.map((c) => sw(c, f.color === c, () => set({ color: c })))}</div></div>
          <div className="fp-row"><small>สีแนะนำ</small><div className="fp-sws">{SUGGEST.map((c) => sw(c, f.color === c, () => set({ color: c })))}</div></div>
          <div className="fp-row"><small>เฉดสี</small><div className="fp-sws fp-shades" data-fill-shades>{shades(solid).map((c, i) => sw(c, f.color === c, () => set({ color: c }), `เฉด ${i + 1} ${c}`))}</div></div>
          <div className="fp-row fp-more">
            <span className="fp-popw">
              <button type="button" className="btn btn-outline btn-sm" data-fill-all onClick={() => setPop(pop === "solid" ? null : "solid")}>
                <i className="fp-dot" style={{ background: solid }} />สีทั้งหมด / สีเอง…
              </button>
              <ColorPopover open={pop === "solid"} onClose={() => setPop(null)} label={`${label} — เลือกสี`} value={f.color || null} onPick={(h) => { if (h) set({ color: h }); setPop(null); }} />
            </span>
            <HexInput id={`${id}-hex`} value={f.color} onChange={(c) => set({ color: c })} />
          </div>
        </div>
      )}

      {f.mode === "grad" && (
        <div className="fp-body">
          <div className="fp-presets" role="list">
            {FILL_PRESETS.map((p) => {
              const on = p.stops.join() === f.stops.join();
              return (
                <button key={p.key} type="button" role="listitem" className={`fp-pre${on ? " on" : ""}`} title={p.label} data-fill-preset={p.key} onClick={() => set({ stops: p.stops, angle: p.angle })}>
                  <i style={{ backgroundImage: `linear-gradient(90deg,${p.stops.join(",")})` }} />
                  <span>{p.label.replace(/\s*\(.*\)/, "")}</span>
                </button>
              );
            })}
          </div>
          <div className="fp-row"><small>สีในแถบ</small>
            <div className="fp-stops">
              <div className="fp-bar" style={{ backgroundImage: `linear-gradient(90deg,${f.stops.join(",")})` }} aria-hidden="true" />
              {f.stops.map((c, i) => (
                <span key={i} className="fp-popw fp-stop">
                  <button type="button" className="fp-sw big" style={{ background: c }} aria-label={`สีที่ ${i + 1} ${c}`} data-fill-stop={i} onClick={() => setPop(pop === `stop-${i}` ? null : `stop-${i}`)} />
                  {f.stops.length > 2 && <button type="button" className="fp-x" aria-label={`ลบสีที่ ${i + 1}`} onClick={() => set({ stops: f.stops.filter((_, j) => j !== i) })}>×</button>}
                  <ColorPopover open={pop === `stop-${i}`} onClose={() => setPop(null)} label={`สีที่ ${i + 1}`} value={c}
                    onPick={(h) => { if (h) set({ stops: f.stops.map((x, j) => (j === i ? h : x)) }); setPop(null); }} />
                </span>
              ))}
              {f.stops.length < 4 && <button type="button" className="btn btn-outline btn-sm" data-fill-add onClick={() => set({ stops: [...f.stops, f.stops[f.stops.length - 1]] })}>+ เพิ่มสี</button>}
              <button type="button" className="btn btn-outline btn-sm" title="สลับทิศสี" onClick={() => set({ stops: [...f.stops].reverse() })}>⇄ สลับ</button>
            </div>
          </div>
          <div className="fp-row"><small>ทิศทาง</small>
            <div className="fp-angles">
              {ANGLES.map((a) => <button key={a.v} type="button" className={`fp-ang${f.angle === a.v ? " on" : ""}`} aria-label={`${a.v} องศา`} onClick={() => set({ angle: a.v })}>{a.l}</button>)}
              <input type="range" min={0} max={360} value={f.angle} onChange={(e) => set({ angle: Number(e.target.value) })} aria-label="มุมไล่สี" data-fill-angle />
              <output>{f.angle}°</output>
            </div>
          </div>
          <div className="fp-row fp-anim">
            <label className="chk-row"><input type="checkbox" checked={f.anim} onChange={(e) => set({ anim: e.target.checked })} data-fill-anim /> สีไหลช้า ๆ (Animated)</label>
            {f.anim && (
              <div className="br-seg" role="radiogroup" aria-label="ความเร็ว">
                {([["slow", "ช้า"], ["normal", "ปกติ"], ["fast", "เร็ว"]] as const).map(([v, t]) => (
                  <button key={v} type="button" role="radio" aria-checked={f.speed === v} className={f.speed === v ? "on" : ""} onClick={() => set({ speed: v })}>{t}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {f.mode !== "default" && (!read.light || !read.dark) && (
        <p className="fp-warn" role="status" data-fill-warn>
          {!read.light ? "สีนี้อ่านยากบนพื้นสว่าง — หัวเว็บธีมกลางวันจะใช้สีเดิมแทนอัตโนมัติ" : "สีนี้อ่านยากบนพื้นมืด — ธีมกลางคืนและท้ายเว็บจะใช้สีเดิมแทนอัตโนมัติ"}
        </p>
      )}
      {f.mode !== "default" && <button type="button" className="fp-reset link" onClick={() => onChange({ ...FILL_DEFAULT })}>กลับเป็นสีเดิม</button>}
    </div>
  );
}

function HexInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const txt = draft ?? value;
  return (
    <input id={id} className="br-hex" value={txt} placeholder="#RRGGBB" maxLength={7} aria-label="รหัสสี" aria-invalid={!!txt && !HEX_RE.test(txt)}
      onFocus={() => setDraft(value)} onBlur={() => setDraft(null)}
      onChange={(e) => { const v = e.target.value.trim(); setDraft(v); if (HEX_RE.test(v)) onChange(v.toUpperCase()); }} />
  );
}
