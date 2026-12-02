"use client";
// ตัวแก้ไขสไลด์: อัปโหลดรูป/URL, คลิกบนภาพเพื่อเลือกจุดโฟกัส, ตัวอย่างแบบเดียวกับหน้าแรก (เดสก์ท็อป + มือถือ)
// ข้อความ 3 ช่องจัดรูปแบบได้ (SlideRich) + รูปแบบกล่องข้อความ (SlideStyle → ตัวแปร CSS เดียวกับหน้าแรก)
import { useEffect, useRef, useState } from "react";
import { useFormAction } from "../../_components/useFormAction";
import { ColorPopover } from "../../_components/ColorPalette";
import {
  SLIDE_BTNS, SLIDE_LIMITS, SLIDE_RANGES, SLIDE_STYLE_DEFAULT, isSlideStyleDefault, slideBtnClass, slideHtmlText, slideStyleClasses, slideStyleVars,
  type SlideBtn, type SlideStyle,
} from "@/lib/slide-text";
import { saveSlide, type SlideState } from "./actions";
import { SlideRich } from "./SlideRich";
import "./slide-editor.css";

export type SlideValues = {
  id: string; imageSrc: string | null; imageUrl: string; focalX: number; focalY: number; alt: string; eyebrow: string; title: string;
  subtitle: string; cta1Label: string; cta1Href: string; cta2Label: string; cta2Href: string; align: string; overlay: number;
  startAt: string; endAt: string; credit: string; isActive: boolean; hasUpload: boolean;
  eyebrowHtml: string; titleHtml: string; subtitleHtml: string; style: SlideStyle;
};

/** ตัวแปร CSS "--a:b;--c:d" → style ของ React */
const varsStyle = (v: string): Record<string, string> => Object.fromEntries(v.split(";").filter(Boolean).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; }));

/** ตัวอย่างสไลด์ขนาดจริง (1280×600 / 390×640) ย่อให้พอดีกรอบ — กฎ CSS เลียนแบบหน้าแรก (slide-editor.css .slp-*) */
function SlidePreview({ s, src, mobile }: { s: SlideValues; src: string | null; mobile?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  const W = mobile ? 390 : 1280, H = mobile ? 640 : 600;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  const align = s.align === "CENTER" ? "center" : s.align === "RIGHT" ? "right" : "left";
  return (
    <div ref={box} className={`slp-frame${mobile ? " m" : ""}`} style={{ aspectRatio: `${W} / ${H}` }} data-slide-preview={mobile ? "m" : "d"}>
      <div className={`slp ${mobile ? "slp-m" : "slp-d"} align-${align} ${slideStyleClasses(s.style)}`} style={{ width: W, height: H, transform: `scale(${k})`, ["--ov" as string]: Math.max(30, s.overlay) / 100, ...varsStyle(slideStyleVars(s.style)) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" style={{ objectPosition: `${s.focalX}% ${s.focalY}%` }} /> : <div className="slp-fb" />}
        <div className="slp-shade" />
        <div className="slp-inner">
          <div className="slp-copy">
            {slideHtmlText(s.eyebrowHtml) && <p className="slp-eyebrow"><span dangerouslySetInnerHTML={{ __html: s.eyebrowHtml }} /></p>}
            <div className="slp-title" dangerouslySetInnerHTML={{ __html: slideHtmlText(s.titleHtml) ? s.titleHtml : "หัวข้อสไลด์" }} />
            {slideHtmlText(s.subtitleHtml) && <p className="slp-sub" dangerouslySetInnerHTML={{ __html: s.subtitleHtml }} />}
            {(s.cta1Label || s.cta2Label) && (
              <div className="slp-ctas">
                {s.cta1Label && <span className={`slp-btn ${slideBtnClass(s.style.btn1)}`}>{s.cta1Label} →</span>}
                {s.cta2Label && <span className={`slp-btn ${slideBtnClass(s.style.btn2)}`}>{s.cta2Label}</span>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** ปุ่มเลือกสี + ป๊อปอัป (ว่าง = สีเดิมของหน้าแรก) */
function ColorField({ label, value, fallback, onChange, id }: { label: string; value: string; fallback: string; onChange: (v: string) => void; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="slx-color">
      <span className="lbl">{label}</span>
      <span className="slx-pop">
        <button type="button" className="slx-sw" onClick={() => setOpen((v) => !v)} aria-label={`${label}: ${value || "สีเดิม"}`} data-slx-color={id}>
          <i style={{ background: value || fallback }} />{value || "สีเดิม"}
        </button>
        <ColorPopover open={open} onClose={() => setOpen(false)} label={label} value={value || null} resetLabel="สีเดิม"
          presets={{ title: "สีที่ใช้บ่อยบนสไลด์", colors: [{ hex: "#FFFFFF", name: "ขาว" }, { hex: "#F26B38", name: "ส้มแบรนด์" }, { hex: "#FFB692", name: "ส้มอ่อน" }, { hex: "#FFD166", name: "เหลืองทอง" }, { hex: "#7DD3FC", name: "ฟ้า" }, { hex: "#141414", name: "ดำ" }] }}
          onPick={(h) => { onChange(h ?? ""); setOpen(false); }} />
      </span>
    </div>
  );
}

/** ปุ่มตัวเลือกแบบแถบ */
function Seg<T extends string | number>({ label, value, opts, onChange, name }: { label: string; value: T; opts: [T, string][]; onChange: (v: T) => void; name: string }) {
  return (
    <div className="slx-seg" role="radiogroup" aria-label={label} data-slx-seg={name}>
      <span className="lbl">{label}</span>
      <div>{opts.map(([v, l]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)} data-v={String(v)}>{l}</button>)}</div>
    </div>
  );
}
const LINKS = [["#categories", "หมวดสินค้า (หน้าแรก)"], ["#finder", "ตัวช่วยเลือกไฟ"], ["#products", "สินค้าขายดี"], ["#contact", "ติดต่อเรา"], ["/products", "สินค้าทั้งหมด"]];

export function SlideForm({ v, saved, categories }: { v: SlideValues; saved: boolean; categories: { slug: string; name: string }[] }) {
  const [state, onSubmit, pending] = useFormAction<SlideState>(saveSlide, saved ? { ok: "เพิ่มสไลด์แล้ว" } : {});
  const [s, setS] = useState(v);
  const [file, setFile] = useState<string | null>(null);
  const set = <K extends keyof SlideValues>(k: K, val: SlideValues[K]) => setS((x) => ({ ...x, [k]: val }));
  const st = (p: Partial<SlideStyle>) => setS((x) => ({ ...x, style: { ...x.style, ...p } }));
  const range = (k: keyof typeof SLIDE_RANGES, label: string, unit = "%") => (
    <div className="field slx-range"><label htmlFor={`st-${k}`}>{label} <b>{s.style[k] as number}{unit}</b></label>
      <input id={`st-${k}`} type="range" min={SLIDE_RANGES[k][0]} max={SLIDE_RANGES[k][1]} step={k === "width" ? 20 : 5} value={s.style[k] as number} onChange={(e) => st({ [k]: Number(e.target.value) } as Partial<SlideStyle>)} data-slx-range={k} /></div>
  );
  const src = file ?? (s.imageUrl && /^https:\/\//.test(s.imageUrl) && !v.hasUpload ? s.imageUrl : s.imageSrc);
  const bad = (k: string) => (state.fields?.includes(k) ? { style: { borderColor: "var(--c-err)" } } : {});
  const linkOpts = (
    <datalist id="slideLinks">
      {LINKS.map(([h, l]) => <option key={h} value={h}>{l}</option>)}
      {categories.map((c) => <option key={c.slug} value={`/category/${c.slug}`}>{`หมวด: ${c.name}`}</option>)}
    </datalist>
  );
  return (
    <form onSubmit={onSubmit} className="pform">
      <input type="hidden" name="id" value={v.id} />
      <input type="hidden" name="focalX" value={s.focalX} />
      <input type="hidden" name="focalY" value={s.focalY} />
      <input type="hidden" name="eyebrowHtml" value={s.eyebrowHtml} />
      <input type="hidden" name="titleHtml" value={s.titleHtml} />
      <input type="hidden" name="subtitleHtml" value={s.subtitleHtml} />
      <input type="hidden" name="textStyle" value={JSON.stringify(s.style)} />
      <input type="hidden" name="align" value={s.align} />
      {linkOpts}
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      {state.ok && <div className="login-info" role="status">{state.ok}</div>}
      <div className="pform-grid">
        <div className="d-col">
          <div className="box">
            <h3>ตัวอย่าง (เดสก์ท็อป / มือถือ)</h3>
            <div className="slp-prevs"><SlidePreview s={s} src={src} /><SlidePreview s={s} src={src} mobile /></div>
            <small className="sub">ตัวอย่างใช้ขนาดจริงของหน้าแรก (คอม 1280px · มือถือ 390px) แล้วย่อให้พอดีกรอบ</small>
          </div>
          <div className="box">
            <h3>รูปภาพ <span className="sub">คลิกบนรูปเพื่อเลือกจุดที่ต้องการให้เห็นเสมอ (จุดโฟกัส)</span></h3>
            {src ? (
              <div className="focal" onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                set("focalX", Math.round(((e.clientX - r.left) / r.width) * 100));
                set("focalY", Math.round(((e.clientY - r.top) / r.height) * 100));
              }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="เลือกจุดโฟกัส" />
                <i style={{ left: `${s.focalX}%`, top: `${s.focalY}%` }} aria-hidden="true" />
              </div>
            ) : <div className="empty">ยังไม่มีรูป</div>}
            <small className="sub">จุดโฟกัส: {s.focalX}% , {s.focalY}%</small>
            <div className="two">
              <div className="field">
                <span className="lbl">อัปโหลดรูป</span>
                <label className="btn btn-outline btn-sm" htmlFor="image" style={{ width: "max-content" }}>เลือกรูปจากเครื่อง</label>
                <input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" {...bad("image")} onChange={(e) => { const f = e.target.files?.[0]; setFile(f ? URL.createObjectURL(f) : null); }} />
                <small>แนวนอน กว้างอย่างน้อย 1920px · ไม่เกิน 10 MB</small>
              </div>
              <div className="field"><label htmlFor="imageUrl">หรือ URL รูป (https://)</label><input id="imageUrl" name="imageUrl" value={s.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} placeholder="https://images.unsplash.com/..." {...bad("imageUrl")} /></div>
            </div>
            {v.hasUpload && <label className="chk-row"><input type="checkbox" name="clearImage" /> ลบรูปที่อัปโหลด (ใช้ URL แทน)</label>}
            <div className="field"><label htmlFor="alt">คำอธิบายรูป (สำหรับผู้พิการทางสายตา/SEO)</label><input id="alt" name="alt" value={s.alt} onChange={(e) => set("alt", e.target.value)} required maxLength={200} {...bad("alt")} /></div>
            <div className="field"><label htmlFor="credit">เครดิตภาพ (ถ้ามี)</label><input id="credit" name="credit" value={s.credit} onChange={(e) => set("credit", e.target.value)} maxLength={120} placeholder="เช่น Photo: ... / Unsplash" /></div>
          </div>
        </div>

        <div className="d-col">
          <div className="act">
            <h3>ข้อความ <span className="sub">Enter = ขึ้นบรรทัดใหม่ · เลือกข้อความแล้วกดปุ่มเพื่อจัดรูปแบบ</span></h3>
            <SlideRich id="eyebrow" label="ข้อความเล็กด้านบน" value={s.eyebrowHtml} onChange={(h) => set("eyebrowHtml", h)} max={SLIDE_LIMITS.eyebrow} maxLines={SLIDE_LIMITS.lines.eyebrow} placeholder="เช่น ไฟสวนและภูมิทัศน์" invalid={!!state.fields?.includes("eyebrow")} />
            <SlideRich id="title" label="หัวข้อ" value={s.titleHtml} onChange={(h) => set("titleHtml", h)} max={SLIDE_LIMITS.title} maxLines={SLIDE_LIMITS.lines.title} big required placeholder="หัวข้อหลักของสไลด์" invalid={!!state.fields?.includes("title")} hint="แนะนำไม่เกิน 2 บรรทัด · เน้นคำสำคัญด้วยสีส้มหรือตัวหนาพิเศษ" />
            <SlideRich id="subtitle" label="คำบรรยาย" value={s.subtitleHtml} onChange={(h) => set("subtitleHtml", h)} max={SLIDE_LIMITS.subtitle} maxLines={SLIDE_LIMITS.lines.subtitle} placeholder="รายละเอียดสั้น ๆ 1–2 บรรทัด" invalid={!!state.fields?.includes("subtitle")} />
            <div className="two">
              <div className="field"><label htmlFor="cta1Label">ปุ่มหลัก</label><input id="cta1Label" name="cta1Label" value={s.cta1Label} onChange={(e) => set("cta1Label", e.target.value)} required maxLength={40} {...bad("cta1Label")} /></div>
              <div className="field"><label htmlFor="cta1Href">ลิงก์ปุ่มหลัก</label><input id="cta1Href" name="cta1Href" list="slideLinks" value={s.cta1Href} onChange={(e) => set("cta1Href", e.target.value)} required {...bad("cta1Href")} /></div>
            </div>
            <div className="two">
              <div className="field"><label htmlFor="cta2Label">ปุ่มรอง (ไม่บังคับ)</label><input id="cta2Label" name="cta2Label" value={s.cta2Label} onChange={(e) => set("cta2Label", e.target.value)} maxLength={40} /></div>
              <div className="field"><label htmlFor="cta2Href">ลิงก์ปุ่มรอง</label><input id="cta2Href" name="cta2Href" list="slideLinks" value={s.cta2Href} onChange={(e) => set("cta2Href", e.target.value)} {...bad("cta2Href")} /></div>
            </div>
          </div>
          <div className="box slx" data-slide-style>
            <div className="slx-head">
              <h3>รูปแบบข้อความ</h3>
              {!isSlideStyleDefault(s.style) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => st(SLIDE_STYLE_DEFAULT)} data-slx-reset>คืนค่ารูปแบบเดิม</button>}
            </div>
            <h4>ตำแหน่ง</h4>
            <div className="two">
              <Seg name="align" label="แนวนอน" value={s.align} opts={[["LEFT", "ชิดซ้าย"], ["CENTER", "กึ่งกลาง"], ["RIGHT", "ชิดขวา"]]} onChange={(v) => set("align", v)} />
              <Seg name="vAlign" label="แนวตั้ง (คอม)" value={s.style.vAlign} opts={[["top", "บน"], ["middle", "กลาง"], ["bottom", "ล่าง"]]} onChange={(v) => st({ vAlign: v })} />
            </div>
            <div className="two">
              {range("width", "ความกว้างกล่องข้อความ", "px")}
              <div className="field slx-range"><label htmlFor="overlay">ความเข้มเงาบนรูป <b>{s.overlay}%</b></label><input id="overlay" name="overlay" type="range" min={30} max={90} value={s.overlay} onChange={(e) => set("overlay", Number(e.target.value))} /></div>
            </div>
            <h4>หัวข้อ</h4>
            <div className="two">
              {range("titleSize", "ขนาด")}
              {range("lineHeight", "ระยะห่างบรรทัด", "")}
            </div>
            <div className="two">
              <Seg name="titleWeight" label="ความหนา" value={s.style.titleWeight} opts={[[600, "ปกติ"], [700, "หนา"], [800, "หนามาก"], [900, "พิเศษ"]]} onChange={(v) => st({ titleWeight: v })} />
              <ColorField id="title" label="สีหัวข้อ" value={s.style.titleColor} fallback="#FFFFFF" onChange={(v) => st({ titleColor: v })} />
            </div>
            <h4>คำบรรยาย · ข้อความเล็ก</h4>
            <div className="two">
              {range("subSize", "ขนาดคำบรรยาย")}
              <ColorField id="sub" label="สีคำบรรยาย" value={s.style.subColor} fallback="#E0E0E0" onChange={(v) => st({ subColor: v })} />
            </div>
            <div className="two">
              {range("eyebrowSize", "ขนาดข้อความเล็ก")}
              <ColorField id="eyebrow" label="สีข้อความเล็ก" value={s.style.eyebrowColor} fallback="#FFB692" onChange={(v) => st({ eyebrowColor: v })} />
            </div>
            <label className="chk-row"><input type="checkbox" checked={s.style.eyebrowLine} onChange={(e) => st({ eyebrowLine: e.target.checked })} data-slx-eline /> เส้นสีส้มหน้าข้อความเล็ก</label>
            <h4>เงา · ปุ่ม · มือถือ</h4>
            <Seg name="shadow" label="เงาตัวอักษร (ช่วยให้อ่านง่ายบนรูปสว่าง)" value={s.style.shadow} opts={[[0, "ไม่มี"], [1, "อ่อน"], [2, "ปกติ"], [3, "เข้ม"]]} onChange={(v) => st({ shadow: v })} />
            <div className="two">
              <Seg name="btn1" label="แบบปุ่มหลัก" value={s.style.btn1} opts={(Object.keys(SLIDE_BTNS) as SlideBtn[]).map((b) => [b, SLIDE_BTNS[b]])} onChange={(v) => st({ btn1: v })} />
              <Seg name="btn2" label="แบบปุ่มรอง" value={s.style.btn2} opts={(Object.keys(SLIDE_BTNS) as SlideBtn[]).map((b) => [b, SLIDE_BTNS[b]])} onChange={(v) => st({ btn2: v })} />
            </div>
            {range("mobileSize", "ขนาดหัวข้อบนมือถือ")}
          </div>
          <div className="box">
            <h3>การแสดงผล</h3>
            <label className="chk-row"><input type="checkbox" name="isActive" checked={s.isActive} onChange={(e) => set("isActive", e.target.checked)} /> แสดงบนหน้าแรก</label>
            <div className="two">
              <div className="field"><label htmlFor="startAt">เริ่มแสดง (ไม่บังคับ)</label><input id="startAt" name="startAt" type="datetime-local" value={s.startAt} onChange={(e) => set("startAt", e.target.value)} /></div>
              <div className="field"><label htmlFor="endAt">หยุดแสดง (ไม่บังคับ)</label><input id="endAt" name="endAt" type="datetime-local" value={s.endAt} onChange={(e) => set("endAt", e.target.value)} {...bad("endAt")} /></div>
            </div>
            <small className="sub">เหมาะกับโปรโมชันช่วงเวลา — หน้าแรกเปลี่ยนสไลด์ให้เองเมื่อถึงเวลา (เวลาไทย)</small>
            <div className="act-row">
              <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "กำลังบันทึก…" : "บันทึกสไลด์"}</button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
