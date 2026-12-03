"use client";
// ตัวแก้ไขขนส่ง + ลิงก์ติดตาม: การ์ดต่อขนส่ง (ชื่อ, ลิงก์ {no}, เลขตัวอย่าง, ชื่อเรียกอื่น, สี, เปิดใช้ตอนจัดส่ง)
// สถานะลิงก์จากการตรวจอัตโนมัติ + ปุ่มใช้ลิงก์ที่แนะนำ 1 คลิก (บันทึกทันที) · ทดสอบลิงก์ (เปิดแท็บใหม่) · ตรวจตอนนี้ · เพิ่ม/ลบ/เลื่อน · คืนค่าเริ่มต้น
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  CARRIERS_MAX, DEFAULT_SAMPLE, HEALTH_LABEL, carriersError, fillTrackUrl, findCarrier, healthOf, templateHost, trackTemplateError,
  type Carrier, type CarrierHealth,
} from "@/lib/carriers";
import { notifySave } from "../../../_components/save-notify";

type Res = { ok?: string; error?: string; health?: CarrierHealth };
const bkk = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }) : "—";
const slugId = (name: string, taken: Set<string>) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 16) || "c";
  let id = base, n = 2;
  while (taken.has(id)) id = `${base}-${n++}`.slice(0, 24);
  return id;
};

export function CarrierEditor({ initial, health: health0, presets, custom, usage, save, check }: {
  initial: Carrier[]; health: CarrierHealth; presets: Carrier[]; custom: boolean; usage: Record<string, number>;
  save: (f: FormData) => Promise<Res>; check: (ids?: string[]) => Promise<Res>;
}) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [health, setHealth] = useState(health0);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [aliasText, setAliasText] = useState<Record<string, string>>(() => Object.fromEntries(initial.map((c) => [c.id, c.aliases.join(", ")])));

  const put = (id: string, p: Partial<Carrier>) => { setList((l) => l.map((c) => (c.id === id ? { ...c, ...p } : c))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => { setList((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; }); setDirty(true); };
  const remove = (c: Carrier) => {
    const n = Object.entries(usage).filter(([k]) => findCarrier([c], k)).reduce((a, [, v]) => a + v, 0);
    if (!confirm(`ลบ "${c.name}"?${n ? `\nมีคำสั่งซื้อ ${n} รายการใช้ขนส่งนี้ — ลบแล้วเลขพัสดุของคำสั่งซื้อเหล่านั้นจะกดไปหน้าติดตามไม่ได้ (แนะนำ "ปิดใช้" แทน)` : ""}`)) return;
    setList((l) => l.filter((x) => x.id !== c.id)); setDirty(true);
  };
  const add = (preset?: Carrier) => {
    const taken = new Set(list.map((c) => c.id));
    const c: Carrier = preset && !taken.has(preset.id)
      ? { ...preset, aliases: [...preset.aliases], on: true }
      : { id: slugId("carrier", taken), name: "", aliases: [], url: "https://", sample: "", on: true, color: "#64748B" };
    setList((l) => [...l, c]);
    setAliasText((a) => ({ ...a, [c.id]: c.aliases.join(", ") }));
    setDirty(true);
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-carrier="${c.id}"] input[name="name"]`)?.focus(), 30);
  };
  const missingPresets = presets.filter((p) => !list.some((c) => c.id === p.id));

  const withAliases = (l: Carrier[]) =>
    l.map((c) => ({ ...c, aliases: (aliasText[c.id] ?? c.aliases.join(", ")).split(/[,،\n]/).map((s) => s.trim()).filter(Boolean) }));

  const persist = (l: Carrier[], msg?: string, after?: () => void) => {
    const data = { list: withAliases(l) };
    const e = carriersError(data);
    if (e) { setErr(e); notifySave({ ok: false, message: e }); return; }
    const fd = new FormData();
    fd.set("data", JSON.stringify(data));
    start(async () => {
      const r = await save(fd);
      if (r.error) { setErr(r.error); notifySave({ ok: false, message: r.error }); return; }
      setErr(""); setDirty(false); setList(l);
      notifySave({ ok: true, message: msg ?? r.ok });
      after?.();
      router.refresh();
    });
  };
  const reset = () => {
    if (!confirm("คืนค่ารายการขนส่งเริ่มต้น? (ชื่อ/ลิงก์ที่แก้เองจะหาย)")) return;
    const fd = new FormData();
    fd.set("intent", "reset");
    start(async () => {
      const r = await save(fd);
      notifySave(r.error ? { ok: false, message: r.error } : { ok: true, message: r.ok });
      if (!r.error) { setList(presets.map((p) => ({ ...p, aliases: [...p.aliases] }))); setAliasText(Object.fromEntries(presets.map((p) => [p.id, p.aliases.join(", ")]))); setDirty(false); router.refresh(); }
    });
  };
  const runCheck = (ids?: string[]) => {
    if (dirty) { notifySave({ ok: false, message: "มีการแก้ไขที่ยังไม่บันทึก — กดบันทึกก่อนแล้วค่อยตรวจลิงก์" }); return; }
    setBusy(ids?.[0] ?? "all");
    start(async () => {
      const r = await check(ids);
      setBusy(null);
      if (r.health) setHealth(r.health);
      notifySave(r.error ? { ok: false, message: r.error } : { ok: true, title: "ตรวจลิงก์เสร็จแล้ว", message: r.ok });
    });
  };
  const applySuggest = (c: Carrier, url: string) => {
    const l = list.map((x) => (x.id === c.id ? { ...x, url } : x));
    persist(l, `เปลี่ยนลิงก์ของ ${c.name} เป็นลิงก์ใหม่แล้ว — กำลังตรวจซ้ำ`, () => {
      start(async () => { const r = await check([c.id]); if (r.health) setHealth(r.health); });
    });
  };

  // ชื่อขนส่งในคำสั่งซื้อเก่าที่ไม่ตรงกับขนส่งใดเลย (เลขพัสดุของคำสั่งซื้อเหล่านั้นจึงยังไม่มีลิงก์)
  const orphan = useMemo(() => Object.entries(usage).filter(([name]) => name && !findCarrier(withAliases(list), name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usage, list, aliasText]);
  const issues = list.filter((c) => { const h = healthOf(health, c); return h && (h.status === "broken" || h.status === "moved"); }).length;

  return (
    <div className="cr-ed" data-carrier-editor>
      <section className="box cr-top">
        <div className="cr-top-l">
          <b>ตรวจลิงก์อัตโนมัติ</b>
          <span className="sub">ทุกวันพร้อมงานประจำวัน · ตรวจล่าสุด <span data-checked-at>{bkk(health.checkedAt)}</span>{issues ? <> · <b className="cr-bad">มีปัญหา {issues} ราย</b></> : null}</span>
          <span className="sub">แจ้งเตือน LINE ร้าน + กระดิ่งหลังบ้าน เมื่อขนส่งย้ายเว็บ หรือลิงก์เสีย 2 วันติด (กันแจ้งผิดตอนเว็บขนส่งล่มชั่วคราว)</span>
        </div>
        <div className="cr-top-r">
          <button type="button" className="btn btn-outline" onClick={() => runCheck()} disabled={pending} data-carrier-check>
            {busy === "all" ? "กำลังตรวจ…" : "ตรวจลิงก์ทั้งหมดตอนนี้"}
          </button>
        </div>
      </section>

      {err && <div className="login-err" role="alert">{err}</div>}

      {orphan.length > 0 && (
        <div className="warn-box cr-orphan" data-carrier-orphan>
          <b>ชื่อขนส่งในคำสั่งซื้อเก่าที่ยังไม่มีลิงก์:</b>{" "}
          {orphan.map(([n, k]) => <span key={n} className="cr-chip">{n} <small>({k})</small></span>)}
          <br /><span className="sub">ใส่ชื่อเหล่านี้ใน &quot;ชื่อเรียกอื่น&quot; ของขนส่งที่ถูกต้อง แล้วกดบันทึก — เลขพัสดุของคำสั่งซื้อเหล่านั้นจะกดได้ทันที</span>
        </div>
      )}

      <div className="cr-list">
        {list.map((c, i) => {
          const h = healthOf(health, c);
          const urlErr = trackTemplateError(c.url);
          const test = urlErr ? null : fillTrackUrl(c.url, c.sample || DEFAULT_SAMPLE);
          const n = Object.entries(usage).filter(([k]) => findCarrier([c], k)).reduce((a, [, v]) => a + v, 0);
          return (
            <section key={c.id} className={`box cr-card${c.on ? "" : " off"}`} data-carrier={c.id} style={{ borderLeftColor: c.color }}>
              <header className="cr-head">
                <input type="color" className="cr-color" value={c.color} onChange={(e) => put(c.id, { color: e.target.value.toUpperCase() })} aria-label={`สีของ ${c.name || "ขนส่ง"}`} />
                <input className="cr-name" name="name" value={c.name} maxLength={40} placeholder="ชื่อขนส่ง เช่น Kerry Express" onChange={(e) => put(c.id, { name: e.target.value })} aria-label="ชื่อขนส่ง" />
                <span className={`cr-st st-${h?.status ?? "none"}`} data-carrier-status={h?.status ?? "none"} title={h ? `${h.note} · ตรวจ ${bkk(h.at)}` : "ยังไม่ได้ตรวจลิงก์นี้"}>
                  {h ? HEALTH_LABEL[h.status] : "ยังไม่ได้ตรวจ"}
                </span>
                <label className="cr-on">
                  <input type="checkbox" checked={c.on} onChange={(e) => put(c.id, { on: e.target.checked })} data-carrier-on />
                  <span>ใช้ตอนจัดส่ง</span>
                </label>
                <div className="cr-tools">
                  <button type="button" className="icon-btn sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="เลื่อนขึ้น">↑</button>
                  <button type="button" className="icon-btn sm" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="เลื่อนลง">↓</button>
                  <button type="button" className="icon-btn sm cr-del" onClick={() => remove(c)} aria-label={`ลบ ${c.name}`} disabled={list.length <= 1}>✕</button>
                </div>
              </header>

              <div className="cr-grid">
                <div className="field cr-url">
                  <label htmlFor={`url-${c.id}`}>ลิงก์ติดตามพัสดุ <small className="sub">ใส่ <code>{"{no}"}</code> ตรงที่เป็นเลขพัสดุ</small></label>
                  <input id={`url-${c.id}`} name="url" value={c.url} maxLength={300} spellCheck={false} onChange={(e) => put(c.id, { url: e.target.value.trim() })}
                    className={urlErr ? "bad" : ""} placeholder="https://…/track?no={no}" data-carrier-url />
                  {urlErr ? <small className="err-msg">{urlErr}</small> : <small className="sub">เว็บ: {templateHost(c.url)}</small>}
                </div>
                <div className="field">
                  <label htmlFor={`sample-${c.id}`}>เลขพัสดุตัวอย่าง <small className="sub">(ใช้ทดสอบ)</small></label>
                  <input id={`sample-${c.id}`} value={c.sample} maxLength={40} placeholder={DEFAULT_SAMPLE} onChange={(e) => put(c.id, { sample: e.target.value.toUpperCase().replace(/\s+/g, "") })} />
                </div>
                <div className="field cr-alias">
                  <label htmlFor={`alias-${c.id}`}>ชื่อเรียกอื่น <small className="sub">คั่นด้วย , — ใช้จับคู่ชื่อในคำสั่งซื้อเก่าและไฟล์ CSV</small></label>
                  <input id={`alias-${c.id}`} value={aliasText[c.id] ?? ""} maxLength={300} placeholder="เช่น kerry, เคอรี่" onChange={(e) => { setAliasText((a) => ({ ...a, [c.id]: e.target.value })); setDirty(true); }} />
                </div>
              </div>

              <div className="cr-foot">
                {test ? (
                  <a className="btn btn-outline btn-sm" href={test} target="_blank" rel="noopener noreferrer" data-carrier-test>ทดสอบลิงก์ ↗</a>
                ) : <span className="btn btn-outline btn-sm" aria-disabled="true">ทดสอบลิงก์</span>}
                <button type="button" className="btn btn-outline btn-sm" onClick={() => runCheck([c.id])} disabled={pending || !!urlErr} data-carrier-check-one>
                  {busy === c.id ? "กำลังตรวจ…" : "ตรวจลิงก์นี้"}
                </button>
                <span className="sub cr-meta">{n ? `ใช้ใน ${n.toLocaleString("th-TH")} คำสั่งซื้อ` : "ยังไม่มีคำสั่งซื้อ"}{h ? ` · ${h.note} · ตรวจ ${bkk(h.at)}` : ""}</span>
              </div>

              {h?.suggest && h.suggest !== c.url && (
                <div className="cr-suggest" data-carrier-suggest>
                  <div>
                    <b>✨ แนะนำลิงก์ใหม่</b> <span className="sub">{h.suggestWhy}</span>
                    <code>{h.suggest}</code>
                  </div>
                  <div className="cr-sg-acts">
                    <a className="btn btn-outline btn-sm" href={fillTrackUrl(h.suggest, c.sample || DEFAULT_SAMPLE)} target="_blank" rel="noopener noreferrer">ลองเปิด ↗</a>
                    <button type="button" className="btn btn-dark btn-sm" onClick={() => applySuggest(c, h.suggest!)} disabled={pending} data-carrier-use-suggest>ใช้ลิงก์นี้</button>
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="cr-add">
        <button type="button" className="btn btn-outline" onClick={() => add()} disabled={list.length >= CARRIERS_MAX} data-carrier-add>+ เพิ่มขนส่งเอง</button>
        {missingPresets.map((p) => (
          <button key={p.id} type="button" className="btn btn-outline btn-sm" onClick={() => add(p)} disabled={list.length >= CARRIERS_MAX}>+ {p.name}</button>
        ))}
      </div>

      <div className="cr-bar">
        <span className="sub">{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : custom ? "ใช้รายการที่แก้ไขเอง" : "ใช้รายการเริ่มต้น"}</span>
        <button type="button" className="btn btn-outline" onClick={reset} disabled={pending}>คืนค่าเริ่มต้น</button>
        <button type="button" className="btn btn-primary" onClick={() => persist(list)} disabled={pending} data-carrier-save>{pending && !busy ? "กำลังบันทึก…" : "บันทึก"}</button>
      </div>
    </div>
  );
}
