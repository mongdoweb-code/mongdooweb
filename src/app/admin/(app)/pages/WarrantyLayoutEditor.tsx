"use client";
// รูปแบบหน้ารับประกัน (แบบ A): การ์ดสรุปด้านบน (≤4) · สี/ไอคอนของการ์ดหัวข้อ (จาก ## หัวข้อ ในเนื้อหา) · แถบติดต่อ + ปุ่ม · ตัวอย่างย่อ
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  TONE_ICON, WA_DEFAULT, WA_ICONS, WA_ICON_PATH, WA_LIMITS as L, WA_TONES, autoTone, sectionKey,
  type WaButton, type WaIcon, type WaTone, type WarrantyLayout,
} from "@/lib/warranty-layout";
import { notifySave } from "../../_components/save-notify";

type Res = { ok?: string; error?: string; field?: string };
type Heading = { title: string; numbered: boolean };

const Ic = ({ k }: { k: WaIcon }) => <svg className="wl-ic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: WA_ICON_PATH[k] }} />;
function move<T>(xs: T[], i: number, d: number) {
  const j = i + d;
  if (j < 0 || j >= xs.length) return xs;
  const n = [...xs];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}
const IconSelect = ({ value, onChange, label, allowAuto }: { value: WaIcon | ""; onChange: (v: WaIcon | "") => void; label: string; allowAuto?: boolean }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as WaIcon | "")}>
    {allowAuto && <option value="">ไอคอนตามสี</option>}
    {(Object.keys(WA_ICONS) as WaIcon[]).map((k) => <option key={k} value={k}>{WA_ICONS[k]}</option>)}
  </select>
);

export function WarrantyLayoutEditor({ initial, headings, custom, action }: { initial: WarrantyLayout; headings: Heading[]; custom: boolean; action: (f: FormData) => Promise<Res> }) {
  const router = useRouter();
  const [w, setW] = useState(initial);
  const [res, setRes] = useState<Res>({});
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();
  const put = (p: Partial<WarrantyLayout>) => { setW((x) => ({ ...x, ...p })); setDirty(true); };
  const setCard = (i: number, p: Partial<WarrantyLayout["cards"][number]>) => put({ cards: w.cards.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const setBtn = (i: number, p: Partial<WaButton>) => put({ cta: { ...w.cta, buttons: w.cta.buttons.map((b, j) => (j === i ? { ...b, ...p } : b)) } });
  const setSec = (title: string, p: Partial<{ tone: WaTone; icon: WaIcon | "" }>) => {
    const k = sectionKey(title);
    const cur = w.sections[k] ?? { tone: "auto" as WaTone, icon: "" as WaIcon | "" };
    put({ sections: { ...w.sections, [k]: { ...cur, ...p } } });
  };
  const bad = (k: string) => (res.field === k ? " bad" : "");
  const submit = (intent?: "reset") => {
    if (intent === "reset" && !confirm("คืนค่ารูปแบบหน้ารับประกันเป็นค่าเริ่มต้น? (ข้อความในหน้าไม่เปลี่ยน)")) return;
    const fd = new FormData();
    if (intent) fd.set("intent", intent);
    fd.set("data", JSON.stringify(w));
    start(async () => {
      const r = await action(fd);
      setRes(r);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [r.field] : undefined } : { ok: true, message: r.ok });
      if (!r.error) { setDirty(false); if (intent === "reset") setW(WA_DEFAULT); router.refresh(); }
    });
  };

  return (
    <section className="box wl" aria-labelledby="wlH" data-warranty-layout>
      <div className="wl-head">
        <div><h3 id="wlH">รูปแบบหน้ารับประกัน (แบบ A)</h3><p className="sub">ข้อความแก้ในช่อง “เนื้อหา” ด้านบน — แต่ละ <code>## หัวข้อ</code> = การ์ด 1 ใบ · รายการเลข (1. 2. 3.) ในการ์ดขั้นตอนจะแสดงเป็นช่องเรียงกัน</p></div>
        <a className="btn btn-outline btn-sm" href="/warranty" target="_blank" rel="noopener">ดูหน้าจริง ↗</a>
      </div>
      {res.error && <div className="login-err" role="alert">{res.error}</div>}

      <h4>1 · การ์ดสรุปด้านบน <small className="sub">({w.cards.length}/{L.cards} · ไม่มีการ์ด = ไม่แสดงแถบนี้)</small></h4>
      <ol className="wl-list">
        {w.cards.map((c, i) => (
          <li key={i} data-wl-card={i}>
            <span className="wl-pv-ic"><Ic k={c.icon} /></span>
            <input aria-label={`การ์ด ${i + 1} ตัวเลข/คำเด่น`} className={`wl-val${bad(`card-${i}`)}`} value={c.value} maxLength={L.value} placeholder="1 ปี" onChange={(e) => setCard(i, { value: e.target.value })} />
            <input aria-label={`การ์ด ${i + 1} คำอธิบาย`} value={c.label} maxLength={L.label} placeholder="คำอธิบายสั้น" onChange={(e) => setCard(i, { label: e.target.value })} />
            <IconSelect label={`การ์ด ${i + 1} ไอคอน`} value={c.icon} onChange={(v) => v && setCard(i, { icon: v })} />
            <button type="button" className="wl-b" aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => put({ cards: move(w.cards, i, -1) })}>↑</button>
            <button type="button" className="wl-b" aria-label="เลื่อนลง" disabled={i === w.cards.length - 1} onClick={() => put({ cards: move(w.cards, i, 1) })}>↓</button>
            <button type="button" className="wl-b wl-x" aria-label="ลบการ์ดนี้" onClick={() => put({ cards: w.cards.filter((_, j) => j !== i) })}>×</button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-outline btn-sm" disabled={w.cards.length >= L.cards} onClick={() => put({ cards: [...w.cards, { value: "", label: "", icon: "star" }] })}>+ เพิ่มการ์ด</button>

      <h4>2 · สีและไอคอนของแต่ละหัวข้อ</h4>
      {headings.length ? (
        <ul className="wl-list">
          {headings.map((h) => {
            const set = w.sections[sectionKey(h.title)] ?? { tone: "auto" as WaTone, icon: "" as WaIcon | "" };
            const tone = set.tone === "auto" ? autoTone(h.title, h.numbered) : set.tone;
            return (
              <li key={h.title} className={`wl-sec wl-t-${tone}`} data-wl-section={h.title}>
                <span className="wl-pv-ic"><Ic k={set.icon || TONE_ICON[tone]} /></span>
                <b className="wl-sec-t">{h.title}</b>
                <select aria-label={`สีหัวข้อ ${h.title}`} value={set.tone} onChange={(e) => setSec(h.title, { tone: e.target.value as WaTone })}>
                  {(Object.keys(WA_TONES) as WaTone[]).map((k) => <option key={k} value={k}>{k === "auto" ? `${WA_TONES.auto} → ${WA_TONES[autoTone(h.title, h.numbered)].split(" ·")[0]}` : WA_TONES[k]}</option>)}
                </select>
                <IconSelect label={`ไอคอนหัวข้อ ${h.title}`} value={set.icon} allowAuto onChange={(v) => setSec(h.title, { icon: v })} />
              </li>
            );
          })}
        </ul>
      ) : <p className="sub">ยังไม่มี <code>## หัวข้อ</code> ในเนื้อหา</p>}
      <p className="sub">เพิ่ม/แก้หัวข้อในเนื้อหาแล้วกดบันทึกเนื้อหาก่อน รายการด้านบนจะอัปเดตตาม</p>

      <h4>3 · แถบติดต่อด้านล่าง</h4>
      <label className="chk-row"><input type="checkbox" checked={w.cta.show} onChange={(e) => put({ cta: { ...w.cta, show: e.target.checked } })} data-wl-cta /> แสดงแถบติดต่อ</label>
      {w.cta.show && (
        <>
          <div className="wl-two">
            <div className="field"><label htmlFor="wlCtaT">หัวข้อ</label><input id="wlCtaT" value={w.cta.title} maxLength={L.title} onChange={(e) => put({ cta: { ...w.cta, title: e.target.value } })} /></div>
            <div className="field"><label htmlFor="wlCtaS">ข้อความรอง — ใช้ {"{{lineId}} {{phone}} {{hours}} {{email}}"} ได้</label><input id="wlCtaS" value={w.cta.sub} maxLength={L.sub} onChange={(e) => put({ cta: { ...w.cta, sub: e.target.value } })} /></div>
          </div>
          <ol className="wl-list">
            {w.cta.buttons.map((b, i) => (
              <li key={i} className={b.show ? "" : "off"}>
                <label className="chk-row"><input type="checkbox" checked={b.show} onChange={(e) => setBtn(i, { show: e.target.checked })} aria-label={`แสดงปุ่ม ${b.label}`} /></label>
                <input aria-label={`ข้อความปุ่ม ${i + 1}`} className={bad(`btn-${i}`)} value={b.label} maxLength={L.button} onChange={(e) => setBtn(i, { label: e.target.value })} />
                <input aria-label={`ลิงก์ปุ่ม ${i + 1}`} className={`wl-href${bad(`btn-${i}`)}`} value={b.href} maxLength={300} placeholder="line หรือ /claim" onChange={(e) => setBtn(i, { href: e.target.value, kind: e.target.value === "line" ? "line" : b.kind === "line" ? "outline" : b.kind })} />
                <select aria-label="แบบปุ่ม" value={b.kind} onChange={(e) => setBtn(i, { kind: e.target.value as WaButton["kind"] })}>
                  <option value="line">เขียว LINE</option><option value="primary">ส้ม (เด่น)</option><option value="outline">เส้นขอบ</option>
                </select>
                <button type="button" className="wl-b" aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => put({ cta: { ...w.cta, buttons: move(w.cta.buttons, i, -1) } })}>↑</button>
                <button type="button" className="wl-b wl-x" aria-label="ลบปุ่มนี้" onClick={() => put({ cta: { ...w.cta, buttons: w.cta.buttons.filter((_, j) => j !== i) } })}>×</button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn-outline btn-sm" disabled={w.cta.buttons.length >= 4} onClick={() => put({ cta: { ...w.cta, buttons: [...w.cta.buttons, { label: "", href: "/", kind: "outline", show: true }] } })}>+ เพิ่มปุ่ม</button>
          <p className="sub">ลิงก์ <code>line</code> = เปิดเพิ่มเพื่อน LINE ของร้าน · หน้าในเว็บขึ้นต้นด้วย / · เว็บอื่น https:// · โทร tel:</p>
        </>
      )}

      <div className="wl-foot">
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => submit()} data-wl-save>{pending ? "กำลังบันทึก…" : "บันทึกรูปแบบหน้า"}</button>
        {dirty && <span className="wl-unsaved">ยังไม่ได้บันทึก</span>}
        <span className="spacer" />
        {custom && <button type="button" className="btn btn-outline" disabled={pending} onClick={() => submit("reset")}>คืนค่าเริ่มต้น</button>}
      </div>
    </section>
  );
}
