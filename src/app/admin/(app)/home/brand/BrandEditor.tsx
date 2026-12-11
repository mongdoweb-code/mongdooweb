"use client";
// ตัวแก้ไขโลโก้และชื่อร้าน: ชื่อ · บรรทัดเล็ก · สัญลักษณ์ (เดิม/รูปโลโก้/ไม่มี) · อัปโหลดโลโก้หลัก + โลโก้พื้นเข้ม · ความสูง · แสดงชื่อข้างโลโก้
// ตัวอย่างสด 4 จุดใช้ HTML ชุดเดียวกับหน้าร้าน (brandHtml): หัวเว็บกลางวัน · หัวเว็บกลางคืน · มือถือ · ท้ายเว็บ
// รูปอัปโหลดทันทีที่เลือก (POST /admin/home/brand/upload) แล้วเก็บ key ไว้ บันทึกจริงเมื่อกด "บันทึก"
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BRAND_DEFAULT, BRAND_H_MAX, BRAND_H_MIN, BRAND_MARKS, BRAND_NAME_MAX, BRAND_SUB_MAX, brandHtml, brandUrls, parseBrand, type Brand } from "@/lib/brand";
import { FileDrop } from "@/components/file-drop/FileDrop";
import { notifySave } from "../../../_components/save-notify";
import { saveBrand } from "../actions";

type Slot = "logoKey" | "darkKey";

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
      set(slot === "logoKey" ? { logoKey: j.key, mark: "image" } : { darkKey: j.key });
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
        <FileDrop id={`br-${slot === "logoKey" ? "logo" : "dark"}`} accept="image/png,image/jpeg,image/webp" compact noList disabled={busy !== null}
          label={k ? "เปลี่ยนรูป" : "เลือกรูปโลโก้"} hint="PNG พื้นใส (แนะนำ) · JPG · WEBP · ไม่เกิน 10 MB"
          onChange={(e) => { void upload(slot, e.target.files?.[0]); e.target.value = ""; }} />
        {k && <button type="button" className="btn btn-outline btn-sm br-rm" data-brand-remove={slot} onClick={() => set(slot === "logoKey" ? { logoKey: null, mark: b.mark === "image" ? "dot" : b.mark } : { darkKey: null })}>ลบรูปนี้</button>}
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
              <small>{b.name.trim().length}/{BRAND_NAME_MAX} · ตัวอักษรไล่สี/เคลื่อนไหวตาม “สีไล่ระดับ”</small>
            </div>
            <div className="field">
              <label htmlFor="br-sub">บรรทัดเล็กใต้ชื่อ (ไม่บังคับ)</label>
              <input id="br-sub" value={b.sub} maxLength={BRAND_SUB_MAX} onChange={(e) => set({ sub: e.target.value })} placeholder="เช่น MONGDOWEB LED" data-brand-sub />
              <small>{b.sub.trim().length}/{BRAND_SUB_MAX} · เว้นว่าง = ไม่แสดง · มือถือซ่อนอัตโนมัติ</small>
            </div>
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

        <div className="br-foot">
          <button className="btn btn-primary" type="submit" disabled={pending || busy !== null || !dirty} data-brand-save>{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
          <button className="btn btn-outline" type="button" disabled={!dirty || pending} onClick={() => setB(JSON.parse(saved))}>ยกเลิกการแก้ไข</button>
          <span className="spacer" />
          {custom && <button className="btn btn-outline" type="button" disabled={pending} onClick={() => submit("reset")} data-brand-reset>คืนค่าเดิม</button>}
        </div>
      </div>

      <aside className="br-pv-col" aria-label="ตัวอย่างสด">
        <div className="br-pv-h"><b>ตัวอย่างสด</b>{dirty && <span className="br-unsaved">ยังไม่ได้บันทึก</span>}</div>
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
          <div className="br-bar foot">
            <span className="logo" dangerouslySetInnerHTML={{ __html: brandHtml(view, urls, "footer") }} />
          </div>
        </div>
        <p className="br-pv-note">ชื่อร้านใช้ที่หัวเว็บ เมนูมือถือ ท้ายเว็บ หน้าชำระเงิน แถบเมนูหลังบ้าน และหน้าเข้าสู่ระบบ</p>
      </aside>
    </form>
  );
}
