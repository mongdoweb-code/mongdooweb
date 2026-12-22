"use client";
// ตัวแก้ไขไฮไลท์เทศกาล: ปฏิทินทั้งปี (ซ้าย) + ตั้งค่าเทศกาลที่เลือก (ขวา) + ตัวอย่างสดจากหน้าแรกจริง (iframe /?festpv=1)
// ตัวอย่างได้ข้อมูลฉบับร่างผ่าน localStorage mdw_fest_draft + postMessage (public/js/festival.js)
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ART_LABEL, DEFAULT_PARTS, FEST_ART, FEST_FX, FEST_MAX as L, FEST_PRESETS, FX_LABEL, PART_HINT, PART_KEYS, PART_LABEL, STATE_LABEL,
  bkkMs, bkkStr, calendarOrder, festState, fillYear, nextRange, rollYearly, safeFestHref,
  type FestArt, type FestKey, type Festival, type FestivalConfig,
} from "@/lib/festival";
import { notifySave } from "../../../_components/save-notify";
import { FileDrop } from "@/components/file-drop/FileDrop";

export type FestCoupon = { code: string; label: string; off: boolean; endsAt: number | null };
type Res = { ok?: string; error?: string; field?: string; key?: string };

const art = (k: string) => `/img/fest/${k}.svg`;
const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
function thDate(s: string, time = false) {
  if (!s) return "";
  const [d, t] = s.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  return `${dd} ${TH_MONTH[m - 1]} ${y + 543}${time ? ` ${t}` : ""}`;
}
function rangeText(f: Festival, now: number) {
  if (!f.start || !f.end) return "ยังไม่ตั้งวัน";
  const r = rollYearly(f, now);
  return `${thDate(r.start)} – ${thDate(r.end)}`;
}

export function FestivalEditor({ initial, now, coupons, links, imgs, action }: {
  initial: FestivalConfig; now: number; coupons: FestCoupon[]; links: { href: string; label: string }[]; imgs: Record<string, string>; action: (f: FormData) => Promise<Res>;
}) {
  const router = useRouter();
  const [list, setList] = useState(initial.list);
  const order = useMemo(() => calendarOrder(list, now).map((f) => f.key), [list, now]);
  const firstLive = order.find((k) => festState(list.find((f) => f.key === k)!, now) === "live");
  const [sel, setSel] = useState<FestKey>(firstLive ?? order[0]);
  const [dirty, setDirty] = useState(false);
  const [res, setRes] = useState<Res>({});
  const [pending, start] = useTransition();
  const [urls, setUrls] = useState<Record<string, string>>(imgs);
  const [drop, setDrop] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [upErr, setUpErr] = useState("");
  const [view, setView] = useState<"desk" | "phone">("desk");
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  const f = list.find((x) => x.key === sel)!;
  const p = FEST_PRESETS[sel];
  const put = (patch: Partial<Festival>) => { setList((l) => l.map((x) => (x.key === sel ? { ...x, ...patch } : x))); setDirty(true); };
  const putKey = (key: FestKey, patch: Partial<Festival>) => { setList((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x))); setDirty(true); };
  const bad = (k: string) => (res.field === k && res.key === sel ? { "aria-invalid": true as const, className: "bad" } : {});

  // ---------- ตัวอย่างสด ----------
  const draft = useMemo(() => {
    const r = rollYearly(f, now);
    const e = bkkMs(r.end);
    const end = Number.isNaN(e) || e <= now ? now + 7 * 86400_000 + 3 * 3600_000 : e;
    return { ...f, title: fillYear(f.title, end), s: now - 1000, e: end, img: f.img ? urls[f.img] ?? "" : null };
  }, [f, now, urls]);
  useEffect(() => {
    try { localStorage.setItem("mdw_fest_draft", JSON.stringify(draft)); } catch { /* โหมดส่วนตัว */ }
    frame.current?.contentWindow?.postMessage({ type: "mdw-fest", fest: draft }, location.origin);
  }, [draft]);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / (view === "desk" ? 1280 : 390))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const upload = async (file: File) => {
    setUpErr("");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await fetch("/admin/home/festivals/upload", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { key?: string; url?: string; error?: string };
      if (!r.ok || !j.key) throw new Error(j.error || "อัปโหลดไม่สำเร็จ");
      setUrls((u) => ({ ...u, [j.key!]: j.url ? j.url.replace(/-sm\.webp$/, ".webp") : "" }));
      setDrop((d) => [...d, j.key!]);
      put({ img: j.key });
    } catch (e) {
      setUpErr(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const fd = new FormData();
    fd.set("data", JSON.stringify({ list }));
    fd.set("drop", JSON.stringify(drop));
    start(async () => {
      const r = await action(fd);
      setRes(r);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [r.field] : undefined } : { ok: true, message: r.ok });
      if (r.error) {
        if (r.key) setSel(r.key as FestKey);
        setTimeout(() => document.getElementById(r.field ?? "")?.focus(), 50);
        return;
      }
      setDirty(false);
      setDrop([]);
      router.refresh();
    });
  };

  const st = festState(f, now);
  const hrefOk = safeFestHref(f.href) !== null;
  const coupon = coupons.find((c) => c.code === f.code);
  const fEnd = bkkMs(rollYearly(f, now).end);
  const couponWarn = coupon && (coupon.off ? "คูปองนี้ปิดอยู่หรือหมดอายุแล้ว — ลูกค้าจะใช้ไม่ได้" : coupon.endsAt && !Number.isNaN(fEnd) && coupon.endsAt < fEnd ? "คูปองหมดอายุก่อนเทศกาลจบ — ตรวจวันหมดอายุของคูปอง" : "");
  const live = list.filter((x) => festState(x, now) === "live");

  const text = (key: keyof typeof L & keyof Festival, label: string, opts: { hint?: string; area?: boolean; ph?: string } = {}) => {
    const v = String(f[key] ?? "");
    const id = `fe-${key}`;
    return (
      <div className="field">
        <label htmlFor={id}>{label} <small className="fe-n">{v.length}/{L[key]}</small></label>
        {opts.area ? (
          <textarea id={id} rows={2} maxLength={L[key]} value={v} placeholder={opts.ph} onChange={(e) => put({ [key]: e.target.value } as Partial<Festival>)} {...bad(id)} />
        ) : (
          <input id={id} maxLength={L[key]} value={v} placeholder={opts.ph} onChange={(e) => put({ [key]: e.target.value } as Partial<Festival>)} {...bad(id)} />
        )}
        {opts.hint && <small className="hint">{opts.hint}</small>}
      </div>
    );
  };
  const color = (key: "c1" | "c2" | "ac" | "tx", label: string) => (
    <label className="fe-color" htmlFor={`fe-${key}`}>
      <input id={`fe-${key}`} type="color" value={f[key]} onChange={(e) => put({ [key]: e.target.value.toUpperCase() } as Partial<Festival>)} data-native />
      <span>{label}<small>{f[key]}</small></span>
    </label>
  );

  return (
    <div className="fe-ed" data-fest-editor>
      <div className="fe-now" data-fest-now>
        {live.length ? (
          <><span className="fe-dot is-live" aria-hidden="true" /> ตอนนี้กำลังแสดง: <b>{live.map((x) => x.name).join(", ")}</b> บนหน้าร้าน</>
        ) : (
          <><span className="fe-dot" aria-hidden="true" /> ตอนนี้ยังไม่มีเทศกาลแสดงบนหน้าร้าน — เปิดสวิตช์ของเทศกาลแล้วกดบันทึก</>
        )}
      </div>

      <div className="fe-grid">
        {/* ---------- ปฏิทิน ---------- */}
        <aside className="box fe-cal" aria-label="ปฏิทินเทศกาล">
          <h3>ปฏิทินเทศกาลทั้งปี</h3>
          <p className="sub">เปิดสวิตช์ = แสดงเองเมื่อถึงวัน · กดชื่อเพื่อแก้ไข</p>
          <ul role="listbox" aria-label="เลือกเทศกาล">
            {order.map((k) => {
              const x = list.find((y) => y.key === k)!;
              const s = festState(x, now);
              return (
                <li key={k} className={`fe-ev${k === sel ? " is-cur" : ""}`} data-fest-row={k} data-state={s}>
                  <button type="button" role="option" aria-selected={k === sel} className="fe-ev-b" onClick={() => setSel(k)}>
                    <span className="fe-ev-ic" style={{ background: `linear-gradient(135deg,${x.c1},${x.c2})` }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- ภาพ SVG ของการ์ตูน */}
                      <img src={x.img && urls[x.img] ? urls[x.img] : art(x.art[0])} alt="" width={30} height={30} />
                    </span>
                    <span className="fe-ev-t"><b>{x.name}</b><small>{rangeText(x, now)}</small></span>
                    <span className={`fe-tag t-${s}`} data-fest-state>{STATE_LABEL[s]}</span>
                  </button>
                  <label className="fe-sw" title={x.on ? "ปิดเทศกาลนี้" : "เปิดเทศกาลนี้"}>
                    <input type="checkbox" checked={x.on} data-fest-on={k} aria-label={`เปิดใช้ ${x.name}`}
                      onChange={(e) => { putKey(k, { on: e.target.checked }); setSel(k); }} />
                    <span aria-hidden="true" />
                  </label>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* ---------- ตั้งค่าเทศกาลที่เลือก ---------- */}
        <div className="fe-main">
          <section className="box fe-pv-box" aria-labelledby="fePvH">
            <div className="fe-pv-head">
              <h3 id="fePvH">ตัวอย่างบนหน้าแรก <small className="sub">— {f.name} (ยังไม่บันทึกก็ดูได้)</small></h3>
              <div className="fe-seg" role="group" aria-label="ขนาดจอ">
                <button type="button" aria-pressed={view === "desk"} onClick={() => setView("desk")}>คอมพิวเตอร์</button>
                <button type="button" aria-pressed={view === "phone"} onClick={() => setView("phone")}>มือถือ</button>
              </div>
              <button type="button" className="btn btn-outline btn-sm" data-fest-popup-pv onClick={() => frame.current?.contentWindow?.postMessage({ type: "mdw-fest-popup" }, location.origin)}>ดูป๊อปอัป</button>
              <a className="btn btn-outline btn-sm" href="/?festpv=1" target="_blank" rel="noopener">เปิดในแท็บใหม่ ↗</a>
            </div>
            <div className={`fe-pv fe-pv-${view}`} ref={wrap} style={{ height: Math.round((view === "desk" ? 720 : 760) * scale) }}>
              <iframe
                ref={frame}
                title="ตัวอย่างไฮไลท์เทศกาลบนหน้าแรก"
                src="/?festpv=1"
                data-fest-frame
                style={{ width: view === "desk" ? 1280 : 390, height: view === "desk" ? 720 : 760, transform: `scale(${scale})` }}
                onLoad={() => frame.current?.contentWindow?.postMessage({ type: "mdw-fest", fest: draft }, location.origin)}
              />
            </div>
          </section>

          <section className="box" aria-labelledby="feWhenH">
            <h3 id="feWhenH">
              {/* eslint-disable-next-line @next/next/no-img-element -- ภาพ SVG ของการ์ตูน */}
              <img className="fe-h-ic" src={art(f.art[0])} alt="" width={26} height={26} /> {f.name}
              <span className={`fe-tag t-${st}`}>{STATE_LABEL[st]}</span>
            </h3>
            <div className="fe-row">
              <label className="fe-big-sw">
                <input type="checkbox" checked={f.on} onChange={(e) => put({ on: e.target.checked })} data-fest-main-on />
                <span><b>{f.on ? "เปิดใช้เทศกาลนี้" : "ปิดอยู่"}</b><small>{f.on ? "แสดงเองเมื่อถึงวันเริ่ม และซ่อนเองเมื่อหมดเวลา" : "เปิดแล้วกดบันทึก ระบบจะแสดงตามวันที่ตั้งไว้"}</small></span>
              </label>
            </div>
            <div className="two">
              <div className="field">
                <label htmlFor="fe-start">เริ่มแสดง (เวลาไทย)</label>
                <input id="fe-start" type="datetime-local" value={f.start} onChange={(e) => put({ start: e.target.value })} {...bad("fe-start")} />
              </div>
              <div className="field">
                <label htmlFor="fe-end">สิ้นสุด — นับถอยหลังถึงเวลานี้</label>
                <input id="fe-end" type="datetime-local" value={f.end} onChange={(e) => put({ end: e.target.value })} {...bad("fe-end")} />
              </div>
            </div>
            <div className="fe-quick">
              {p.md && <button type="button" className="chip" onClick={() => put(nextRange(p.md!, now))}>ใช้วันมาตรฐาน ({p.md[0].split("-").reverse().join("/")} – {p.md[1].split("-").reverse().join("/")})</button>}
              <button type="button" className="chip" onClick={() => { const s = bkkStr(now).slice(0, 10); put({ start: `${s}T00:00`, end: bkkStr(now + 7 * 86400_000).slice(0, 10) + "T23:59" }); }}>เริ่มวันนี้ 7 วัน</button>
              <label className="chk-row"><input type="checkbox" checked={f.yearly} onChange={(e) => put({ yearly: e.target.checked })} data-fest-yearly /> วนทุกปี (จบแล้วเลื่อนไปวันเดิมปีหน้าเอง)</label>
            </div>
            {p.note && <p className="fe-note">ℹ️ {p.note}</p>}
          </section>

          <section className="box" aria-labelledby="feTxtH">
            <h3 id="feTxtH">ข้อความและโค้ดส่วนลด</h3>
            <div className="two">
              {text("pill", "ข้อความบนป้ายเมนู", { hint: "สั้น ๆ เช่น Xmas Sale ลด 15%" })}
              {text("big", "ตัวเลขเด่น", { hint: "เช่น ลด 15% · ว่าง = ไม่แสดง" })}
              {text("eyebrow", "ข้อความเล็กบนหัวข้อ", { hint: "เช่น MERRY CHRISTMAS" })}
              {text("title", "หัวข้อใหญ่", { hint: "{year} = ปีของวันสิ้นสุด เช่น สวัสดีปีใหม่ {year}" })}
            </div>
            {text("sub", "คำอธิบาย", { area: true })}
            <div className="two">
              <div className="field">
                <label htmlFor="fe-code">โค้ดส่วนลด (จากเมนูคูปอง)</label>
                <select id="fe-code" value={f.code} onChange={(e) => put({ code: e.target.value })} {...bad("fe-code")}>
                  <option value="">ไม่ใช้โค้ด</option>
                  {f.code && !coupon && <option value={f.code}>{f.code} (ไม่พบในระบบ)</option>}
                  {coupons.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.label}{c.off ? " (ปิด/หมดอายุ)" : ""}</option>)}
                </select>
                {couponWarn ? <small className="hint warn" data-fest-coupon-warn>⚠ {couponWarn}</small> : <small className="hint">ลูกค้ากดคัดลอกหรือกดปุ่มโปร → หน้าชำระเงินกรอกโค้ดให้เอง · <a className="link" href="/admin/coupons" target="_blank" rel="noopener">สร้างคูปอง ↗</a></small>}
              </div>
              {text("badge", "ป้ายบนการ์ดสินค้า", { hint: "ว่าง = ใช้ตัวเลขเด่น" })}
              <div className="field">
                <label htmlFor="fe-href">ปุ่มไปที่</label>
                <input id="fe-href" list="feLinks" value={f.href} maxLength={L.href} onChange={(e) => put({ href: e.target.value })} {...bad("fe-href")} />
                <datalist id="feLinks">{links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</datalist>
                <small className={`hint${hrefOk ? "" : " warn"}`}>{hrefOk ? "เลือกจากรายการ หรือพิมพ์ลิงก์ที่ขึ้นต้นด้วย / หรือ https://" : "⚠ ลิงก์ต้องขึ้นต้นด้วย / หรือ https://"}</small>
              </div>
              {text("cta", "ข้อความบนปุ่ม")}
            </div>
          </section>

          <section className="box" aria-labelledby="fePartH">
            <h3 id="fePartH">ชิ้นส่วนที่แสดง</h3>
            <div className="fe-parts">
              {PART_KEYS.map((k) => (
                <label key={k} className={`fe-part${f.parts[k] ? " is-on" : ""}`} data-fest-part={k}>
                  <input type="checkbox" checked={f.parts[k]} onChange={(e) => put({ parts: { ...f.parts, [k]: e.target.checked } })} />
                  <span className="fe-part-t"><b>{PART_LABEL[k]}</b><small>{PART_HINT[k]}</small></span>
                  <span className="fe-sw-ui" aria-hidden="true" />
                </label>
              ))}
            </div>
            <div className="fe-opts">
              <div className="fe-opt"><span>ป้ายบนการ์ดสินค้า</span>
                <div className="fe-seg" role="group" aria-label="ป้ายบนการ์ดสินค้า">
                  <button type="button" aria-pressed={f.badgeOn === "sale"} onClick={() => put({ badgeOn: "sale" })}>เฉพาะสินค้าลดราคา</button>
                  <button type="button" aria-pressed={f.badgeOn === "all"} onClick={() => put({ badgeOn: "all" })}>ทุกสินค้า</button>
                </div>
              </div>
              <div className="fe-opt"><span>ป้ายเมนู / แถบ / ปุ่มลอย / ป๊อปอัป</span>
                <div className="fe-seg" role="group" aria-label="หน้าที่แสดง">
                  <button type="button" aria-pressed={f.scope === "all"} onClick={() => put({ scope: "all" })}>ทุกหน้า</button>
                  <button type="button" aria-pressed={f.scope === "home"} onClick={() => put({ scope: "home" })}>หน้าแรกเท่านั้น</button>
                </div>
              </div>
            </div>
            <button type="button" className="link fe-reset-parts" onClick={() => put({ parts: { ...DEFAULT_PARTS } })}>คืนค่าชิ้นส่วนเริ่มต้น</button>
          </section>

          <section className="box" aria-labelledby="feLookH">
            <h3 id="feLookH">สี การ์ตูน และเอฟเฟกต์</h3>
            <div className="fe-colors">
              {color("c1", "สีหลัก")}
              {color("c2", "สีไล่เฉด")}
              {color("ac", "สีเน้น/ปุ่ม")}
              {color("tx", "สีตัวอักษร")}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => put({ c1: p.c1, c2: p.c2, ac: p.ac, tx: p.tx })}>คืนสีของเทศกาล</button>
            </div>
            <div className="fe-swatch" style={{ background: `linear-gradient(135deg,${f.c1},${f.c2})`, color: f.tx }}>
              ตัวอย่างสี <b style={{ color: f.ac }}>{f.big || "ลด 15%"}</b> <span style={{ background: f.ac, color: f.c1 }}>{f.cta}</span>
            </div>

            {[0, 1].map((slot) => (
              <div key={slot} className="fe-art-row">
                <p className="fe-art-h">{slot === 0 ? "การ์ตูนตัวหลัก (ซ้าย · บนป้ายเมนู · ป๊อปอัป · ปุ่มลอย)" : "การ์ตูนตัวที่ 2 (ขวาของแบนเนอร์)"}</p>
                <div className="fe-arts" style={{ "--fe-bg": `linear-gradient(135deg,${f.c1},${f.c2})` } as React.CSSProperties} role="radiogroup" aria-label={slot === 0 ? "การ์ตูนตัวหลัก" : "การ์ตูนตัวที่ 2"}>
                  {FEST_ART.map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={f.art[slot] === a} title={ART_LABEL[a]} data-fest-art={`${slot}:${a}`}
                      onClick={() => { const n = [...f.art] as [FestArt, FestArt]; n[slot] = a; put({ art: n }); }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- ภาพ SVG ของการ์ตูน */}
                      <img src={art(a)} alt={ART_LABEL[a]} width={44} height={44} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="fe-own">
              <p className="fe-art-h">หรืออัปโหลดรูปของร้านเอง (แทนการ์ตูนตัวหลัก) — PNG พื้นใสสวยที่สุด</p>
              {f.img ? (
                <div className="fe-own-cur">
                  {/* eslint-disable-next-line @next/next/no-img-element -- รูปที่อัปโหลด */}
                  <img src={urls[f.img] || ""} alt="รูปที่อัปโหลด" width={72} height={72} />
                  <button type="button" className="btn btn-outline btn-sm" data-fest-img-clear onClick={() => put({ img: "" })}>เอารูปออก (ใช้การ์ตูน)</button>
                </div>
              ) : (
                <FileDrop id="feImg" accept="image/png,image/jpeg,image/webp,image/gif" compact noList hint="PNG / JPG / WEBP ไม่เกิน 10 MB"
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} />
              )}
              {busy && <p className="hint">กำลังอัปโหลด…</p>}
              {upErr && <p className="login-err" role="alert">{upErr}</p>}
            </div>

            <div className="two fe-fx-row">
              <div className="field">
                <label htmlFor="fe-fx">เอฟเฟกต์</label>
                <select id="fe-fx" value={f.fx} onChange={(e) => put({ fx: e.target.value as Festival["fx"] })}>
                  {FEST_FX.map((x) => <option key={x} value={x}>{FX_LABEL[x]}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="fe-level">ความแรงเอฟเฟกต์</label>
                <select id="fe-level" value={f.fxLevel} onChange={(e) => put({ fxLevel: e.target.value as Festival["fxLevel"] })}>
                  <option value="low">น้อย</option><option value="normal">ปกติ</option><option value="high">มาก</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="fe-hat">หมวกบนโลโก้ร้าน</label>
                <select id="fe-hat" value={f.hat} onChange={(e) => put({ hat: e.target.value as Festival["hat"] })}>
                  <option value="none">ไม่ใส่</option><option value="santa">หมวกซานต้า</option><option value="party">หมวกปาร์ตี้</option>
                </select>
                <small className="hint">ต้องเปิด “ไฟประดับใต้หัวเว็บ + หมวกบนโลโก้”</small>
              </div>
            </div>
            <p className="hint">เครื่องที่ตั้ง “ลดการเคลื่อนไหว” จะไม่เห็นแอนิเมชันและเอฟเฟกต์อัตโนมัติ</p>
          </section>
        </div>
      </div>

      <div className="fe-bar" data-fest-bar>
        <span className="fe-bar-t">{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "บันทึกแล้ว"}</span>
        <button type="button" className="btn btn-primary" onClick={save} disabled={pending || busy} data-fest-save>{pending ? "กำลังบันทึก…" : "บันทึกไฮไลท์เทศกาล"}</button>
      </div>
    </div>
  );
}
