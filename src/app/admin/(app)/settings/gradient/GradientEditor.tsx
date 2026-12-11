"use client";
// ตัวแก้ไขสีไล่ระดับ: หัวข้อ (สไลด์ / หัวข้อส่วน / ข้อความเล็กเหนือหัวข้อ) + ปุ่มหลัก (ใส่ตะกร้า / ปุ่มสีหลัก)
// ชุดสีสำเร็จรูป · สีเอง 2–4 สี (เพิ่ม/ลบ/สลับ) · มุม (ปุ่มลัด + แถบเลื่อน) · ตัวอย่างสดกลางวัน/กลางคืน ใช้ CSS ชุดเดียวกับหน้าร้าน (gradientCss กับราก .gr-pv)
// แสดงความต่างสีกับพื้น (อ่านง่าย/ยาก) และสีที่ระบบปรับให้อัตโนมัติบนพื้นขาว
import { useMemo, useRef, useState } from "react";
import {
  GRAD_MAX_STOPS, GRAD_PRESETS, GRAD_SPEEDS, GRADIENT_DEFAULT, buttonInk, contrast, gradCss, gradientCss, readableOn, worstContrast,
  type Grad, type GradSpeed, type GradientSet,
} from "@/lib/gradient";
import { useFormAction } from "../../../_components/useFormAction";
import { saveGradient, type GradState } from "./actions";
import "./gradient.css";

const ANGLES: [number, string][] = [[90, "→"], [135, "↘"], [180, "↓"], [45, "↗"], [270, "←"]];
const PV = { light: ".gr-pv:not([data-pv=dark])", dark: ".gr-pv[data-pv=dark]" };

function GradCtl({ g, set, name }: { g: Grad; set: (g: Grad) => void; name: string }) {
  const key = (s: string[]) => s.join(",");
  return (
    <>
      <div className="gr-presets" role="group" aria-label={`ชุดสี ${name}`}>
        {GRAD_PRESETS.map((p) => {
          const on = key(p.stops) === key(g.stops);
          return (
            <button key={p.key} type="button" className={on ? "on" : undefined} aria-pressed={on} title={p.label} data-grad-preset={p.key} onClick={() => set({ stops: p.stops, angle: g.angle })}>
              <i style={{ background: gradCss({ stops: p.stops, angle: 90 }) }} />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>
      <div className="gr-row">
        <span className="gr-lbl">สี ({g.stops.length})</span>
        <div className="gr-stops">
          {g.stops.map((c, i) => (
            <div className="gr-stop" key={i}>
              <input type="color" value={c.toLowerCase()} aria-label={`${name} สีที่ ${i + 1}`} data-grad-color={i} onChange={(e) => set({ ...g, stops: g.stops.map((x, j) => (j === i ? e.target.value.toUpperCase() : x)) })} />
              <code>{c}</code>
              {g.stops.length > 2 && (
                <button type="button" className="gr-x" aria-label={`ลบสีที่ ${i + 1}`} onClick={() => set({ ...g, stops: g.stops.filter((_, j) => j !== i) })}>×</button>
              )}
            </div>
          ))}
          {g.stops.length < GRAD_MAX_STOPS && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ ...g, stops: [...g.stops, g.stops[g.stops.length - 1]] })}>+ เพิ่มสี</button>
          )}
          <button type="button" className="btn btn-outline btn-sm" title="สลับลำดับสี" onClick={() => set({ ...g, stops: [...g.stops].reverse() })}>⇄ สลับ</button>
        </div>
      </div>
      <div className="gr-row">
        <span className="gr-lbl">ทิศทาง</span>
        <div className="gr-angles" role="group" aria-label={`ทิศทาง ${name}`}>
          {ANGLES.map(([a, l]) => (
            <button key={a} type="button" className={g.angle === a ? "on" : undefined} aria-pressed={g.angle === a} onClick={() => set({ ...g, angle: a })} title={`${a}°`}>{l}</button>
          ))}
        </div>
        <input type="range" min={0} max={359} value={g.angle} aria-label={`มุม ${name}`} onChange={(e) => set({ ...g, angle: Number(e.target.value) })} />
        <output className="num">{g.angle}°</output>
      </div>
      <div className="gr-bar" style={{ background: gradCss(g) }} aria-hidden="true" />
    </>
  );
}

const Check = ({ checked, onChange, children, id }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; id?: string }) => (
  <label className="chk-row"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-grad={id} /> {children}</label>
);

export function GradientEditor({ init }: { init: GradientSet }) {
  const [saved, setSaved] = useState(init);
  const [g, setG] = useState(init);
  const [pv, setPv] = useState<"light" | "dark">("light");
  const [state, onSubmit, pending] = useFormAction<GradState>(saveGradient, {});
  const dirty = JSON.stringify(g) !== JSON.stringify(saved);
  const okAt = state.ok ? state.at : undefined;
  const lastOk = useRef(okAt);
  if (okAt !== lastOk.current) { lastOk.current = okAt; if (okAt) setSaved(g); }

  const t = g.text, b = g.button;
  const setT = (p: Partial<GradientSet["text"]>) => setG((x) => ({ ...x, text: { ...x.text, ...p } }));
  const setB = (p: Partial<GradientSet["button"]>) => setG((x) => ({ ...x, button: { ...x.button, ...p } }));
  const css = useMemo(() => gradientCss(g, ".gr-pv", PV), [g]);
  const soft = readableOn(t.stops);
  const adjusted = soft.some((c, i) => c !== t.stops[i]);
  const ink = buttonInk(b);
  const inkC = worstContrast(b.stops, ink);

  return (
    <form onSubmit={onSubmit} className="gr">
      <input type="hidden" name="gradient" value={JSON.stringify(g)} />
      <div className="gr-col">
        <section className="box gr-box" aria-labelledby="grText">
          <div className="gr-head">
            <h3 id="grText">หัวข้อไล่สี</h3>
            <label className="gr-switch"><input type="checkbox" checked={t.on} onChange={(e) => setT({ on: e.target.checked })} data-grad="text-on" /> <span>{t.on ? "เปิด" : "ปิด"}</span></label>
          </div>
          <fieldset disabled={!t.on} className="gr-fs">
            <div className="gr-row gr-areas">
              <span className="gr-lbl">ใช้กับ</span>
              <Check checked={t.hero} onChange={(v) => setT({ hero: v })} id="text-hero">หัวข้อสไลด์หน้าแรก</Check>
              <Check checked={t.heading} onChange={(v) => setT({ heading: v })} id="text-heading">หัวข้อส่วนต่างๆ (ทุกหน้า)</Check>
              <Check checked={t.eyebrow} onChange={(v) => setT({ eyebrow: v })} id="text-eyebrow">ข้อความเล็กเหนือหัวข้อ</Check>
              <Check checked={t.brand} onChange={(v) => setT({ brand: v })} id="text-brand">ชื่อร้าน (หัวเว็บ / ท้ายเว็บ)</Check>
              <Check checked={t.cta} onChange={(v) => setT({ cta: v })} id="text-cta">หัวข้อแถบปรึกษา (ก่อนท้ายเว็บ)</Check>
            </div>
            <div className="gr-row">
              <span className="gr-lbl">สีไหล</span>
              <label className="chk-row"><input type="checkbox" checked={t.anim} onChange={(e) => setT({ anim: e.target.checked })} data-grad="text-anim" /> ตัวอักษรไล่สีเคลื่อนไหวช้าๆ</label>
              <div className="gr-angles" role="group" aria-label="ความเร็วสีไหล">
                {(Object.keys(GRAD_SPEEDS) as GradSpeed[]).map((k) => (
                  <button key={k} type="button" disabled={!t.anim} className={t.speed === k ? "on" : undefined} aria-pressed={t.speed === k} onClick={() => setT({ speed: k })} data-grad-speed={k}>{GRAD_SPEEDS[k].label}</button>
                ))}
              </div>
              <small className="gr-good">หยุดนิ่งเองสำหรับผู้ที่ตั้ง “ลดการเคลื่อนไหว” ในเครื่อง</small>
            </div>
            <GradCtl g={t} set={(x) => setT(x)} name="หัวข้อ" />
            <p className={`gr-note${adjusted ? " warn" : ""}`} data-grad-readable>
              {adjusted ? (
                <>บนพื้นขาว (ธีมกลางวัน) ระบบปรับสีที่สว่างเกินให้เข้มขึ้นอัตโนมัติ เพื่อให้อ่านง่าย: <span className="gr-mini" style={{ background: gradCss({ stops: soft, angle: 90 }) }} /> · ธีมกลางคืนและสไลด์ใช้สีจริง</>
              ) : (
                <>อ่านง่ายทั้งพื้นขาวและพื้นเข้ม (ความต่างสีต่ำสุดบนพื้นขาว {worstContrast(t.stops, "#FFFFFF").toFixed(1)}:1)</>
              )}
            </p>
          </fieldset>
        </section>

        <section className="box gr-box" aria-labelledby="grBtn">
          <div className="gr-head">
            <h3 id="grBtn">ปุ่มไล่สี</h3>
            <label className="gr-switch"><input type="checkbox" checked={b.on} onChange={(e) => setB({ on: e.target.checked })} data-grad="button-on" /> <span>{b.on ? "เปิด" : "ปิด"}</span></label>
          </div>
          <fieldset disabled={!b.on} className="gr-fs">
            <div className="gr-row gr-areas">
              <span className="gr-lbl">ใช้กับ</span>
              <Check checked={b.cart} onChange={(v) => setB({ cart: v })} id="button-cart">ปุ่ม &quot;ใส่ตะกร้า&quot; บนการ์ดสินค้า</Check>
              <Check checked={b.primary} onChange={(v) => setB({ primary: v })} id="button-primary">ปุ่มสีหลัก (สั่งซื้อ / ขอใบเสนอราคา / ดูสินค้า)</Check>
            </div>
            <GradCtl g={b} set={(x) => setB(x)} name="ปุ่ม" />
            <div className="gr-row">
              <span className="gr-lbl">ตัวอักษรบนปุ่ม</span>
              <div className="gr-angles" role="group" aria-label="สีตัวอักษรบนปุ่ม">
                {([["auto", "อัตโนมัติ"], ["light", "ขาว"], ["dark", "ดำ"]] as const).map(([k, l]) => (
                  <button key={k} type="button" className={b.ink === k ? "on" : undefined} aria-pressed={b.ink === k} onClick={() => setB({ ink: k })} data-grad-ink={k}>{l}</button>
                ))}
              </div>
              <small className={inkC < 3 ? "gr-bad" : "gr-good"}>ความต่างสี {inkC.toFixed(1)}:1 {inkC < 3 ? "— อ่านยาก ลองเปลี่ยนสีหรือ “อัตโนมัติ”" : "— อ่านง่าย"}</small>
            </div>
            <Check checked={b.anim} onChange={(v) => setB({ anim: v })} id="button-anim">ชี้เมาส์แล้วสีเลื่อนนุ่มๆ (ปิดเองสำหรับผู้ที่ตั้งลดการเคลื่อนไหว)</Check>
          </fieldset>
        </section>

        <div className="gr-foot">
          <button className="btn btn-primary" type="submit" disabled={pending || !dirty}>{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
          <button className="btn btn-outline" type="button" disabled={!dirty} onClick={() => setG(saved)}>ยกเลิกการแก้ไข</button>
          <span className="spacer" />
          <button className="btn btn-outline" type="button" onClick={() => setG({ text: { ...GRADIENT_DEFAULT.text }, button: { ...GRADIENT_DEFAULT.button } })}>ค่าเริ่มต้น (ปิดทั้งหมด)</button>
        </div>
        {state.error && <div className="login-err" role="alert">{state.error}</div>}
      </div>

      <aside className="gr-pv-col" aria-label="ตัวอย่างสด">
        <div className="gr-pv-h">
          <b>ตัวอย่างสด</b>
          {dirty && <span className="gr-unsaved">ยังไม่ได้บันทึก</span>}
          <span className="spacer" />
          <div className="gr-angles" role="group" aria-label="พื้นตัวอย่าง">
            <button type="button" className={pv === "light" ? "on" : undefined} aria-pressed={pv === "light"} onClick={() => setPv("light")} data-grad-pv="light">☀ กลางวัน</button>
            <button type="button" className={pv === "dark" ? "on" : undefined} aria-pressed={pv === "dark"} onClick={() => setPv("dark")} data-grad-pv="dark">☾ กลางคืน</button>
          </div>
        </div>
        <style>{css}</style>
        <div className="gr-pv" data-pv={pv} data-grad-preview>
          <div className="pv-head"><span className="logo"><span className="logo-mark" aria-hidden="true"><span /></span><span><span className="logo-name">มองดูเว็บ</span><small>MONGDOWEB LED</small></span></span></div>
          <div className="pv-hero">
            <p className="pv-hero-eb">ไฟสวนและภูมิทัศน์</p>
            <h2 className="s-title">สวนที่สวยที่สุด<br />คือสวนที่สวยทั้งวัน</h2>
            <div className="pv-ctas">
              <span className="btn btn-primary">ดูไฟสวน →</span>
              <span className="pv-ghost">ช่วยเลือกรุ่นให้</span>
            </div>
          </div>
          <div className="pv-sec">
            <div className="eyebrow">สินค้าขายดี</div>
            <h2 className="sec-title">ลูกค้าเลือกมากที่สุด</h2>
            <div className="pv-cards">
              {[["โคมไฟใต้น้ำ RGB 9W", "฿1,890"], ["ไฟส่องต้นไม้ 3W", "฿490"]].map(([n, p]) => (
                <div className="pv-card" key={n}>
                  <div className="pv-img" aria-hidden="true" />
                  <b>{n}</b>
                  <div className="pv-buy"><span>{p}</span><span className="add-btn">ใส่ตะกร้า</span></div>
                </div>
              ))}
            </div>
          </div>
          <div className="pv-finder">
            <div className="eyebrow">ตัวช่วยเลือกไฟ</div>
            <h2 className="sec-title">ไม่แน่ใจว่าควรใช้รุ่นไหน?</h2>
            <p>ส่วนพื้นเข้มในธีมกลางวันใช้สีจริงเสมอ</p>
          </div>
          <div className="cta pv-cta">
            <h2>ไม่แน่ใจว่าควรใช้ไฟรุ่นไหน?</h2>
            <p>ส่งรูปพื้นที่มาให้ทีมงานช่วยแนะนำ ฟรี</p>
          </div>
          <div className="footer pv-foot"><span className="logo"><span className="logo-mark" aria-hidden="true"><span /></span><span><span className="logo-name">มองดูเว็บ</span><small>MONGDOWEB LED</small></span></span></div>
        </div>
        <p className="gr-pv-note">เบราว์เซอร์รุ่นเก่าที่ไม่รองรับตัวอักษรไล่สี และโหมดคอนทราสต์สูงของ Windows จะแสดงหัวข้อเป็นสีปกติอัตโนมัติ · ความต่างพื้นขาวกับสีแรก {contrast(t.stops[0], "#FFFFFF").toFixed(1)}:1</p>
      </aside>
    </form>
  );
}
