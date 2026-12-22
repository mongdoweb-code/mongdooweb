"use client";
// ตัวแก้ไขกล่องแนะนำในเมนูหมวดสินค้า: ตัวช่วยเลือกไฟ (ข้อความ/ลิงก์/สี/แสดง) · สินค้าแนะนำ (อัตโนมัติ/เลือกเอง, หัวข้อ, ปุ่ม) · ตัวอย่างสด
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  MEGA_DEFAULT, MEGA_GROUP_DEFAULT, MEGA_GROUP_KEYS, MEGA_LIMITS as L, MEGA_STYLES, megaBestFor, megaFootText, safeMegaHref,
  type MegaFinderStyle, type MegaGroupKey, type MegaPromo,
} from "@/lib/mega-promo";
import { notifySave } from "../../../_components/save-notify";

export type MegaProduct = { id: string; name: string; sku: string; price: number; img: string; inStock: boolean; best?: boolean; badge?: string };
type Res = { ok?: string; error?: string; field?: string };

const baht = (n: number) => "฿" + n.toLocaleString("th-TH", { maximumFractionDigits: 2 });
const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();

export function MegaEditor({ initial, custom, products, catCount, groupCounts, action }: { initial: MegaPromo; custom: boolean; products: MegaProduct[]; catCount: number; groupCounts: Record<MegaGroupKey, number>; action: (f: FormData) => Promise<Res> }) {
  const router = useRouter();
  const [m, setM] = useState(initial);
  const [res, setRes] = useState<Res>({});
  const [dirty, setDirty] = useState(false);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const putF = (p: Partial<MegaPromo["finder"]>) => { setM((x) => ({ ...x, finder: { ...x.finder, ...p } })); setDirty(true); };
  const putB = (p: Partial<MegaPromo["best"]>) => { setM((x) => ({ ...x, best: { ...x.best, ...p } })); setDirty(true); };
  const putG = (k: MegaGroupKey, v: string) => { setM((x) => ({ ...x, groups: { ...x.groups, [k]: v } })); setDirty(true); };
  const putFt = (p: Partial<MegaPromo["foot"]>) => { setM((x) => ({ ...x, foot: { ...x.foot, ...p } })); setDirty(true); };
  const bad = (k: string) => (res.field === k ? " bad" : "");

  const picked = products.find((p) => p.id === m.best.pick);
  const shown = megaBestFor(m, products);
  const hits = useMemo(() => {
    const t = norm(q);
    if (!t) return [];
    return products.filter((p) => norm(`${p.name} ${p.sku}`).includes(t)).slice(0, 12);
  }, [q, products]);
  const hrefOk = !!safeMegaHref(m.finder.href);

  const submit = (intent?: "reset") => {
    if (intent === "reset" && !confirm("คืนค่ากล่องแนะนำเป็นแบบเดิม?")) return;
    const fd = new FormData();
    if (intent) fd.set("intent", intent);
    fd.set("data", JSON.stringify(m));
    start(async () => {
      const r = await action(fd);
      setRes(r);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [r.field] : undefined } : { ok: true, message: r.ok });
      if (!r.error) { setDirty(false); if (intent === "reset") setM(MEGA_DEFAULT); router.refresh(); }
    });
  };

  const f = m.finder, b = m.best;
  return (
    <div className="mg-ed" data-mega-editor>
      {res.error && <div className="login-err" role="alert">{res.error}</div>}

      <section className="box" aria-labelledby="mgPvH">
        <h3 id="mgPvH">ตัวอย่าง <small className="sub">(ด้านขวาของเมนูหมวดสินค้า)</small></h3>
        <div className="mg-pv" data-mega-preview>
          {!f.show && !b.show && <p className="mg-pv-empty">ซ่อนทั้ง 2 กล่อง — รายการหมวดจะขยายเต็มความกว้างเมนู</p>}
          {f.show && (
            <div className={`mp-finder mp-f-${f.style}`}>
              {f.eyebrow && <small>{f.eyebrow}</small>}
              <b>{f.title || MEGA_DEFAULT.finder.title}</b>
              {f.text && <p>{f.text}</p>}
              <span className="mp-a">{f.cta || MEGA_DEFAULT.finder.cta} <span aria-hidden="true">→</span></span>
            </div>
          )}
          {b.show && shown.item && (
            <div className="mp-best">
              <div className="thumb">{shown.item.img ? <img src={shown.item.img} alt="" width={64} height={64} /> : <span className="ph" />}</div>
              <div>
                {b.label && <small>{b.label}</small>}
                <b>{shown.item.name}</b>
                <div className="row"><span className="pr">{baht(shown.item.price)}</span><span className="mp-btn">{b.button || MEGA_DEFAULT.best.button}</span></div>
              </div>
            </div>
          )}
          {b.show && !shown.item && <p className="mg-pv-empty">ยังไม่มีสินค้าที่สั่งซื้อได้ — กล่องสินค้าแนะนำจะไม่แสดง</p>}
        </div>
      </section>

      <section className="box" aria-labelledby="mgGH" id="mgGroups">
        <h3 id="mgGH">หัวคอลัมน์และแถบล่างของเมนู</h3>
        <p className="sub">ชื่อกลุ่มใช้ทั้งในเมนูหมวดสินค้า ลิ้นชักเมนูบนมือถือ หน้า “หมวดสินค้าทั้งหมด” และช่อง “กลุ่มในเมนู” ของหน้าหมวดสินค้าหลังบ้าน · ย้ายหมวดไปกลุ่มอื่นได้ที่หน้าหมวดสินค้า</p>
        <div className="mg-cols-pv" aria-hidden="true">
          {MEGA_GROUP_KEYS.map((k) => <span key={k} className="mega-gh">{m.groups[k] || MEGA_GROUP_DEFAULT[k]}</span>)}
        </div>
        <div className="mg-grid">
          {MEGA_GROUP_KEYS.map((k, i) => (
            <div className="field" key={k}>
              <label htmlFor={`mgGroup-${k}`}>คอลัมน์ {i + 1} <small className="sub">({groupCounts[k]} หมวด · เดิม “{MEGA_GROUP_DEFAULT[k]}”)</small></label>
              <input id={`mgGroup-${k}`} className={bad(`group-${k}`)} value={m.groups[k]} maxLength={L.group} placeholder={MEGA_GROUP_DEFAULT[k]} onChange={(e) => putG(k, e.target.value)} data-mg-group={k} />
            </div>
          ))}
          <div className="field">
            <label htmlFor="mgFootText">ข้อความแถบล่างซ้าย <small className="sub">({"{n}"} = จำนวนหมวด · เว้นว่าง = ไม่แสดง)</small></label>
            <input id="mgFootText" value={m.foot.text} maxLength={L.footText} onChange={(e) => putFt({ text: e.target.value })} data-mg-foot-text />
            <div className="mg-quick">
              {["{n} หมวดสินค้า · ส่งไว 2–3 วัน", "{n} หมวดสินค้า · ส่งฟรีเมื่อซื้อครบ ฿5,000", "{n} หมวดสินค้า"].map((t) => <button key={t} type="button" className={m.foot.text === t ? "on" : ""} onClick={() => putFt({ text: t })}>{megaFootText(t, catCount)}</button>)}
            </div>
          </div>
          <div className="field"><label htmlFor="mgFootLink">ข้อความลิงก์แถบล่างขวา (ไปหน้าหมวดสินค้าทั้งหมด)</label><input id="mgFootLink" className={bad("foot-link")} value={m.foot.link} maxLength={L.footLink} onChange={(e) => putFt({ link: e.target.value })} data-mg-foot-link /></div>
        </div>
        <div className="mg-foot-pv" aria-hidden="true"><span>{megaFootText(m.foot.text, catCount)}</span><b>{m.foot.link || MEGA_DEFAULT.foot.link} →</b></div>
      </section>

      <section className={`box${f.show ? "" : " mg-off"}`} aria-labelledby="mgFH">
        <div className="mg-head">
          <h3 id="mgFH">1 · กล่องตัวช่วยเลือกไฟ</h3>
          <label className="chk-row"><input type="checkbox" checked={f.show} onChange={(e) => putF({ show: e.target.checked })} data-mg-finder-show /> แสดงกล่องนี้</label>
        </div>
        {f.show && (
          <div className="mg-grid">
            <div className="field"><label htmlFor="mgEyebrow">หัวข้อเล็ก (เว้นว่าง = ไม่แสดง)</label><input id="mgEyebrow" value={f.eyebrow} maxLength={L.eyebrow} onChange={(e) => putF({ eyebrow: e.target.value })} /></div>
            <div className="field"><label htmlFor="mgTitle">หัวข้อหลัก</label><input id="mgTitle" className={bad("finder-title")} value={f.title} maxLength={L.title} onChange={(e) => putF({ title: e.target.value })} /></div>
            <div className="field mg-wide"><label htmlFor="mgText">ข้อความอธิบาย (เว้นว่าง = ไม่แสดง)</label><textarea id="mgText" rows={2} value={f.text} maxLength={L.text} onChange={(e) => putF({ text: e.target.value })} /></div>
            <div className="field"><label htmlFor="mgCta">ข้อความปุ่ม</label><input id="mgCta" className={bad("finder-cta")} value={f.cta} maxLength={L.cta} onChange={(e) => putF({ cta: e.target.value })} /></div>
            <div className="field">
              <label htmlFor="mgHref">ลิงก์ปุ่ม</label>
              <input id="mgHref" className={bad("finder-href") || (hrefOk ? "" : " bad")} value={f.href} maxLength={L.href} placeholder="/#finder" onChange={(e) => putF({ href: e.target.value })} />
              <div className="mg-quick">
                {[["/#finder", "ตัวช่วยเลือกไฟ (หน้าแรก)"], ["/tools/psu-calculator", "คำนวณหม้อแปลง"], ["/quote", "ขอใบเสนอราคา"], ["/contact", "ติดต่อเรา"]].map(([h, t]) => (
                  <button key={h} type="button" className={f.href === h ? "on" : ""} onClick={() => putF({ href: h })}>{t}</button>
                ))}
              </div>
              {!hrefOk && <small className="mg-err">ใช้ /หน้าในเว็บ, #ส่วนในหน้า, https://, tel: หรือ mailto:</small>}
            </div>
            <fieldset className="mg-wide mg-styles">
              <legend>สีกล่อง</legend>
              {(Object.keys(MEGA_STYLES) as MegaFinderStyle[]).map((k) => (
                <label key={k} className={`mg-sw mg-sw-${k}${f.style === k ? " on" : ""}`}>
                  <input type="radio" name="mgStyle" value={k} checked={f.style === k} onChange={() => putF({ style: k })} />
                  <i aria-hidden="true" />{MEGA_STYLES[k]}
                </label>
              ))}
            </fieldset>
          </div>
        )}
      </section>

      <section className={`box${b.show ? "" : " mg-off"}`} aria-labelledby="mgBH">
        <div className="mg-head">
          <h3 id="mgBH">2 · กล่องสินค้าแนะนำ</h3>
          <label className="chk-row"><input type="checkbox" checked={b.show} onChange={(e) => putB({ show: e.target.checked })} data-mg-best-show /> แสดงกล่องนี้</label>
        </div>
        {b.show && (
          <>
            <div className="mg-modes" role="radiogroup" aria-label="วิธีเลือกสินค้า">
              <label className={b.mode === "auto" ? "on" : ""}>
                <input type="radio" name="mgMode" checked={b.mode === "auto"} onChange={() => putB({ mode: "auto" })} data-mg-mode="auto" />
                <span><b>อัตโนมัติ (แบบเดิม)</b><small>สินค้าขายดีที่ติดป้าย “ขายดี” และสั่งซื้อได้ ตัวแรกตามลำดับสินค้า (ปักหมุด/ลากจัดลำดับ)</small></span>
              </label>
              <label className={b.mode === "pick" ? "on" : ""}>
                <input type="radio" name="mgMode" checked={b.mode === "pick"} onChange={() => putB({ mode: "pick" })} data-mg-mode="pick" />
                <span><b>เลือกสินค้าเอง</b><small>ถ้าสินค้าที่เลือกหมด/ปิดขาย/ไม่มีราคา ระบบจะกลับไปใช้แบบอัตโนมัติให้เอง</small></span>
              </label>
            </div>

            {b.mode === "pick" && (
              <div className={`mg-pick${bad("best-pick")}`}>
                {picked ? (
                  <div className="mg-picked" data-mg-picked={picked.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <span className="thumb">{picked.img ? <img src={picked.img} alt="" width={48} height={48} /> : null}</span>
                    <span className="mg-pn"><b>{picked.name}</b><small>{picked.sku} · {picked.price > 0 ? baht(picked.price) : "สอบถามราคา"}{!picked.inStock ? " · สินค้าหมด" : ""}</small></span>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => putB({ pick: "" })}>เปลี่ยน</button>
                  </div>
                ) : (
                  <>
                    <input type="search" className="mg-search" placeholder="ค้นหาชื่อสินค้าหรือ SKU…" aria-label="ค้นหาสินค้าที่จะแนะนำ" value={q} onChange={(e) => setQ(e.target.value)} data-mg-search />
                    {q && (
                      <ul className="mg-hits" role="listbox" aria-label="ผลการค้นหา">
                        {hits.length ? hits.map((p) => (
                          <li key={p.id}>
                            <button type="button" role="option" aria-selected={false} onClick={() => { putB({ pick: p.id }); setQ(""); }} data-mg-hit={p.id}>
                              <span className="thumb">{p.img ? <img src={p.img} alt="" width={40} height={40} loading="lazy" /> : null}</span>
                              <span className="mg-pn"><b>{p.name}</b><small>{p.sku} · {p.price > 0 ? baht(p.price) : "สอบถามราคา"}{!p.inStock ? " · หมด" : ""}</small></span>
                            </button>
                          </li>
                        )) : <li className="mg-none">ไม่พบสินค้า</li>}
                      </ul>
                    )}
                  </>
                )}
                {picked && shown.fallback && <p className="mg-warn" role="status">สินค้านี้ตอนนี้สั่งซื้อไม่ได้ (หมด/ไม่มีราคา) — หน้าร้านจะแสดงแบบอัตโนมัติแทนจนกว่าจะพร้อมขาย</p>}
              </div>
            )}
            {b.mode === "auto" && <p className="sub">ตอนนี้ระบบเลือก: <b data-mg-auto>{shown.item?.name ?? "— (ยังไม่มีสินค้าขายดีที่สั่งซื้อได้)"}</b></p>}

            <div className="mg-grid">
              <div className="field"><label htmlFor="mgLabel">หัวข้อเล็กเหนือชื่อสินค้า (เว้นว่าง = ไม่แสดง)</label><input id="mgLabel" value={b.label} maxLength={L.label} placeholder="ขายดีอันดับ 1" onChange={(e) => putB({ label: e.target.value })} />
                <div className="mg-quick">
                  {["ขายดีอันดับ 1", "สินค้าแนะนำ", "โปรเดือนนี้", "สินค้าใหม่"].map((t) => <button key={t} type="button" className={b.label === t ? "on" : ""} onClick={() => putB({ label: t })}>{t}</button>)}
                </div>
              </div>
              <div className="field"><label htmlFor="mgBtn">ข้อความปุ่ม</label><input id="mgBtn" className={bad("best-button")} value={b.button} maxLength={L.button} onChange={(e) => putB({ button: e.target.value })} /></div>
            </div>
          </>
        )}
      </section>

      <div className="mg-foot">
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => submit()} data-mg-save>{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
        {dirty && <span className="mg-unsaved">ยังไม่ได้บันทึก</span>}
        <span className="spacer" />
        {custom && <button type="button" className="btn btn-outline" disabled={pending} onClick={() => submit("reset")}>คืนค่าเดิม</button>}
      </div>
    </div>
  );
}
