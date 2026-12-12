"use client";
// จัดการโลโก้ลูกค้าองค์กร: อัปโหลดหลายไฟล์ · ลากเรียงลำดับ (หรือ ↑↓) · ชื่อ/ลิงก์ · แสดง/ซ่อน · เปลี่ยนรูป · ลบ (กู้คืนได้ก่อนบันทึก)
// + รูปแบบการแสดงผล (เลื่อน 1–2 แถว/ตาราง ความเร็ว ทิศทาง ขนาด กรอบ สี ชื่อ พื้นแถบ จำนวนบนหน้าแรก หน้า "ลูกค้าของเรา")
// ตัวอย่างสดใช้คอมโพเนนต์เดียวกับหน้าร้าน (TrustLogosView) · รูปอัปโหลดทันที (POST /admin/home/clients/upload) บันทึกจริงเมื่อกด "บันทึก"
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { TrustLogosView } from "@/components/trust-logos/TrustLogosView";
import {
  LOGO_FRAMES, LOGO_GAPS, LOGO_MAX, LOGO_SIZES, LOGO_SPEEDS, LOGO_STYLE_DEFAULT, homeLogos, isLogoStyleDefault,
  type LogoFrame, type LogoGap, type LogoSize, type LogoSpeed, type LogoStyle,
} from "@/lib/trust-logos";
import { FileDrop } from "@/components/file-drop/FileDrop";
import { notifySave } from "../../../_components/save-notify";
import { saveTrustLogos } from "../actions";

export type EdLogo = { key: string; url: string; name: string; href: string; show: boolean };
type Row = EdLogo & { id: string; del?: boolean };

const nameFromFile = (n: string) => n.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
let seq = 0;
const rid = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

function Seg<T extends string | number | boolean>({ label, value, opts, onChange, name, disabled, hint }: { label: string; value: T; opts: [T, string][]; onChange: (v: T) => void; name: string; disabled?: boolean; hint?: string }) {
  return (
    <div className={`cle-seg${disabled ? " off" : ""}`} role="radiogroup" aria-label={label} data-cle-set={name} title={disabled ? hint : undefined}>
      <span className="cle-seg-l">{label}{disabled && hint && <small data-cle-hint>{hint}</small>}</span>
      <div className="cle-seg-b">
        {opts.map(([v, l]) => (
          <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? "on" : undefined} disabled={disabled} onClick={() => onChange(v)} data-v={String(v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

export function ClientsEditor({ init, initStyle, title }: { init: EdLogo[]; initStyle: LogoStyle; title: string }) {
  const router = useRouter();
  const toRows = (l: EdLogo[]) => l.map((x) => ({ ...x, id: rid() }));
  const [rows, setRows] = useState<Row[]>(() => toRows(init));
  const [st, setSt] = useState<LogoStyle>(initStyle);
  const [saved, setSaved] = useState(() => JSON.stringify({ l: init.map(({ key, name, href, show }) => ({ key, name, href, show })), s: initStyle }));
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(0);
  const [upErr, setUpErr] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const replaceRef = useRef<{ id: string } | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  // รูปที่อัปโหลดในรอบนี้ — ตอนบันทึก รูปที่อัปโหลดแล้วไม่ได้ใช้ (ลบ/เปลี่ยนรูปก่อนบันทึก) ถูกลบจากที่เก็บไฟล์ด้วย
  const uploaded = useRef<Set<string>>(new Set());

  const live = rows.filter((r) => !r.del);
  const payload = useMemo(() => ({ l: live.map(({ key, name, href, show }) => ({ key, name, href, show })), s: st }), [live, st]);
  const dirty = JSON.stringify(payload) !== saved;
  const shown = live.filter((r) => r.show);
  const onHome = homeLogos(live, st);
  const set = (p: Partial<LogoStyle>) => setSt((x) => ({ ...x, ...p }));
  const patch = (id: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (id: string, d: number) =>
    setRows((rs) => {
      const i = rs.findIndex((r) => r.id === id), j = i + d;
      if (i < 0 || j < 0 || j >= rs.length) return rs;
      const n = [...rs];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const dropOn = (target: string) =>
    setRows((rs) => {
      if (!drag || drag === target) return rs;
      const from = rs.findIndex((r) => r.id === drag), to = rs.findIndex((r) => r.id === target);
      const n = [...rs];
      const [m] = n.splice(from, 1);
      n.splice(to, 0, m);
      return n;
    });

  const uploadOne = async (file: File) => {
    const fd = new FormData();
    fd.set("file", file);
    const r = await fetch("/admin/home/clients/upload", { method: "POST", body: fd });
    const j = (await r.json().catch(() => ({}))) as { key?: string; url?: string; error?: string };
    if (!r.ok || !j.key) throw new Error(`${file.name}: ${j.error || "อัปโหลดไม่สำเร็จ"}`);
    uploaded.current.add(j.key);
    return { key: j.key, url: `/media/${j.key}` };
  };
  const addFiles = async (files: FileList | null) => {
    const list = Array.from(files ?? []).filter((f) => /^image\/(png|jpe?g|webp)$/.test(f.type));
    const room = LOGO_MAX - live.length;
    if (!list.length) return;
    if (room <= 0) return setUpErr(`โลโก้ได้สูงสุด ${LOGO_MAX} รายการ`);
    setUpErr("");
    const take = list.slice(0, room);
    setBusy((b) => b + take.length);
    const errs: string[] = [];
    // อัปโหลดตามลำดับที่เลือก (ลำดับในรายการตรงกับไฟล์)
    for (const f of take) {
      try {
        const u = await uploadOne(f);
        setRows((rs) => [...rs, { id: rid(), key: u.key, url: u.url, name: nameFromFile(f.name), href: "", show: true }]);
      } catch (e) {
        errs.push(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
      } finally {
        setBusy((b) => b - 1);
      }
    }
    if (list.length > take.length) errs.push(`เพิ่มได้อีก ${room} รายการ (สูงสุด ${LOGO_MAX})`);
    setUpErr(errs.join(" · "));
  };
  const replaceFile = async (file: File | undefined) => {
    const t = replaceRef.current;
    if (!file || !t) return;
    setBusy((b) => b + 1);
    try {
      const u = await uploadOne(file);
      patch(t.id, { key: u.key, url: u.url });
    } catch (e) {
      setUpErr(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setBusy((b) => b - 1);
    }
  };

  const save = () => {
    const fd = new FormData();
    const used = new Set(payload.l.map((l) => l.key));
    fd.set("data", JSON.stringify({ logos: payload.l, style: st, drop: [...uploaded.current].filter((k) => !used.has(k)) }));
    start(async () => {
      const r = await saveTrustLogos(fd);
      notifySave(r.error ? { ok: false, message: r.error, fields: r.field ? [`cle-${r.field}`] : undefined } : { ok: true, title: "บันทึกสำเร็จ", message: r.ok, viewHref: "/#l10-trust-h", viewLabel: "ดูบนหน้าแรก" });
      if (r.ok) {
        setRows((rs) => rs.filter((x) => !x.del));
        uploaded.current = new Set();
        setSaved(JSON.stringify(payload));
        router.refresh();
      } else if (r.field) document.getElementById(`cle-${r.field}`)?.focus();
    });
  };

  const ql = q.trim().toLowerCase();
  const visibleRows = ql ? rows.filter((r) => r.name.toLowerCase().includes(ql)) : rows;
  const marquee = st.layout === "marquee";

  return (
    <div className="cle" data-clients-editor>
      <div className="cle-kpis">
        <div><b data-cle-total>{live.length}</b><span>โลโก้ทั้งหมด</span></div>
        <div><b data-cle-shown>{shown.length}</b><span>เปิดแสดง</span></div>
        <div><b>{live.length - shown.length}</b><span>ซ่อนไว้</span></div>
        <div><b data-cle-home>{onHome.length}</b><span>บนหน้าแรก</span></div>
      </div>

      <div className="cle-cols">
        <section className="box cle-box" aria-labelledby="cleList">
          <div className="cle-head">
            <h3 id="cleList">รายการโลโก้ <small>ลากที่ ⠿ หรือกด ↑↓ เพื่อเรียงลำดับ · ลำดับนี้ใช้ทั้งหน้าแรกและหน้าลูกค้าของเรา</small></h3>
            <div className="cle-tools">
              <input type="search" placeholder="ค้นหาชื่อองค์กร" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหาโลโก้" data-cle-search />
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, show: true })))} data-cle-showall>แสดงทั้งหมด</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setRows((rs) => [...rs].sort((a, b) => a.name.localeCompare(b.name, "th")))} data-cle-sort>เรียง ก–ฮ / A–Z</button>
            </div>
          </div>
          <FileDrop id="cleNew" accept="image/png,image/jpeg,image/webp" multiple compact noList disabled={busy > 0}
            label={busy ? `กำลังอัปโหลด ${busy} ไฟล์…` : "เพิ่มโลโก้ (เลือกหรือลากวางได้หลายไฟล์)"}
            hint={`PNG พื้นใส (แนะนำ) · JPG · WEBP · ชื่อไฟล์ = ชื่อองค์กร แก้ได้ · สูงสุด ${LOGO_MAX} รายการ`}
            onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
          {upErr && <p className="cle-err" role="alert">{upErr}</p>}
          <input ref={replaceInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { void replaceFile(e.target.files?.[0]); e.target.value = ""; }} />
          {!rows.length && <p className="cle-empty">ยังไม่มีโลโก้ — อัปโหลดด้านบน (ใช้โลโก้ลูกค้าเมื่อได้รับอนุญาตแล้วเท่านั้น)</p>}
          <ol className="cle-list">
            {visibleRows.map((r) => {
              const i = rows.indexOf(r);
              return (
                <li key={r.id} className={`cle-row${r.del ? " is-del" : ""}${r.show ? "" : " is-off"}${drag === r.id ? " is-drag" : ""}`} data-cle-row={i}
                  onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); dropOn(r.id); setDrag(null); }}>
                  <span className="cle-handle" draggable={!ql && !r.del} onDragStart={(e) => { setDrag(r.id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDrag(null)} title="ลากเพื่อย้าย" aria-hidden="true">⠿</span>
                  <span className="cle-no">{i + 1}</span>
                  <button type="button" className="cle-thumb" title="เปลี่ยนรูป" disabled={r.del || busy > 0} onClick={() => { replaceRef.current = { id: r.id }; replaceInput.current?.click(); }} data-cle-replace>
                    {/* eslint-disable-next-line @next/next/no-img-element -- รูปจาก /media */}
                    <img src={r.url} alt="" />
                    <span>เปลี่ยนรูป</span>
                  </button>
                  <div className="cle-fields">
                    <input id={`cle-name-${i}`} value={r.name} maxLength={80} placeholder="ชื่อองค์กร" disabled={r.del} onChange={(e) => patch(r.id, { name: e.target.value })} aria-label={`ชื่อโลโก้ ${i + 1}`} data-cle-name />
                    <input id={`cle-href-${i}`} value={r.href} maxLength={300} placeholder="ลิงก์ (ไม่บังคับ) เช่น https://…" disabled={r.del} onChange={(e) => patch(r.id, { href: e.target.value })} aria-label={`ลิงก์โลโก้ ${i + 1}`} data-cle-href />
                  </div>
                  <div className="cle-acts">
                    <label className="cle-sw" title={r.show ? "กำลังแสดง — กดเพื่อซ่อน" : "ซ่อนอยู่ — กดเพื่อแสดง"}>
                      <input type="checkbox" checked={r.show} disabled={r.del} onChange={(e) => patch(r.id, { show: e.target.checked })} data-cle-show />
                      <i aria-hidden="true" /><span>{r.show ? "แสดง" : "ซ่อน"}</span>
                    </label>
                    <div className="cle-mv">
                      <button type="button" aria-label="เลื่อนขึ้น" disabled={i === 0 || !!ql} onClick={() => move(r.id, -1)} data-cle-up>↑</button>
                      <button type="button" aria-label="เลื่อนลง" disabled={i === rows.length - 1 || !!ql} onClick={() => move(r.id, 1)} data-cle-down>↓</button>
                    </div>
                    {r.del ? (
                      <button type="button" className="cle-undo" onClick={() => patch(r.id, { del: false })} data-cle-undo>กู้คืน</button>
                    ) : (
                      <button type="button" className="cle-del" aria-label={`ลบ ${r.name || "โลโก้"}`} onClick={() => patch(r.id, { del: true })} data-cle-del>ลบ</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="box cle-box cle-set" aria-labelledby="cleSet">
          <div className="cle-head">
            <h3 id="cleSet">การแสดงผลบนหน้าแรก</h3>
            <button type="button" className="btn btn-outline btn-sm" disabled={isLogoStyleDefault(st)} onClick={() => setSt({ ...LOGO_STYLE_DEFAULT })} data-cle-reset>ค่าเริ่มต้น</button>
          </div>
          <Seg name="layout" label="รูปแบบ" value={st.layout} onChange={(v) => set({ layout: v })} opts={[["marquee", "เลื่อนอัตโนมัติ"], ["grid", "ตาราง (นิ่ง)"]]} />
          <Seg name="rows" hint="ใช้กับแบบเลื่อนอัตโนมัติ" label="จำนวนแถว" value={st.rows} disabled={!marquee} onChange={(v) => set({ rows: v })} opts={[[1, "1 แถว"], [2, "2 แถว (สวนทาง)"]]} />
          <Seg<LogoSpeed> name="speed" hint="ใช้กับแบบเลื่อนอัตโนมัติ" label="ความเร็ว" value={st.speed} disabled={!marquee} onChange={(v) => set({ speed: v })} opts={(Object.keys(LOGO_SPEEDS) as LogoSpeed[]).map((k) => [k, LOGO_SPEEDS[k].label])} />
          <Seg name="dir" hint="ใช้กับแบบเลื่อนอัตโนมัติ" label="ทิศทาง" value={st.dir} disabled={!marquee} onChange={(v) => set({ dir: v })} opts={[["left", "← ไปซ้าย"], ["right", "ไปขวา →"]]} />
          <Seg name="pause" hint="ใช้กับแบบเลื่อนอัตโนมัติ" label="ชี้เมาส์" value={st.pause} disabled={!marquee} onChange={(v) => set({ pause: v })} opts={[[true, "หยุดให้อ่าน"], [false, "เลื่อนต่อ"]]} />
          <Seg<LogoSize> name="size" label="ขนาดโลโก้" value={st.size} onChange={(v) => set({ size: v })} opts={(Object.keys(LOGO_SIZES) as LogoSize[]).map((k) => [k, `${LOGO_SIZES[k].label} ${LOGO_SIZES[k].w}×${LOGO_SIZES[k].h}`])} />
          <Seg<LogoFrame> name="frame" label="กรอบการ์ด" value={st.frame} onChange={(v) => set({ frame: v })} opts={(Object.keys(LOGO_FRAMES) as LogoFrame[]).map((k) => [k, LOGO_FRAMES[k]])} />
          <Seg name="spin" hint="เลือกกรอบรุ้งก่อน" label="กรอบรุ้ง" value={st.spin} disabled={st.frame !== "rainbow"} onChange={(v) => set({ spin: v })} opts={[[true, "หมุน"], [false, "นิ่ง"]]} />
          <Seg name="card" hint="กรอบรุ้งใช้พื้นขาวเสมอ" label="พื้นการ์ด" value={st.frame === "rainbow" ? "white" : st.card} disabled={st.frame === "rainbow"} onChange={(v) => set({ card: v })} opts={[["white", "ขาว"], ["clear", "โปร่งใส (PNG พื้นใส)"]]} />
          <Seg<LogoGap> name="gap" label="ระยะห่าง" value={st.gap} onChange={(v) => set({ gap: v })} opts={(Object.keys(LOGO_GAPS) as LogoGap[]).map((k) => [k, LOGO_GAPS[k].label])} />
          <Seg name="tone" label="สีโลโก้" value={st.tone} onChange={(v) => set({ tone: v })} opts={[["color", "สีจริง"], ["gray", "ขาวดำ (ชี้แล้วเป็นสี)"]]} />
          <Seg name="names" label="ชื่อองค์กร" value={st.names} onChange={(v) => set({ names: v })} opts={[[true, "แสดงใต้โลโก้"], [false, "ไม่แสดง"]]} />
          <Seg name="band" label="พื้นแถบ" value={st.band} onChange={(v) => set({ band: v })} opts={[["dark", "เข้ม"], ["light", "สว่าง"]]} />
          <div className="cle-seg" data-cle-set="homeMax">
            <label className="cle-seg-l" htmlFor="cleHomeMax">บนหน้าแรก</label>
            <div className="cle-seg-b">
              <select id="cleHomeMax" value={st.homeMax} onChange={(e) => set({ homeMax: Number(e.target.value) })}>
                <option value={0}>แสดงทั้งหมด</option>
                {[8, 10, 12, 16, 20, 24, 30].map((n) => <option key={n} value={n}>{n} โลโก้แรก</option>)}
              </select>
            </div>
          </div>
          <Seg name="allPage" label="หน้า “ลูกค้าของเรา”" value={st.allPage} onChange={(v) => set({ allPage: v })} opts={[[true, "เปิด + ปุ่มดูทั้งหมด"], [false, "ปิด"]]} />
          <p className="cle-note">{st.allPage ? <>หน้า <a className="link" href="/clients" target="_blank" rel="noopener">/clients</a> แสดงโลโก้ที่เปิดแสดงทั้งหมดเป็นตาราง</> : "ปิดหน้า /clients และไม่มีปุ่ม “ดูทั้งหมด” บนหน้าแรก"}</p>
        </section>
      </div>

      <section className="box cle-box" aria-labelledby="clePv">
        <div className="cle-head">
          <h3 id="clePv">ตัวอย่างสด {dirty && <span className="cle-unsaved">ยังไม่ได้บันทึก</span>}</h3>
          <small>เหมือนบนหน้าแรก ({onHome.length} โลโก้) · ชี้เมาส์ลองได้</small>
        </div>
        <div className={`l10-holo cle-pv${st.band === "light" ? " hl-band-light" : ""}`} data-cle-preview>
          <div className="cle-pv-head">
            <div><div className="eyebrow">ความน่าเชื่อถือ</div><h2 className="sec-title">{title}</h2></div>
            {st.allPage && shown.length > 0 && <span className="link-more">{shown.length > onHome.length ? `ดูทั้งหมด (${shown.length})` : "ดูทั้งหมด"}</span>}
          </div>
          {onHome.length ? <TrustLogosView logos={onHome.map((l) => ({ name: l.name, url: l.url, href: null }))} style={st} /> : <p className="cle-pv-empty">ยังไม่มีโลโก้ที่เปิดแสดง</p>}
        </div>
      </section>

      <div className="cle-bar">
        <span>{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "บันทึกล่าสุดแล้ว"}{busy > 0 && ` · กำลังอัปโหลด ${busy} ไฟล์`}</span>
        <button type="button" className="btn btn-outline" disabled={!dirty || pending} onClick={() => { const p = JSON.parse(saved) as { l: Omit<EdLogo, "url">[]; s: LogoStyle }; setRows(toRows(p.l.map((x) => ({ ...x, url: init.find((i) => i.key === x.key)?.url ?? `/media/${x.key}` })))); setSt(p.s); }} data-cle-cancel>ยกเลิกการแก้ไข</button>
        <button type="button" className="btn btn-primary" disabled={!dirty || pending || busy > 0} onClick={save} data-cle-save>{pending ? "กำลังบันทึก…" : "บันทึก"}</button>
      </div>
    </div>
  );
}
