"use client";
// ตัวแก้ไขโลโก้และชื่อร้าน: ชื่อ · บรรทัดเล็ก · สัญลักษณ์ (เดิม/รูปโลโก้/ไม่มี) · อัปโหลดโลโก้หลัก + โลโก้พื้นเข้ม · ความสูง · แสดงชื่อข้างโลโก้
// ตัวอย่างสด 4 จุดใช้ HTML ชุดเดียวกับหน้าร้าน (brandHtml): หัวเว็บกลางวัน · หัวเว็บกลางคืน · มือถือ · ท้ายเว็บ
// รูปอัปโหลดทันทีที่เลือก (POST /admin/home/brand/upload) แล้วเก็บ key ไว้ บันทึกจริงเมื่อกด "บันทึก"
import Link from "@/app/admin/_components/AdminLink";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  BRAND_DEFAULT, BRAND_FAV_PAD, BRAND_FAVS, BRAND_FX, BRAND_GAP, BRAND_H_MAX, BRAND_H_MIN, BRAND_MARKS, BRAND_NAME_MAX, BRAND_NAME_SIZE, BRAND_PAD, BRAND_SHAPES,
  BRAND_SUB_MAX, BRAND_SUB_SIZE, BRAND_WEIGHTS, HEX_RE, brandHtml, brandUrls, parseBrand, type Brand,
} from "@/lib/brand";
import { FileDrop } from "@/components/file-drop/FileDrop";
import { FillPicker } from "./FillPicker";
import { notifySave } from "../../../_components/save-notify";
import { saveBrand } from "../actions";

type Slot = "logoKey" | "darkKey" | "favKey";

/** ปุ่มเลือกแบบแถบ (segmented) */
function Seg<T extends string | number>({ id, value, items, onPick }: { id: string; value: T; items: { v: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="br-seg" role="radiogroup" data-brand-seg={id}>
      {items.map((it) => (
        <button key={String(it.v)} type="button" role="radio" aria-checked={value === it.v} className={value === it.v ? "on" : ""} data-v={String(it.v)} onClick={() => onPick(it.v)}>{it.label}</button>
      ))}
    </div>
  );
}
/** แถบเลื่อน + ตัวเลข */
function Range({ id, label, value, min, max, unit = "px", onChange }: { id: string; label: string; value: number; min: number; max: number; unit?: string; onChange: (n: number) => void }) {
  return (
    <div className="br-row">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} data-brand-range={id} />
      <output>{value}{unit}</output>
    </div>
  );
}
const SWATCHES = ["#FDE2D5", "#FFE8A3", "#D7F0E2", "#D8E9FF", "#EADCFB", "#F2F0EB", "#F26B38", "#1C1C1C"];
/** เลือกสี: ช่องสีสำเร็จรูป + วงล้อสี + รหัส HEX · "" = ค่าเดิม */
function ColorPick({ id, label, value, def, onChange, swatches = SWATCHES }: { id: string; label: string; value: string; def: string; onChange: (v: string) => void; swatches?: string[] }) {
  // ระหว่างพิมพ์ใช้ข้อความที่พิมพ์ · ออกจากช่องแล้วกลับไปแสดงค่าจริง (ค่าเปลี่ยนจากปุ่มอื่น/ยกเลิกการแก้ไขก็ตรงเสมอ)
  const [draft, setDraft] = useState<string | null>(null);
  const txt = draft ?? value;
  const setTxt = (v: string) => { if (draft !== null) setDraft(v); };
  const shown = value || def || "#FFFFFF";
  return (
    <div className="br-color" data-brand-color={id}>
      <span className="br-color-l">{label}</span>
      <div className="br-sw">
        {swatches.map((c) => (
          <button key={c} type="button" className={`br-sw-i${value.toUpperCase() === c ? " on" : ""}`} style={{ background: c }} aria-label={c} title={c} onClick={() => { onChange(c); setTxt(c); }} />
        ))}
        <label className="br-sw-i br-sw-pick" title="เลือกสีเอง" style={{ background: shown }}>
          <input type="color" value={shown} onChange={(e) => { const v = e.target.value.toUpperCase(); onChange(v); setTxt(v); }} aria-label={`${label} — เลือกสีเอง`} />
        </label>
        <input id={id} className="br-hex" value={txt} onFocus={() => setDraft(value)} onBlur={() => setDraft(null)} placeholder={def || "โปร่งใส"} maxLength={7} aria-invalid={!!txt && !HEX_RE.test(txt)}
          onChange={(e) => { const v = e.target.value.trim(); setDraft(v); if (!v || HEX_RE.test(v)) onChange(v.toUpperCase()); }} />
        <button type="button" className="btn btn-outline btn-sm" disabled={!value} onClick={() => { onChange(""); setTxt(""); }}>ค่าเดิม</button>
      </div>
    </div>
  );
}

export function BrandEditor({ init, custom }: { init: Brand; custom: boolean }) {
  const router = useRouter();
  const [b, setB] = useState<Brand>(init);
  const [saved, setSaved] = useState(JSON.stringify(init));
  const [busy, setBusy] = useState<Slot | null>(null);
  const [upErr, setUpErr] = useState<Partial<Record<Slot, string>>>({});
  const [pending, start] = useTransition();
  const set = (p: Partial<Brand>) => setB((x) => ({ ...x, ...p }));
  const dirty = JSON.stringify(b) !== saved;
  // ตัวอย่างใช้ค่าที่ผ่านกฎเดียวกับหน้าร้าน (ชื่อว่าง = ชื่อเดิม, แบบรูปแต่ยังไม่มีรูป = สัญลักษณ์เดิม)
  const view = parseBrand(b);
  const urls = brandUrls(view);

  const upload = async (slot: Slot, file: File | undefined) => {
    if (!file) return;
    setBusy(slot);
    setUpErr((e) => ({ ...e, [slot]: undefined }));
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await fetch("/admin/home/brand/upload", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { key?: string; error?: string };
      if (!r.ok || !j.key) throw new Error(j.error || "อัปโหลดไม่สำเร็จ");
      set(slot === "logoKey" ? { logoKey: j.key, mark: "image" } : slot === "darkKey" ? { darkKey: j.key } : { favKey: j.key, fav: "upload" });
    } catch (e) {
      setUpErr((x) => ({ ...x, [slot]: e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ" }));
    } finally {
      setBusy(null);
    }
  };

  const submit = (intent: "save" | "reset") => {
    if (intent === "reset" && !confirm("คืนค่าโลโก้และชื่อร้านเดิม (จุดส้ม + มองดูเว็บ)?")) return;
    const fd = new FormData();
    fd.set("intent", intent);
    fd.set("data", JSON.stringify(b));
    start(async () => {
      const r = await saveBrand(fd);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [`br-${r.field}`] : undefined } : { ok: true, title: intent === "reset" ? "คืนค่าสำเร็จ" : "บันทึกสำเร็จ", message: r.ok, viewHref: "/", viewLabel: "ดูหน้าร้าน" });
      if (r.ok) {
        const next = intent === "reset" ? { ...BRAND_DEFAULT } : parseBrand(b);
        setB(next);
        setSaved(JSON.stringify(next));
        router.refresh();
      } else if (r.field) document.getElementById(`br-${r.field}`)?.focus();
    });
  };

  const slotBox = (slot: Slot, title: string, hint: string) => {
    const k = b[slot];
    return (
      <div className="br-slot" data-brand-slot={slot}>
        <div className="br-slot-h">
          <b>{title}</b>
          <small>{hint}</small>
        </div>
        <div className={`br-thumb${slot === "darkKey" ? " on-dark" : ""}`}>
          {k ? (
            // eslint-disable-next-line @next/next/no-img-element -- รูปจาก /media
            <img src={`/media/${k}`} alt="" />
          ) : (
            <span>{busy === slot ? "กำลังอัปโหลด…" : "ยังไม่มีรูป"}</span>
          )}
        </div>
        <FileDrop id={`br-${slot === "logoKey" ? "logo" : slot === "darkKey" ? "dark" : "fav"}`} accept="image/png,image/jpeg,image/webp" compact noList disabled={busy !== null}
          label={k ? "เปลี่ยนรูป" : slot === "favKey" ? "เลือกรูปไอคอน" : "เลือกรูปโลโก้"} hint={slot === "favKey" ? "รูปจัตุรัส ≥ 512px · PNG พื้นใส (แนะนำ)" : "PNG พื้นใส (แนะนำ) · JPG · WEBP · ไม่เกิน 10 MB"}
          onChange={(e) => { void upload(slot, e.target.files?.[0]); e.target.value = ""; }} />
        {k && <button type="button" className="btn btn-outline btn-sm br-rm" data-brand-remove={slot} onClick={() => set(slot === "logoKey" ? { logoKey: null, mark: b.mark === "image" ? "dot" : b.mark, fav: b.fav === "logo" ? "default" : b.fav } : slot === "darkKey" ? { darkKey: null } : { favKey: null, fav: b.fav === "upload" ? "default" : b.fav })}>ลบรูปนี้</button>}
        {upErr[slot] && <p className="br-err" role="alert">{upErr[slot]}</p>}
      </div>
    );
  };

  return (
    <form className="br" onSubmit={(e) => { e.preventDefault(); submit("save"); }} data-brand-editor>
      <div className="br-col">
        <section className="box br-box" aria-labelledby="brName">
          <h3 id="brName">ชื่อร้าน</h3>
          <div className="br-grid2">
            <div className="field">
              <label htmlFor="br-name">ชื่อร้านที่แสดงบนเว็บ</label>
              <input id="br-name" value={b.name} maxLength={BRAND_NAME_MAX} onChange={(e) => set({ name: e.target.value })} placeholder={BRAND_DEFAULT.name} data-brand-name />
              <small>{b.name.trim().length}/{BRAND_NAME_MAX} · ตั้งสีด้านล่าง (ค่าเดิม = ตามธีม / “สีไล่ระดับ” ของร้าน)</small>
            </div>
            <div className="field">
              <label htmlFor="br-sub">บรรทัดเล็กใต้ชื่อ (ไม่บังคับ)</label>
              <input id="br-sub" value={b.sub} maxLength={BRAND_SUB_MAX} onChange={(e) => set({ sub: e.target.value })} placeholder="เช่น MONGDOWEB LED" data-brand-sub />
              <small>{b.sub.trim().length}/{BRAND_SUB_MAX} · เว้นว่าง = ไม่แสดง · มือถือซ่อนอัตโนมัติ</small>
            </div>
          </div>
          <div className="br-fills">
            <FillPicker id="name" label="สีชื่อร้าน" value={b.nameFill} sample={view.name} onChange={(f) => set({ nameFill: f })} />
            <FillPicker id="sub" label="สีบรรทัดเล็ก" value={b.subFill} sample={view.sub || "MONGDOWEB LED"} onChange={(f) => set({ subFill: f })} />
          </div>
          <p className="br-note">ชื่อบนใบเสนอราคา/ใบแจ้งหนี้/ใบเสร็จ ใช้ “ชื่อร้าน (ตามกฎหมาย)” ใน <Link className="link" href="/admin/settings?tab=shop">ตั้งค่าร้าน</Link> แยกกัน</p>
        </section>

        <section className="box br-box" aria-labelledby="brMark">
          <h3 id="brMark">โลโก้</h3>
          <div className="br-marks" role="radiogroup" aria-label="สัญลักษณ์หน้าชื่อร้าน">
            {BRAND_MARKS.map((m) => {
              const disabled = m.key === "image" && !b.logoKey;
              return (
                <label key={m.key} className={`br-mark${b.mark === m.key ? " on" : ""}${disabled ? " off" : ""}`} data-brand-mark={m.key}>
                  <input type="radio" name="brMark" checked={b.mark === m.key} disabled={disabled} onChange={() => set({ mark: m.key })} />
                  <span className="br-mark-ic" aria-hidden="true">
                    {m.key === "dot" ? <i className="br-dot"><i /></i> : m.key === "image" ? (b.logoKey ? (
                      // eslint-disable-next-line @next/next/no-img-element -- รูปจาก /media
                      <img src={`/media/${b.logoKey}`} alt="" />
                    ) : <i className="br-img-ph">LOGO</i>) : <i className="br-txt-ph">Aa</i>}
                  </span>
                  <span><b>{m.label}</b><small>{disabled ? "อัปโหลดรูปด้านล่างก่อน" : m.hint}</small></span>
                </label>
              );
            })}
          </div>
          <div className="br-slots">
            {slotBox("logoKey", "รูปโลโก้หลัก", "ใช้บนพื้นสว่าง (หัวเว็บ หน้าชำระเงิน)")}
            {slotBox("darkKey", "โลโก้สำหรับพื้นเข้ม", "ไม่บังคับ — ใช้ที่ท้ายเว็บ ธีมกลางคืน และเมนูหลังบ้าน")}
          </div>
          <fieldset className="br-fs" disabled={view.mark !== "image"}>
            <div className="br-row">
              <label htmlFor="br-h">ความสูงโลโก้</label>
              <input id="br-h" type="range" min={BRAND_H_MIN} max={BRAND_H_MAX} value={b.logoH} onChange={(e) => set({ logoH: Number(e.target.value) })} data-brand-h />
              <output>{b.logoH}px</output>
            </div>
            <label className="chk-row">
              <input type="checkbox" checked={b.showText} onChange={(e) => set({ showText: e.target.checked })} data-brand-text />
              แสดงชื่อร้านข้างโลโก้ <small>(ปิดได้ถ้าในรูปมีชื่อร้านอยู่แล้ว)</small>
            </label>
          </fieldset>
        </section>

        <section className="box br-box" aria-labelledby="brIc" id="br-ic">
          <h3 id="brIc">พื้นหลังไอคอน</h3>
          <p className="br-sub">พื้นที่อยู่หลังสัญลักษณ์/รูปโลโก้ (ไม่มีผลกับแบบตัวหนังสืออย่างเดียว)</p>
          <div className="br-shapes" role="radiogroup" aria-label="รูปทรงพื้นหลังไอคอน">
            {BRAND_SHAPES.map((sh) => (
              <button key={sh.key} type="button" role="radio" aria-checked={b.icShape === sh.key} className={`br-shape${b.icShape === sh.key ? " on" : ""}`} data-brand-shape={sh.key} onClick={() => set({ icShape: sh.key })}>
                <i className={`br-shape-ic s-${sh.key}`} aria-hidden="true" style={{ ["--c" as string]: b.icColor || "#FDE2D5" }} />
                <span>{sh.label}</span>
              </button>
            ))}
          </div>
          <fieldset className="br-fs" disabled={b.icShape === "none"}>
            <ColorPick id="br-icColor" label="สีพื้นหลัง" value={b.icColor} def="#FDE2D5" onChange={(v) => set({ icColor: v })} />
            <Range id="br-icPad" label="ขนาดพื้นหลัง" value={b.icPad} min={BRAND_PAD.min} max={BRAND_PAD.max} onChange={(n) => set({ icPad: n })} />
            <p className="br-hint">ธีมกลางคืนและท้ายเว็บผสมสีให้เข้มลงอัตโนมัติ เพื่อไม่ให้สว่างจ้าบนพื้นมืด</p>
          </fieldset>
          {view.mark === "dot" && (
            <div className="br-fs">
              <ColorPick id="br-markColor" label="สีสัญลักษณ์ (สี่เหลี่ยมจุดขาว)" value={b.markColor} def="#F26B38" onChange={(v) => set({ markColor: v })}
                swatches={["#F26B38", "#E0442A", "#D9A400", "#1F9D5B", "#1D6FD1", "#6B3FD1", "#1C1C1C", "#0E7C86"]} />
            </div>
          )}
        </section>

        <section className="box br-box" aria-labelledby="brFx" id="br-fx">
          <h3 id="brFx">เอฟเฟกต์ไอคอน</h3>
          <p className="br-sub">ชี้เมาส์ที่การ์ดเพื่อดูตัวอย่าง · บนมือถือเล่นตอนแตะ</p>
          <div className="br-fxs" role="radiogroup" aria-label="เอฟเฟกต์ไอคอน">
            {BRAND_FX.map((fx) => {
              const demo = parseBrand({ ...b, icFx: fx.key, icLoop: false, mark: view.mark === "none" ? "dot" : view.mark, layout: "left", showText: false, name: b.name });
              const html = brandHtml(demo, urls, "header").replace(/<div class="logo-txt[\s\S]*$/, "");
              return (
                <label key={fx.key} className={`br-fxc${b.icFx === fx.key ? " on" : ""}`} data-brand-fx={fx.key}>
                  <input type="radio" name="brFx" checked={b.icFx === fx.key} onChange={() => set({ icFx: fx.key })} />
                  <span className="br-fxc-demo" dangerouslySetInnerHTML={{ __html: html }} />
                  <span className="br-fxc-t"><b>{fx.label}</b><small>{fx.hint}</small></span>
                </label>
              );
            })}
          </div>
          <label className="chk-row">
            <input type="checkbox" checked={b.icLoop} disabled={b.icFx === "none"} onChange={(e) => set({ icLoop: e.target.checked })} data-brand-loop />
            เล่นเอฟเฟกต์วนตลอดเวลา (ช้า ๆ) <small>(ผู้ที่ตั้งเครื่องให้ลดการเคลื่อนไหวจะเห็นแบบนิ่ง)</small>
          </label>
        </section>

        <section className="box br-box" aria-labelledby="brLay" id="br-lay">
          <h3 id="brLay">การจัดวางและตัวอักษร</h3>
          <div className="br-opts">
            <div className="br-opt"><span>ตำแหน่งไอคอน</span>
              <Seg id="layout" value={b.layout} items={[{ v: "left", label: "ไอคอน | ชื่อ" }, { v: "right", label: "ชื่อ | ไอคอน" }]} onPick={(v) => set({ layout: v })} /></div>
            <div className="br-opt"><span>บรรทัดเล็ก</span>
              <Seg id="subPos" value={b.subPos} items={[{ v: "below", label: "ใต้ชื่อ" }, { v: "above", label: "เหนือชื่อ" }]} onPick={(v) => set({ subPos: v })} /></div>
            <div className="br-opt"><span>ความหนาชื่อร้าน</span>
              <Seg id="nameWeight" value={b.nameWeight} items={BRAND_WEIGHTS.map((w) => ({ v: w, label: w === 500 ? "ปกติ" : w === 600 ? "กลาง" : w === 700 ? "หนา" : "หนามาก" }))} onPick={(v) => set({ nameWeight: v })} /></div>
          </div>
          <Range id="br-nameSize" label="ขนาดชื่อร้าน" value={b.nameSize} min={BRAND_NAME_SIZE.min} max={BRAND_NAME_SIZE.max} onChange={(n) => set({ nameSize: n })} />
          <Range id="br-subSize" label="ขนาดบรรทัดเล็ก" value={b.subSize} min={BRAND_SUB_SIZE.min} max={BRAND_SUB_SIZE.max} onChange={(n) => set({ subSize: n })} />
          <Range id="br-gap" label="ระยะไอคอน–ชื่อ" value={b.gap} min={BRAND_GAP.min} max={BRAND_GAP.max} onChange={(n) => set({ gap: n })} />
          <label className="chk-row">
            <input type="checkbox" checked={b.footStack} onChange={(e) => set({ footStack: e.target.checked })} data-brand-footstack />
            ท้ายเว็บ: วางไอคอนไว้บนชื่อร้าน (กึ่งกลาง)
          </label>
          <p className="br-hint">มือถือย่อชื่อร้านลงอัตโนมัติ 12% และซ่อนบรรทัดเล็ก เพื่อไม่ให้หัวเว็บล้น</p>
        </section>

        <section className="box br-box" aria-labelledby="brFav" id="br-favbox">
          <h3 id="brFav">ไอคอนแท็บเบราว์เซอร์ (favicon) และไอคอนแอป</h3>
          <p className="br-sub">แสดงบนแท็บเบราว์เซอร์ บุ๊กมาร์ก ผลค้นหา Google และเมื่อลูกค้า “เพิ่มไปยังหน้าจอโฮม”</p>
          <div className="br-marks br-favs" role="radiogroup" aria-label="ไอคอนแท็บเบราว์เซอร์">
            {BRAND_FAVS.map((fv) => {
              const disabled = fv.key === "logo" && !b.logoKey;
              return (
                <label key={fv.key} className={`br-mark${b.fav === fv.key ? " on" : ""}${disabled ? " off" : ""}`} data-brand-fav={fv.key}>
                  <input type="radio" name="brFavMode" checked={b.fav === fv.key} disabled={disabled} onChange={() => set({ fav: fv.key })} />
                  <span><b>{fv.label}</b><small>{disabled ? "อัปโหลดรูปโลโก้หลักก่อน" : fv.hint}</small></span>
                </label>
              );
            })}
          </div>
          {b.fav === "upload" && <div className="br-slots br-slot-one">{slotBox("favKey", "รูปไอคอน", "รูปจัตุรัส เห็นชัดแม้ย่อเหลือ 16px")}</div>}
          <fieldset className="br-fs" disabled={b.fav === "default"}>
            <ColorPick id="br-favBg" label="พื้นหลังไอคอน (ว่าง = โปร่งใส)" value={b.favBg} def="" onChange={(v) => set({ favBg: v })}
              swatches={["#FFFFFF", "#FDE2D5", "#F26B38", "#1C1C1C", "#0E2A47", "#F2F0EB"]} />
            <div className="br-opt"><span>รูปทรง (เมื่อมีพื้นหลัง)</span>
              <Seg id="favShape" value={b.favShape} items={[{ v: "rounded", label: "มุมมน" }, { v: "circle", label: "วงกลม" }, { v: "square", label: "สี่เหลี่ยม" }]} onPick={(v) => set({ favShape: v })} /></div>
            <Range id="br-favPad" label="ขอบรอบรูป" value={b.favPad} min={BRAND_FAV_PAD.min} max={BRAND_FAV_PAD.max} unit="%" onChange={(n) => set({ favPad: n })} />
          </fieldset>
          <FavPreview b={view} name={view.name} />
        </section>

        <div className="br-foot">
          <button className="btn btn-primary" type="submit" disabled={pending || busy !== null || !dirty} data-brand-save>{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
          <button className="btn btn-outline" type="button" disabled={!dirty || pending} onClick={() => setB(JSON.parse(saved))}>ยกเลิกการแก้ไข</button>
          <span className="spacer" />
          {custom && <button className="btn btn-outline" type="button" disabled={pending} onClick={() => submit("reset")} data-brand-reset>คืนค่าเดิม</button>}
        </div>
      </div>

      <aside className="br-pv-col" aria-label="ตัวอย่างสด">
        <div className="br-pv-h"><b>ตัวอย่างสด</b><small>ชี้เมาส์ที่โลโก้เพื่อดูเอฟเฟกต์</small>{dirty && <span className="br-unsaved">ยังไม่ได้บันทึก</span>}</div>
        <div className="br-pv" data-brand-preview>
          <p className="br-cap">หัวเว็บ · ธีมกลางวัน</p>
          <div className="br-bar">
            <span className="logo" dangerouslySetInnerHTML={{ __html: brandHtml(view, urls, "header") }} />
            <span className="br-nav" aria-hidden="true"><i /><i /><i /><i /></span>
          </div>
          <p className="br-cap">หัวเว็บ · ธีมกลางคืน</p>
          <div className="br-bar dark" data-theme="dark">
            <span className="logo" dangerouslySetInnerHTML={{ __html: brandHtml(view, { logo: urls.dark ?? urls.logo, dark: null }, "header") }} />
            <span className="br-nav" aria-hidden="true"><i /><i /><i /><i /></span>
          </div>
          <p className="br-cap">มือถือ</p>
          <div className="br-bar br-phone">
            <span className="logo" dangerouslySetInnerHTML={{ __html: brandHtml(view, urls, "header", { sub: null }) }} />
            <span className="br-burger" aria-hidden="true">☰</span>
          </div>
          <p className="br-cap">ท้ายเว็บ</p>
          <div className="br-bar foot br-foot-pv">
            <span className="logo" dangerouslySetInnerHTML={{ __html: brandHtml(view, urls, "footer") }} />
          </div>
        </div>
        <p className="br-pv-note">ชื่อร้านใช้ที่หัวเว็บ เมนูมือถือ ท้ายเว็บ หน้าชำระเงิน แถบเมนูหลังบ้าน และหน้าเข้าสู่ระบบ</p>
      </aside>
    </form>
  );
}

/** ตัวอย่าง favicon บนแท็บเบราว์เซอร์ + ไอคอนแอป (วาดด้วย CSS จากค่าที่ยังไม่ได้บันทึก — ผลจริงสร้างที่ /api/brand-icon) */
function FavPreview({ b, name }: { b: Brand; name: string }) {
  const src = b.fav === "logo" && b.logoKey ? `/media/${b.logoKey}` : b.fav === "upload" && b.favKey ? `/media/${b.favKey}` : null;
  const icon = (px: number, app = false) => {
    if (b.fav === "default") {
      // eslint-disable-next-line @next/next/no-img-element -- ไอคอนเดิมใน public/icons
      return <img src={px > 64 ? "/icons/default-192.png" : "/icons/default-32.png"} alt="" width={px} height={px} />;
    }
    const pad = app ? Math.max(b.favPad, 10) : b.favPad;
    const radius = b.favBg ? (b.favShape === "circle" ? "50%" : b.favShape === "rounded" ? "22%" : "0") : app ? "22%" : "0";
    return (
      <span className="br-favi" style={{ width: px, height: px, background: b.favBg || (app ? "#FFFFFF" : "transparent"), borderRadius: radius, padding: `${(px * pad) / 100}px` }}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- รูปจาก /media
          <img src={src} alt="" />
        ) : <i className="br-favi-mark" style={{ background: b.markColor || "#F26B38" }}><i /></i>}
      </span>
    );
  };
  return (
    <div className="br-favpv" data-brand-fav-preview>
      <div className="br-tabs" aria-hidden="true">
        <span className="br-tab on">{icon(16)}<span className="br-tab-t">{name} — ไฟ LED</span><i>×</i></span>
        <span className="br-tab">{icon(16)}<span className="br-tab-t">สินค้าทั้งหมด</span><i>×</i></span>
      </div>
      <div className="br-apps" aria-hidden="true">
        <span className="br-app">{icon(56, true)}<small>{name}</small></span>
        <span className="br-app sm">{icon(32)}<small>32px</small></span>
      </div>
    </div>
  );
}
