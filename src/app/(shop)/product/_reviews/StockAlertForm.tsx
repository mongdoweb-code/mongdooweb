"use client";
// "แจ้งเมื่อมีของ" (U9) — การ์ดเด่นในหน้าสินค้าที่หมด
// - ปุ่มใหญ่ (กระดิ่ง + แสงวิ่ง) → เปิดฟอร์มในการ์ด: เลือกช่องทาง LINE / เบอร์โทร / อีเมล (ค่าที่พิมพ์ไว้ทุกแท็บถูกส่งด้วย, อย่างน้อย 1 ช่อง)
// - จำนวนลูกค้าที่รอสินค้านี้ (GET /api/stock-alerts?product=…, ตัวเลขอย่างเดียว ไม่มีข้อมูลส่วนตัว)
// - จำช่องทางล่าสุดไว้ในเครื่อง (localStorage mdw_sa_contact) + สินค้าที่ฝากแล้ว (mdw_sa_done) → กลับมาอีกครั้งเห็นว่า "ฝากไว้แล้ว"
// - ลิงก์ #restock (จากการ์ดสินค้าที่หมด) เปิดฟอร์มให้ทันที
// ส่ง POST /api/stock-alerts เหมือนเดิม (server ตรวจซ้ำทุกช่อง)
import { useEffect, useId, useRef, useState } from "react";

type Channel = "lineId" | "phone" | "email";
const CHANNELS: { k: Channel; label: string; ph: string; type: string; mode?: "tel" | "email"; ac: string; max: number }[] = [
  { k: "lineId", label: "LINE", ph: "LINE ID เช่น @somchai หรือ somchai01", type: "text", ac: "off", max: 40 },
  { k: "phone", label: "เบอร์โทร", ph: "เช่น 081-234-5678", type: "tel", mode: "tel", ac: "tel", max: 20 },
  { k: "email", label: "อีเมล", ph: "เช่น name@example.com", type: "email", mode: "email", ac: "email", max: 120 },
];
const CH_TEXT: Record<Channel, string> = { lineId: "ทาง LINE", phone: "ทางโทรศัพท์", email: "ทางอีเมล" };
const DONE_KEY = "mdw_sa_done";
const CONTACT_KEY = "mdw_sa_contact";

function ls<T>(k: string, fb: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fb;
  } catch {
    return fb;
  }
}
function lsSet(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* โหมดส่วนตัว/ปิดที่เก็บข้อมูล — ไม่เป็นไร */
  }
}

export function StockAlertForm({ slug, line, altHref }: { slug: string; /** ปุ่มถาม LINE (LineAskButton จาก server) */ line?: React.ReactNode; altHref?: string }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ch, setCh] = useState<Channel>("lineId");
  const [vals, setVals] = useState<Record<Channel | "name", string>>({ lineId: "", phone: "", email: "", name: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [already, setAlready] = useState(false);
  const openedAt = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const openForm = () => {
    openedAt.current = Date.now();
    setOpen(true);
    setAlready(false);
  };

  // จำนวนคนที่รอ + ค่าที่เคยกรอก + เคยฝากสินค้านี้แล้ว + ลิงก์ #restock
  useEffect(() => {
    // ค่าในเครื่องอ่านได้หลัง hydrate เท่านั้น (อ่านตอน render แรกจะไม่ตรงกับ HTML จาก server)
    const saved = ls<Partial<Record<Channel | "name", string>>>(CONTACT_KEY, {});
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVals((v) => ({ ...v, ...saved }));
    const first = CHANNELS.find((c) => saved[c.k]);
    if (first) setCh(first.k);
    if (ls<string[]>(DONE_KEY, []).includes(slug)) setAlready(true);
    else if (location.hash === "#restock") {
      openForm();
      requestAnimationFrame(() => cardRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
    let off = false;
    fetch(`/api/stock-alerts?product=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { waiting?: number } | null) => !off && typeof d?.waiting === "number" && setWaiting(d.waiting))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [slug]);

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open, ch]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = (k: Channel | "name") => vals[k].trim();
    if (!v("phone") && !v("lineId") && !v("email")) {
      setBad([ch]);
      setMsg({ ok: false, text: "กรุณากรอกเบอร์โทร, LINE ID หรืออีเมล อย่างน้อย 1 ช่อง" });
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const website = String(new FormData(e.currentTarget).get("website") ?? "");
      const res = await fetch("/api/stock-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: slug, name: v("name"), phone: v("phone"), lineId: v("lineId"), email: v("email"), website, t: openedAt.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: string[]; duplicate?: boolean };
      if (!res.ok) {
        const f = data.fields ?? [];
        setBad(f);
        if (f[0] && f[0] !== ch && CHANNELS.some((c) => c.k === f[0])) setCh(f[0] as Channel);
        setMsg({ ok: false, text: data.error ?? "ส่งไม่สำเร็จ กรุณาลองใหม่" });
      } else {
        lsSet(CONTACT_KEY, { lineId: v("lineId"), phone: v("phone"), email: v("email"), name: v("name") });
        lsSet(DONE_KEY, [slug, ...ls<string[]>(DONE_KEY, []).filter((x) => x !== slug)].slice(0, 50));
        if (!data.duplicate) setWaiting((n) => n + 1);
        const how = CHANNELS.filter((c) => v(c.k)).map((c) => CH_TEXT[c.k]).join(" / ");
        setMsg({
          ok: true,
          text: data.duplicate
            ? `คุณฝากชื่อไว้แล้ว — ร้านจะติดต่อกลับ${how}ทันทีที่สินค้าเข้า`
            : `ร้านจะติดต่อกลับ${how}ทันทีที่สินค้าเข้า (ข้อมูลนี้ใช้แจ้งสินค้าเข้าเท่านั้น)`,
        });
      }
    } catch {
      setMsg({ ok: false, text: "เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่" });
    }
    setBusy(false);
  }

  const crowd = waiting > 0 && (
    <p className="sa-crowd" data-sa-waiting={waiting}>
      <span className="sa-avs" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {waiting > 1 ? <>มีลูกค้า <b>{waiting} คน</b> รอสินค้านี้อยู่</> : <>มีลูกค้า <b>1 คน</b> รอสินค้านี้อยู่</>}
    </p>
  );
  const extra = (line || altHref) && (
    <div className="sa-more">
      {line}
      {altHref && (
        <a className="sa-alt" href={altHref} data-sa-alt>
          ดูรุ่นใกล้เคียงที่พร้อมส่ง <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  );

  // ฝากสำเร็จ
  if (msg?.ok)
    return (
      <div className="sa-card is-done" id="restock" ref={cardRef} data-restock>
        <div className="l2-ok l10-sa-ok sa-ok" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
          <span className="sa-check" aria-hidden="true">
            <svg viewBox="0 0 52 52">
              <circle cx="26" cy="26" r="24" />
              <path d="M15 27l7 7 15-16" />
            </svg>
          </span>
          <div>
            <b>บันทึกแล้ว! เราจะแจ้งคุณเป็นคนแรก</b>
            <p>{msg.text}</p>
          </div>
        </div>
        {extra}
      </div>
    );

  return (
    <div className={`sa-card${open ? " is-open" : ""}`} id="restock" ref={cardRef} data-restock>
      <div className="sa-head">
        <span className="sa-bell" aria-hidden="true">
          <BellIcon />
        </span>
        {/* สถานะ "สินค้าหมดชั่วคราว" แสดงอยู่แล้วที่ป้ายใต้ราคา (.pdp-stock.out) — การ์ดจึงมีแค่หัวข้อ */}
        <h2 className="sa-title">อยากได้ชิ้นนี้? ให้เราแจ้งคุณทันทีที่ของเข้า</h2>
      </div>
      {crowd}

      {already && !open ? (
        <div className="sa-already" role="status">
          <span className="sa-mini-check" aria-hidden="true">✓</span>
          <span>
            คุณฝากแจ้งเตือนสินค้านี้ไว้แล้ว — รอรับข่าวดีได้เลย
            <button type="button" className="sa-link" onClick={openForm}>
              เปลี่ยน/เพิ่มช่องทาง
            </button>
          </span>
        </div>
      ) : !open ? (
        <>
          <ul className="sa-perks">
            <li>ฟรี ไม่มีค่าใช้จ่าย</li>
            <li>แจ้งครั้งเดียว ไม่ส่งโฆษณา</li>
            <li>เลือกรับทาง LINE / โทร / อีเมล</li>
          </ul>
          <button type="button" className="sa-cta l10-sa-btn" onClick={openForm} aria-expanded="false" aria-controls={`${uid}-form`}>
            <BellIcon />
            <span className="sa-cta-txt">แจ้งเมื่อมีของ</span>
            <small>ใช้เวลาไม่ถึง 10 วินาที</small>
          </button>
        </>
      ) : (
        <form id={`${uid}-form`} className="l2-form l10-sa-form sa-form" onSubmit={onSubmit} noValidate aria-label="แจ้งเมื่อสินค้ามีของ">
          <p className="sa-step">รับการแจ้งเตือนทาง</p>
          <div className="sa-tabs" role="group" aria-label="ช่องทางรับการแจ้งเตือน">
            {CHANNELS.map((c) => (
              <button
                key={c.k}
                type="button"
                className={`sa-tab${ch === c.k ? " on" : ""}${vals[c.k].trim() ? " has" : ""}`}
                aria-pressed={ch === c.k}
                data-sa-ch={c.k}
                onClick={() => setCh(c.k)}
              >
                {c.k === "lineId" ? <LineIcon /> : c.k === "phone" ? <PhoneIcon /> : <MailIcon />}
                {c.label}
                {vals[c.k].trim() && ch !== c.k && <span className="sa-dot" aria-label="กรอกแล้ว" />}
              </button>
            ))}
          </div>
          <div aria-live="assertive">{msg && !msg.ok && <p className="l2-err" role="alert">{msg.text}</p>}</div>
          {CHANNELS.map((c) => (
            <div key={c.k} className={`field sa-field${bad.includes(c.k) ? " err" : ""}`} hidden={ch !== c.k}>
              <label htmlFor={`${uid}-${c.k}`} className="sr-only">
                {c.k === "lineId" ? "LINE ID" : c.label}
              </label>
              <input
                ref={ch === c.k ? inputRef : undefined}
                id={`${uid}-${c.k}`}
                name={c.k}
                type={c.type}
                inputMode={c.mode}
                autoComplete={c.ac}
                maxLength={c.max}
                placeholder={c.ph}
                value={vals[c.k]}
                aria-invalid={bad.includes(c.k) || undefined}
                onChange={(e) => {
                  setVals({ ...vals, [c.k]: e.target.value });
                  if (bad.includes(c.k)) setBad(bad.filter((x) => x !== c.k));
                }}
              />
            </div>
          ))}
          <div className="field sa-name">
            <label htmlFor={`${uid}-name`}>ชื่อ (ไม่บังคับ)</label>
            <input id={`${uid}-name`} name="name" autoComplete="name" maxLength={60} value={vals.name} onChange={(e) => setVals({ ...vals, name: e.target.value })} />
          </div>
          <div className="hp-field" aria-hidden="true">
            <label htmlFor={`${uid}-website`}>เว็บไซต์ (เว้นว่าง)</label>
            <input id={`${uid}-website`} name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <button className="sa-cta sa-submit" type="submit" disabled={busy} aria-busy={busy || undefined}>
            <BellIcon />
            <span>{busy ? "กำลังบันทึก…" : "แจ้งฉันเมื่อมีของ"}</span>
          </button>
          <p className="sa-privacy">
            ใช้แจ้งสินค้าเข้าเท่านั้น ไม่ส่งโฆษณา · <a href="/privacy">นโยบายความเป็นส่วนตัว</a>
          </p>
        </form>
      )}
      {extra}
    </div>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sa-ic">
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10.3 20a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
export function LineIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sa-ic">
      <path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s5.9-3.5 8-6c1.4-1.6 2-3.2 2-4.8C22 6.6 17.5 3 12 3z" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sa-ic">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2z" />
    </svg>
  );
}
function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="sa-ic">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M22 7l-10 6L2 7" />
    </svg>
  );
}
