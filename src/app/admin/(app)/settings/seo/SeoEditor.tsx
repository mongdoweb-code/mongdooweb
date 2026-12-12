"use client";
// ตัวแก้ไข SEO และการแชร์ลิงก์ · ตัวนับความยาว + ตัวอย่างผลค้นหา Google + ตัวอย่างการ์ดแชร์ (LINE/Facebook)
// รูปแชร์อัปโหลดทันที (POST /admin/settings/seo/upload → ตัดเป็น 1200×630) บันทึกจริงเมื่อกด "บันทึก"
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { FileDrop } from "@/components/file-drop/FileDrop";
import { SEO_DEFAULT, SEO_LIMITS, isSeoDefault, lengthHint, seoOgUrl, verifyCode, type SeoSettings } from "@/lib/seo-settings";
import { notifySave } from "../../../_components/save-notify";
import { saveSeo } from "./actions";

type K = keyof SeoSettings;

function Hint({ text, kind }: { text: string; kind: "title" | "desc" }) {
  const h = lengthHint(text, kind);
  return <small className={`seo-hint t-${h.tone}`} data-seo-hint={h.tone}>{h.msg}</small>;
}

export function SeoEditor({ init, site }: { init: SeoSettings; site: string }) {
  const router = useRouter();
  const [s, setS] = useState<SeoSettings>(init);
  const [saved, setSaved] = useState(() => JSON.stringify(init));
  const [busy, setBusy] = useState(false);
  const [upMsg, setUpMsg] = useState("");
  const [pending, start] = useTransition();
  const uploaded = useRef<Set<string>>(new Set());
  const set = (p: Partial<SeoSettings>) => setS((x) => ({ ...x, ...p }));
  const dirty = JSON.stringify(s) !== saved;
  const host = useMemo(() => site.replace(/^https?:\/\//, ""), [site]);

  const field = (k: K, label: string, opts: { kind?: "title" | "desc"; area?: boolean; ph?: string; help?: string; max?: number } = {}) => {
    const v = (s[k] as string) ?? "";
    const max = opts.max ?? (opts.kind ? SEO_LIMITS[opts.kind].max : 100);
    const common = { id: k, value: v, maxLength: max, placeholder: opts.ph, onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value } as Partial<SeoSettings>), "data-seo-field": k };
    return (
      <div className="field seo-f">
        <label htmlFor={k}>{label}</label>
        {opts.area ? <textarea rows={3} {...common} /> : <input {...common} />}
        <div className="seo-f-foot">{opts.kind ? <Hint text={v} kind={opts.kind} /> : <small />}{opts.help && <small className="seo-help">{opts.help}</small>}</div>
      </div>
    );
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setUpMsg("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await fetch("/admin/settings/seo/upload", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { key?: string; error?: string; small?: boolean };
      if (!r.ok || !j.key) throw new Error(j.error || "อัปโหลดไม่สำเร็จ");
      uploaded.current.add(j.key);
      set({ ogKey: j.key });
      setUpMsg(j.small ? "รูปเล็กกว่า 600×315 — การ์ดแชร์อาจแสดงเป็นรูปเล็ก แนะนำรูปกว้าง 1200 px ขึ้นไป" : "");
    } catch (e) {
      setUpMsg(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const save = (reset = false) => {
    const fd = new FormData();
    const keep = reset ? null : s.ogKey;
    fd.set("data", JSON.stringify({ ...s, reset, drop: [...uploaded.current].filter((k) => k !== keep) }));
    start(async () => {
      const r = await saveSeo(fd);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [r.field] : undefined } : { ok: true, title: "บันทึกสำเร็จ", message: r.ok, viewHref: "/", viewLabel: "ดูหน้าร้าน" });
      if (r.ok) {
        const next = reset ? { ...SEO_DEFAULT } : { ...s, googleVerify: verifyCode(s.googleVerify), bingVerify: verifyCode(s.bingVerify) };
        setS(next);
        setSaved(JSON.stringify(next));
        uploaded.current = new Set();
        router.refresh();
      } else if (r.field) document.getElementById(r.field)?.focus();
    });
  };

  const shareTitle = s.shareTitle || s.homeTitle, shareDesc = s.shareDesc || s.homeDesc;
  const og = seoOgUrl(s);

  return (
    <div className="seo" data-seo-editor>
      <div className="seo-cols">
        <div className="seo-main">
          <section className="box seo-box" aria-labelledby="seoGoogle">
            <h3 id="seoGoogle">หน้าแรกบน Google <small>หัวข้อ = ข้อความสีน้ำเงินในผลค้นหาและชื่อแท็บ · คำอธิบาย = 2 บรรทัดใต้หัวข้อ</small></h3>
            {field("homeTitle", "หัวข้อหน้าแรก", { kind: "title", ph: SEO_DEFAULT.homeTitle, help: "ใส่ชื่อร้าน + สินค้าหลัก เช่น “มองดูเว็บ — ไฟ LED สระว่ายน้ำ”" })}
            {field("homeDesc", "คำอธิบายหน้าแรก", { kind: "desc", area: true, ph: SEO_DEFAULT.homeDesc, help: "บอกว่าขายอะไร จุดเด่น (กันน้ำ รับประกัน ส่งไว)" })}
          </section>

          <section className="box seo-box" aria-labelledby="seoShare">
            <h3 id="seoShare">การ์ดตอนแชร์ลิงก์ร้าน <small>LINE · Facebook · Messenger · X — เว้นว่าง = ใช้หัวข้อ/คำอธิบายของ Google</small></h3>
            {field("siteName", "ชื่อเว็บ (แสดงเหนือการ์ด)", { max: SEO_LIMITS.name.max, ph: SEO_DEFAULT.siteName })}
            {field("shareTitle", "หัวข้อตอนแชร์", { kind: "title", ph: s.homeTitle })}
            {field("shareDesc", "คำอธิบายตอนแชร์", { kind: "desc", area: true, ph: s.homeDesc })}
            <div className="field seo-f" id="ogImg" tabIndex={-1}>
              <span className="seo-lbl">รูปตอนแชร์</span>
              <div className="seo-og">
                {/* eslint-disable-next-line @next/next/no-img-element -- ตัวอย่างรูปแชร์ */}
                <img src={og} alt="" data-seo-og />
                <div className="seo-og-side">
                  <FileDrop id="seoOgFile" accept="image/png,image/jpeg,image/webp" compact noList disabled={busy}
                    label={busy ? "กำลังอัปโหลด…" : s.ogKey ? "เปลี่ยนรูป" : "อัปโหลดรูปของร้าน"}
                    hint="ระบบตัดเป็น 1200×630 ให้อัตโนมัติ · JPG / PNG / WEBP ≤ 10 MB"
                    onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
                  {s.ogKey && <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ ogKey: null })} data-seo-og-reset>ใช้รูปเดิม</button>}
                  {upMsg && <p className="seo-up" role="alert">{upMsg}</p>}
                </div>
              </div>
            </div>
            {field("ogAlt", "คำอธิบายรูป (สำหรับผู้พิการทางสายตา)", { max: SEO_LIMITS.alt.max, ph: "เช่น ไฟใต้น้ำสีฟ้าในสระว่ายน้ำตอนกลางคืน" })}
          </section>

          <section className="box seo-box" aria-labelledby="seoFallback">
            <h3 id="seoFallback">ค่าสำรองทุกหน้า <small>ใช้กับหน้าที่ยังไม่มีหัวข้อของตัวเอง (หน้าสินค้า หมวด บทความ ตั้งแยกในแต่ละรายการ)</small></h3>
            {field("siteTitle", "หัวข้อสำรอง", { kind: "title", ph: SEO_DEFAULT.siteTitle })}
            {field("siteDesc", "คำอธิบายสำรอง", { kind: "desc", area: true, ph: SEO_DEFAULT.siteDesc })}
          </section>

          <section className="box seo-box" aria-labelledby="seoVerify">
            <h3 id="seoVerify">ยืนยันเจ้าของเว็บ <small>วางรหัส หรือทั้งแท็ก &lt;meta …&gt; ที่ได้จากเครื่องมือของ Google / Bing — ระบบดึงรหัสให้เอง</small></h3>
            {field("googleVerify", "Google Search Console", { help: "Search Console → เพิ่มพร็อพเพอร์ตี → แท็ก HTML" })}
            {field("bingVerify", "Bing Webmaster Tools", { help: "Bing Webmaster → Add site → HTML Meta Tag" })}
            <p className="seo-note">แผนผังเว็บสำหรับส่งให้ Google: <a className="link" href="/sitemap.xml" target="_blank" rel="noopener">{host}/sitemap.xml</a></p>
          </section>
        </div>

        <aside className="seo-side">
          <section className="box seo-box seo-pvbox" aria-label="ตัวอย่างบน Google">
            <h3>ตัวอย่างบน Google</h3>
            <div className="seo-g" data-seo-google>
              <div className="seo-g-site"><span className="seo-g-ic" aria-hidden="true" /><div><b>{s.siteName}</b><small>{site}</small></div></div>
              <div className="seo-g-t">{s.homeTitle}</div>
              <p className="seo-g-d">{s.homeDesc}</p>
            </div>
          </section>
          <section className="box seo-box seo-pvbox" aria-label="ตัวอย่างการ์ดแชร์">
            <h3>ตัวอย่างการ์ดแชร์</h3>
            <div className="seo-card" data-seo-card>
              {/* eslint-disable-next-line @next/next/no-img-element -- ตัวอย่างรูปแชร์ */}
              <img src={og} alt={s.ogAlt} />
              <div className="seo-card-b">
                <small>{host.toUpperCase()}</small>
                <b>{shareTitle}</b>
                <p>{shareDesc}</p>
              </div>
            </div>
            <p className="seo-note">Facebook / LINE จำการ์ดเดิมไว้สักพัก — หลังบันทึก ใช้ <a className="link" href={`https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(site + "/")}`} target="_blank" rel="noopener">Facebook Sharing Debugger</a> กด “Scrape Again” เพื่อให้เห็นการ์ดใหม่ทันที</p>
          </section>
        </aside>
      </div>

      <div className="seo-bar">
        <span>{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "บันทึกล่าสุดแล้ว"}</span>
        <button type="button" className="btn btn-outline" disabled={pending || (isSeoDefault(s) && !dirty)} onClick={() => save(true)} data-seo-reset>กลับเป็นข้อความเดิม</button>
        <button type="button" className="btn btn-outline" disabled={!dirty || pending} onClick={() => setS(JSON.parse(saved) as SeoSettings)} data-seo-cancel>ยกเลิกการแก้ไข</button>
        <button type="button" className="btn btn-primary" disabled={!dirty || pending || busy} onClick={() => save()} data-seo-save>{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
      </div>
    </div>
  );
}
