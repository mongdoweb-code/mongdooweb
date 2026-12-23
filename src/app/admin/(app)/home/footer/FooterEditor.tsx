"use client";
// ตัวแก้ไขท้ายเว็บ: แบรนด์ (ข้อความแนะนำ/QR LINE/โซเชียล) · หมวดยอดนิยม (อัตโนมัติ n หมวด หรือเลือกเอง+เรียง) · ช่องทางชำระเงิน ·
// ลิงก์ช่วยเหลือ (เปิด/ปิด/ชื่อ/เรียง/เพิ่มเอง) · ติดต่อเรา (เลือกแถว) + กล่อง LINE · นโยบายฉบับย่อ ([ข้อความ](ลิงก์)) · แถบล่าง · ตัวอย่างสด
import Link from "@/app/admin/_components/AdminLink";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  FOOTER_CONTACT, FOOTER_HELP, FOOTER_ICONS, FOOTER_LIMITS as L, FOOTER_PRIVACY_TEXT, copyrightText, linkText,
  type ContactKey, type Footer, type FooterLink,
} from "@/lib/footer";
import { notifySave } from "../../../_components/save-notify";

type Res = { ok?: string; error?: string; field?: string };
type Cat = { slug: string; name: string; home: boolean };
type Contact = Partial<Record<ContactKey, string>> & { hasQr: boolean; site: string };

function move<T>(xs: T[], i: number, d: number) {
  const j = i + d;
  if (j < 0 || j >= xs.length) return xs;
  const n = [...xs];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}
const Sw = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-checked={on} className={`sw${on ? " on" : ""}`} aria-label={label} onClick={() => set(!on)}><span className="sw-knob" aria-hidden="true" /></button>
);
const Field = ({ id, label, value, set, max, ph, area }: { id: string; label: string; value: string; set: (v: string) => void; max: number; ph?: string; area?: boolean }) => (
  <div className="field">
    <label htmlFor={id}>{label} <small className="ft-n">{value.length}/{max}</small></label>
    {area ? <textarea id={id} rows={3} value={value} maxLength={max} placeholder={ph} onChange={(e) => set(e.target.value)} />
      : <input id={id} value={value} maxLength={max} placeholder={ph} onChange={(e) => set(e.target.value)} />}
  </div>
);

export function FooterEditor({ initial, custom, cats, contact, year, action }: { initial: Footer; custom: boolean; cats: Cat[]; contact: Contact; year: number; action: (f: FormData) => Promise<Res> }) {
  const router = useRouter();
  const [f, setF] = useState<Footer>(initial);
  const [res, setRes] = useState<Res>({});
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);
  const put = <K extends keyof Footer>(k: K, v: Partial<Footer[K]> | Footer[K]) => {
    setF((x) => ({ ...x, [k]: typeof v === "object" && v !== null && !Array.isArray(v) ? { ...(x[k] as object), ...v } : v }));
    setDirty(true);
  };
  const setHelp = (items: FooterLink[]) => put("help", { items });
  const updHelp = (k: string, p: Partial<FooterLink>) => setHelp(f.help.items.map((h) => (h.key === k ? { ...h, ...p } : h)));
  const customs = f.help.items.filter((h) => h.custom).length;
  const addHelp = () => {
    const used = new Set(f.help.items.map((h) => h.key));
    let n = 1;
    while (used.has(`c${n}`)) n++;
    setHelp([...f.help.items, { key: `c${n}`, label: "", href: "", icon: "link", show: true, custom: true, newTab: false }]);
  };
  const bad = (k: string) => (res.field === k ? " bad" : "");

  const submit = (intent?: "reset") => {
    if (intent === "reset" && !confirm("คืนค่าท้ายเว็บทั้งหมดเป็นแบบเดิม?")) return;
    const fd = new FormData();
    if (intent) fd.set("intent", intent);
    fd.set("data", JSON.stringify(f));
    start(async () => {
      const r = await action(fd);
      setRes(r);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [r.field] : undefined } : { ok: true, message: r.ok });
      if (!r.error) { setDirty(false); router.refresh(); }
      if (r.field) document.querySelector(`[data-ft-field="${r.field}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  const pickList = f.cats.pick.map((s) => cats.find((c) => c.slug === s)).filter((c): c is Cat => !!c);
  const shownCats = f.cats.mode === "pick" ? pickList : cats.filter((c) => c.home).slice(0, f.cats.count);
  const row = (k: ContactKey, v?: string) => (f.contact.rows[k] && v ? <li key={k}><small>{FOOTER_CONTACT.find((c) => c.key === k)!.label}</small>{v}</li> : null);

  return (
    <div className="ft-ed" data-footer-editor>
      {res.error && <div className="login-err" role="alert">{res.error}</div>}
      <div className="ft-cols">
        <div className="ft-form">
          <section className="box">
            <h3>1 · แบรนด์ (คอลัมน์ซ้าย)</h3>
            <Field id="ftAbout" label="ข้อความแนะนำร้าน (ใต้โลโก้)" value={f.about} max={L.about} area set={(v) => put("about", v)} ph="ว่าง = ไม่แสดง" />
            <div className="ft-row">
              <Sw on={f.qr.show} set={(v) => put("qr", { show: v })} label="แสดงกล่อง QR เพิ่มเพื่อน LINE" />
              <b>กล่อง QR เพิ่มเพื่อน LINE</b>{!contact.hasQr && <small className="sub">(ต้องตั้ง LINE ID ในตั้งค่าร้านก่อน)</small>}
            </div>
            {f.qr.show && (
              <div className="ft-two">
                <Field id="ftQrTitle" label="หัวข้อ" value={f.qr.title} max={L.title} set={(v) => put("qr", { title: v })} />
                <Field id="ftQrSub" label="ข้อความรอง" value={f.qr.sub} max={L.sub} set={(v) => put("qr", { sub: v })} />
              </div>
            )}
            <div className="ft-row"><Sw on={f.social} set={(v) => put("social", v)} label="แสดงไอคอนโซเชียล" /><b>ไอคอนโซเชียล</b><small className="sub">Facebook / YouTube / TikTok — ใส่ลิงก์ที่ตั้งค่าร้าน</small></div>
          </section>

          <section className="box" data-ft-field="cats">
            <h3>2 · หมวดสินค้า</h3>
            <div className="ft-two">
              <Field id="ftCatsTitle" label="หัวข้อคอลัมน์" value={f.cats.title} max={L.title} set={(v) => put("cats", { title: v })} />
              <div className="field">
                <label>แสดงหมวด</label>
                <div className="seg" role="group" aria-label="วิธีเลือกหมวด">
                  <button type="button" className={f.cats.mode === "auto" ? "on" : ""} aria-pressed={f.cats.mode === "auto"} onClick={() => put("cats", { mode: "auto" })} data-ft-cats="auto">อัตโนมัติ</button>
                  <button type="button" className={f.cats.mode === "pick" ? "on" : ""} aria-pressed={f.cats.mode === "pick"} onClick={() => put("cats", { mode: "pick", pick: f.cats.pick.length ? f.cats.pick : shownCats.map((c) => c.slug) })} data-ft-cats="pick">เลือกเอง</button>
                </div>
              </div>
            </div>
            {f.cats.mode === "auto" ? (
              <div className="ft-row">
                <label htmlFor="ftCatsN">จำนวน</label>
                <input id="ftCatsN" type="range" min={L.cats[0]} max={L.cats[1]} value={f.cats.count} onChange={(e) => put("cats", { count: Number(e.target.value) })} />
                <output className="num">{f.cats.count} หมวด</output>
                <small className="sub">หมวดแรกตามลำดับในเมนู “หมวดหมู่สินค้า”</small>
              </div>
            ) : (
              <div className="ft-pick">
                <ol className="ft-list">
                  {pickList.map((c, i) => (
                    <li key={c.slug}>
                      <span>{c.name}{!c.home && <small className="sub"> (ไม่แสดงหน้าแรก)</small>}</span>
                      <button type="button" className="ft-ic" aria-label={`เลื่อน ${c.name} ขึ้น`} disabled={i === 0} onClick={() => put("cats", { pick: move(f.cats.pick, i, -1) })}>↑</button>
                      <button type="button" className="ft-ic" aria-label={`เลื่อน ${c.name} ลง`} disabled={i === pickList.length - 1} onClick={() => put("cats", { pick: move(f.cats.pick, i, 1) })}>↓</button>
                      <button type="button" className="ft-ic ft-x" aria-label={`เอา ${c.name} ออก`} onClick={() => put("cats", { pick: f.cats.pick.filter((s) => s !== c.slug) })}>×</button>
                    </li>
                  ))}
                </ol>
                {f.cats.pick.length < L.pick && (
                  <select aria-label="เพิ่มหมวด" value="" onChange={(e) => e.target.value && put("cats", { pick: [...f.cats.pick, e.target.value] })} data-ft-addcat>
                    <option value="">+ เพิ่มหมวด…</option>
                    {cats.filter((c) => !f.cats.pick.includes(c.slug)).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                )}
              </div>
            )}
            <div className="ft-row">
              <Sw on={f.cats.more} set={(v) => put("cats", { more: v })} label="แสดงลิงก์ดูสินค้าทั้งหมด" />
              <input aria-label="ข้อความลิงก์ดูสินค้าทั้งหมด" value={f.cats.moreLabel} maxLength={L.title} disabled={!f.cats.more} onChange={(e) => put("cats", { moreLabel: e.target.value })} />
            </div>
          </section>

          <section className="box">
            <h3>3 · ช่องทางชำระเงิน</h3>
            <div className="ft-row"><Sw on={f.pay.show} set={(v) => put("pay", { show: v })} label="แสดงช่องทางชำระเงิน" /><input aria-label="หัวข้อช่องทางชำระเงิน" value={f.pay.title} maxLength={L.title} disabled={!f.pay.show} onChange={(e) => put("pay", { title: e.target.value })} /></div>
            {f.pay.show && (
              <ul className="ft-list">
                {f.pay.items.map((p, i) => (
                  <li key={p.key} className={p.show ? "" : "off"}>
                    <Sw on={p.show} set={(v) => put("pay", { items: f.pay.items.map((x) => (x.key === p.key ? { ...x, show: v } : x)) })} label={`แสดง ${p.label}`} />
                    <input aria-label={`ชื่อช่องทาง ${p.label}`} value={p.label} maxLength={L.label} onChange={(e) => put("pay", { items: f.pay.items.map((x) => (x.key === p.key ? { ...x, label: e.target.value } : x)) })} />
                    <button type="button" className="ft-ic" aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => put("pay", { items: move(f.pay.items, i, -1) })}>↑</button>
                    <button type="button" className="ft-ic" aria-label="เลื่อนลง" disabled={i === f.pay.items.length - 1} onClick={() => put("pay", { items: move(f.pay.items, i, 1) })}>↓</button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="box" data-ft-field="help">
            <h3>4 · ลิงก์ช่วยเหลือ</h3>
            <Field id="ftHelpTitle" label="หัวข้อคอลัมน์" value={f.help.title} max={L.title} set={(v) => put("help", { title: v })} />
            <p className="sub">สวิตช์ = แสดง/ซ่อน · ↑ ↓ เรียง · พิมพ์ชื่อใหม่ได้ · “คำถามที่พบบ่อย” แสดงเมื่อมีคำถามแล้วเท่านั้น</p>
            <ol className="ft-list" id="ftHelp">
              {f.help.items.map((h, i) => {
                const b = FOOTER_HELP.find((x) => x.key === h.key);
                return (
                  <li key={h.key} className={h.show ? "" : "off"} data-help={h.key}>
                    <Sw on={h.show} set={(v) => updHelp(h.key, { show: v })} label={`แสดง ${h.label || "ลิงก์"}`} />
                    <div className="ft-hf">
                      <input aria-label={`ชื่อลิงก์ ${b?.label ?? ""}`} className={bad(`help-label-${h.key}`)} data-ft-field={`help-label-${h.key}`} value={h.label} maxLength={L.label} placeholder={b?.label ?? "ชื่อลิงก์"} onChange={(e) => updHelp(h.key, { label: e.target.value })} />
                      {h.custom ? (
                        <>
                          <input aria-label="ลิงก์" className={`ft-href${bad(`help-href-${h.key}`)}`} data-ft-field={`help-href-${h.key}`} value={h.href} maxLength={300} placeholder="/หน้าในเว็บ หรือ https://…" onChange={(e) => { const v = e.target.value; const ext = /^https:\/\//i.test(v); updHelp(h.key, ext !== /^https:\/\//i.test(h.href) ? { href: v, newTab: ext } : { href: v }); }} />
                          <select aria-label="ไอคอน" value={h.icon} onChange={(e) => updHelp(h.key, { icon: e.target.value })}>{FOOTER_ICONS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
                          <label className="chk-row"><input type="checkbox" checked={h.newTab} onChange={(e) => updHelp(h.key, { newTab: e.target.checked })} /> แท็บใหม่</label>
                        </>
                      ) : <small className="sub ft-path">{b?.href}</small>}
                    </div>
                    <button type="button" className="ft-ic" aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => setHelp(move(f.help.items, i, -1))}>↑</button>
                    <button type="button" className="ft-ic" aria-label="เลื่อนลง" disabled={i === f.help.items.length - 1} onClick={() => setHelp(move(f.help.items, i, 1))}>↓</button>
                    {h.custom && <button type="button" className="ft-ic ft-x" aria-label="ลบลิงก์นี้" onClick={() => setHelp(f.help.items.filter((x) => x.key !== h.key))}>×</button>}
                  </li>
                );
              })}
            </ol>
            <button type="button" className="btn btn-outline btn-sm" onClick={addHelp} disabled={customs >= L.custom} data-ft-addlink>+ เพิ่มลิงก์เอง ({customs}/{L.custom})</button>
          </section>

          <section className="box">
            <h3>5 · ติดต่อเรา</h3>
            <Field id="ftContactTitle" label="หัวข้อคอลัมน์" value={f.contact.title} max={L.title} set={(v) => put("contact", { title: v })} />
            <div className="ft-checks">
              {FOOTER_CONTACT.map((c) => (
                <label key={c.key} className="chk-row"><input type="checkbox" checked={f.contact.rows[c.key]} onChange={(e) => put("contact", { rows: { ...f.contact.rows, [c.key]: e.target.checked } })} /> {c.label}{!contact[c.key] && <small className="sub"> (ยังไม่ได้ตั้ง)</small>}</label>
              ))}
            </div>
            <p className="sub">ข้อมูลติดต่อแก้ที่ <Link className="link" href="/admin/settings">ตั้งค่าร้าน</Link></p>
            <div className="ft-row"><Sw on={f.lineBox.show} set={(v) => put("lineBox", { show: v })} label="แสดงกล่องเพิ่มเพื่อน LINE" /><b>กล่องเพิ่มเพื่อน LINE</b></div>
            {f.lineBox.show && (
              <div className="ft-three">
                <Field id="ftLbTitle" label="หัวข้อ" value={f.lineBox.title} max={L.title} set={(v) => put("lineBox", { title: v })} />
                <Field id="ftLbSub" label="ข้อความรอง" value={f.lineBox.sub} max={L.sub} set={(v) => put("lineBox", { sub: v })} />
                <Field id="ftLbBtn" label="ปุ่ม" value={f.lineBox.button} max={24} set={(v) => put("lineBox", { button: v })} />
              </div>
            )}
          </section>

          <section className="box">
            <h3>6 · นโยบายความเป็นส่วนตัว (ฉบับย่อ)</h3>
            <div className="ft-row"><Sw on={f.privacy.show} set={(v) => put("privacy", { show: v })} label="แสดงนโยบายฉบับย่อ" /><b>แสดงกล่องนโยบาย</b></div>
            {f.privacy.show && (
              <>
                <Field id="ftPvTitle" label="หัวข้อ" value={f.privacy.title} max={L.label} set={(v) => put("privacy", { title: v })} />
                <Field id="ftPvText" label="ข้อความ — ใส่ลิงก์แบบ [ข้อความ](/ลิงก์)" value={f.privacy.text} max={L.text} area set={(v) => put("privacy", { text: v })} />
                <button type="button" className="link" onClick={() => put("privacy", { text: FOOTER_PRIVACY_TEXT })}>ใช้ข้อความเดิม</button>
              </>
            )}
            <label className="chk-row"><input type="checkbox" checked={f.privacy.cookieButton} onChange={(e) => put("privacy", { cookieButton: e.target.checked })} /> ปุ่ม “ตั้งค่าคุกกี้” (แนะนำให้เปิดตาม PDPA)</label>
          </section>

          <section className="box">
            <h3>7 · แถบล่างสุด</h3>
            <Field id="ftCopy" label="ข้อความลิขสิทธิ์ — {year} = ปีปัจจุบัน" value={f.bottom.copyright} max={L.copyright} set={(v) => put("bottom", { copyright: v })} />
            <ol className="ft-list">
              {f.bottom.links.map((l, i) => (
                <li key={i}>
                  <input aria-label="ชื่อลิงก์แถบล่าง" className={bad(`bottom-label-${i}`)} data-ft-field={`bottom-label-${i}`} value={l.label} maxLength={L.label} onChange={(e) => put("bottom", { links: f.bottom.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                  <input aria-label="ลิงก์แถบล่าง" className={`ft-href${bad(`bottom-href-${i}`)}`} data-ft-field={`bottom-href-${i}`} value={l.href} maxLength={300} placeholder="/privacy" onChange={(e) => put("bottom", { links: f.bottom.links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)) })} />
                  <button type="button" className="ft-ic" aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => put("bottom", { links: move(f.bottom.links, i, -1) })}>↑</button>
                  <button type="button" className="ft-ic" aria-label="เลื่อนลง" disabled={i === f.bottom.links.length - 1} onClick={() => put("bottom", { links: move(f.bottom.links, i, 1) })}>↓</button>
                  <button type="button" className="ft-ic ft-x" aria-label="ลบลิงก์นี้" onClick={() => put("bottom", { links: f.bottom.links.filter((_, j) => j !== i) })}>×</button>
                </li>
              ))}
            </ol>
            <div className="ft-row">
              <button type="button" className="btn btn-outline btn-sm" disabled={f.bottom.links.length >= L.bottomLinks} onClick={() => put("bottom", { links: [...f.bottom.links, { label: "", href: "" }] })}>+ เพิ่มลิงก์</button>
              <label className="chk-row"><input type="checkbox" checked={f.bottom.showSite} onChange={(e) => put("bottom", { showSite: e.target.checked })} /> แสดงชื่อเว็บไซต์ ({contact.site})</label>
            </div>
          </section>

          <div className="ft-foot">
            <button type="button" className="btn btn-primary" onClick={() => submit()} disabled={pending} data-ft-save>{pending ? "กำลังบันทึก…" : "บันทึกท้ายเว็บ"}</button>
            {dirty && <span className="ft-unsaved">ยังไม่ได้บันทึก</span>}
            <span className="spacer" />
            {custom && <button type="button" className="btn btn-outline" onClick={() => submit("reset")} disabled={pending}>คืนค่าเดิมทั้งหมด</button>}
          </div>
        </div>

        <aside className="ft-pv-col" aria-label="ตัวอย่างท้ายเว็บ">
          <div className="ft-pv-h"><b>ตัวอย่างสด</b><a className="link" href="/#contact" target="_blank" rel="noopener">ดูหน้าร้านจริง ↗</a></div>
          <div className="ft-pv" data-ft-preview>
            <div className="ft-pv-grid">
              <div>
                <div className="ft-pv-logo">มองดูเว็บ</div>
                {f.about && <p>{f.about}</p>}
                {f.qr.show && contact.hasQr && <div className="ft-pv-qr"><span aria-hidden="true">▦</span><div><b>{f.qr.title}</b><small>{f.qr.sub}</small></div></div>}
                {f.social && <div className="ft-pv-soc" aria-hidden="true">f ▶ ♪</div>}
              </div>
              <div>
                <h4>{f.cats.title}</h4>
                <ul>{shownCats.map((c) => <li key={c.slug}>{c.name}</li>)}</ul>
                {f.cats.more && <p className="ft-pv-more">{f.cats.moreLabel} →</p>}
                {f.pay.show && f.pay.items.some((p) => p.show) && (<><h4>{f.pay.title}</h4><div className="ft-pv-chips">{f.pay.items.filter((p) => p.show).map((p) => <span key={p.key}>{p.label}</span>)}</div></>)}
              </div>
              <div>
                <h4>{f.help.title}</h4>
                <ul>{f.help.items.filter((h) => h.show).map((h) => <li key={h.key}>{h.label || <em>ไม่มีชื่อ</em>}</li>)}</ul>
              </div>
              <div>
                <h4>{f.contact.title}</h4>
                <ul className="ft-pv-ct">{FOOTER_CONTACT.map((c) => row(c.key, contact[c.key]))}</ul>
                {f.lineBox.show && <div className="ft-pv-line"><b>{f.lineBox.title}</b><small>{f.lineBox.sub}</small><span>{f.lineBox.button}</span></div>}
              </div>
            </div>
            {(f.privacy.show || f.privacy.cookieButton) && (
              <div className={`ft-pv-privacy${f.privacy.show ? "" : " min"}`}>
                {f.privacy.show && <div><b>{f.privacy.title}</b><p dangerouslySetInnerHTML={{ __html: linkText(f.privacy.text) }} /></div>}
                {f.privacy.cookieButton && <span className="ft-pv-cookie">ตั้งค่าคุกกี้</span>}
              </div>
            )}
            <div className="ft-pv-bottom">
              <span>{copyrightText(f.bottom.copyright, year)}</span>
              <span>{f.bottom.links.map((l, i) => <i key={i}>{l.label}</i>)}{f.bottom.showSite && <i>{contact.site}</i>}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
