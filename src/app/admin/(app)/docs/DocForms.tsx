"use client";
// ฟอร์มในหน้าดูเอกสาร: บันทึกรับชำระ (ออกใบเสร็จอัตโนมัติ) และยกเลิกเอกสาร (ต้องระบุเหตุผล)
import { useState } from "react";
import { createPortal } from "react-dom";
import { useFormAction } from "../../_components/useFormAction";
import { WHT_RATES, whtAmount, whtBase } from "@/lib/wht";
import { REOPEN_REASONS } from "@/lib/doc-reopen";
import { convertQuoteToReceipt, recordDeposit, recordPayment, voidDoc, type DocState } from "./actions";

export function PaymentForm({ id, outstanding, today, methods, minDate, invoice, company = false }: {
  id: string; outstanding: number; today: string; methods: string[]; minDate: string;
  invoice: { grandSatang: number; vatSatang: number }; company?: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction<DocState>(recordPayment, {});
  const [amt, setAmt] = useState((outstanding / 100).toFixed(2));
  const bad = (k: string) => (state.fields?.includes(k) ? { style: { borderColor: "var(--c-err)" } } : {});
  const n = Number(amt.replace(/[,\s]/g, ""));
  const amtSat = Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
  const partial = amtSat > 0 && amtSat < outstanding;
  // ภาษีหัก ณ ที่จ่าย: ฐาน = ยอดก่อน VAT ของงวดนี้ · ยอดคำนวณให้ แก้เองได้ (ลูกค้าบางรายปัดเศษต่างกัน)
  const [whtOn, setWhtOn] = useState(false);
  const [rate, setRate] = useState(300);
  const [whtTxt, setWhtTxt] = useState<string | null>(null); // null = ใช้ค่าที่คำนวณ
  const base = whtBase(amtSat, invoice);
  const calc = whtAmount(base, rate);
  const whtVal = whtTxt ?? (calc / 100).toFixed(2);
  const whtSat = Math.round((Number(whtVal.replace(/[,\s]/g, "")) || 0) * 100);
  const m = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <form onSubmit={onSubmit} className="pay-form" key={outstanding}>
      <input type="hidden" name="id" value={id} />
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      <div className="two">
        <div className="field"><label htmlFor="paidAt">วันที่รับเงิน</label><input id="paidAt" name="paidAt" type="date" defaultValue={today} min={minDate} max={today} required {...bad("paidAt")} /></div>
        <div className="field"><label htmlFor="amount">ยอดเงิน (บาท)</label><input id="amount" name="amount" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} required {...bad("amount")} /></div>
      </div>
      <div className="two">
        <div className="field"><label htmlFor="method">วิธีชำระ</label><select id="method" name="method" defaultValue={methods[0]} {...bad("method")}>{methods.map((m) => <option key={m}>{m}</option>)}</select></div>
        <div className="field"><label htmlFor="reference">เลขอ้างอิง (ถ้ามี)</label><input id="reference" name="reference" maxLength={100} placeholder="เลขที่รายการโอน / เลขเช็ค" /></div>
      </div>
      <label className="chk-row"><input type="checkbox" name="whtOn" value="1" checked={whtOn} onChange={(e) => setWhtOn(e.target.checked)} /> ลูกค้าหักภาษี ณ ที่จ่าย{company ? " (นิติบุคคลมักหัก 3% สำหรับค่าบริการ/ติดตั้ง)" : ""}</label>
      {whtOn && (
        <fieldset className="wht-box">
          <legend>ภาษีหัก ณ ที่จ่าย</legend>
          <div className="two">
            <div className="field"><label htmlFor="whtRate">อัตรา</label>
              <select id="whtRate" name="whtRate" value={rate} onChange={(e) => { setRate(Number(e.target.value)); setWhtTxt(null); }} {...bad("whtRate")}>
                {WHT_RATES.map((r) => <option key={r.bp} value={r.bp}>{r.label}</option>)}
              </select></div>
            <div className="field"><label htmlFor="whtAmount">ภาษีที่ลูกค้าหักไว้ (บาท)</label>
              <input id="whtAmount" name="whtAmount" inputMode="decimal" value={whtVal} onChange={(e) => setWhtTxt(e.target.value)} {...bad("whtAmount")} />
              <small>คำนวณจากฐาน {m(base)} บาท (ยอดก่อน VAT) × {rate / 100}% = {m(calc)}{whtTxt !== null && whtSat !== calc && <> · <button type="button" className="link" onClick={() => setWhtTxt(null)}>ใช้ค่าที่คำนวณ</button></>}</small></div>
          </div>
          <div className="field"><label htmlFor="whtCertNo">เลขที่หนังสือรับรอง 50 ทวิ (ถ้ามี)</label><input id="whtCertNo" name="whtCertNo" maxLength={60} placeholder="ใส่ภายหลังได้ที่รายงานภาษีหัก ณ ที่จ่าย" /></div>
          <div className="wht-sum" aria-live="polite">
            <span>ตัดหนี้ (ยอดในใบเสร็จ)<b>{m(amtSat)}</b></span>
            <span>หัก ณ ที่จ่าย<b>−{m(whtSat)}</b></span>
            <span className="net">เงินที่ได้รับจริง<b>{m(Math.max(0, amtSat - whtSat))}</b></span>
          </div>
        </fieldset>
      )}
      <small className="sub">{partial ? "ชำระบางส่วน — ใบเสร็จจะเป็นรายการ “รับชำระตามใบแจ้งหนี้ (งวดที่ n)”" : "ชำระเต็มจำนวน — ใบเสร็จจะแสดงรายการสินค้าเหมือนใบแจ้งหนี้"}</small>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "กำลังบันทึก…" : "บันทึกรับชำระ + ออกใบเสร็จ"}</button>
    </form>
  );
}

/** รับเงินมัดจำจากใบเสนอราคา (บาท หรือ %) → ใบเสร็จรับเงินมัดจำ · หักออกอัตโนมัติเมื่อออกใบแจ้งหนี้ */
export function DepositForm({ id, grand, received, today, methods, minDate }: { id: string; grand: number; received: number; today: string; methods: string[]; minDate: string }) {
  const [state, onSubmit, pending] = useFormAction<DocState>(recordDeposit, {});
  const [amt, setAmt] = useState(received ? "" : "50%");
  const left = grand - received;
  const t = amt.replace(/[,\s฿]/g, "");
  const n = Number(t.replace(/%$/, ""));
  const sat = !Number.isFinite(n) || n <= 0 ? 0 : /%$/.test(t) ? Math.round((grand * n) / 100) : Math.round(n * 100);
  const m = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const bad = (k: string) => (state.fields?.includes(k) ? { style: { borderColor: "var(--c-err)" } } : {});
  return (
    <form onSubmit={onSubmit} className="pay-form" id="depositForm">
      <input type="hidden" name="id" value={id} />
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      <div className="two">
        <div className="field"><label htmlFor="depAt">วันที่รับเงิน</label><input id="depAt" name="paidAt" type="date" defaultValue={today} min={minDate} max={today} required /></div>
        <div className="field"><label htmlFor="depAmt">ยอดมัดจำ (บาท หรือ %)</label><input id="depAmt" name="amount" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="เช่น 5000 หรือ 50%" required {...bad("amount")} />
          <span className="de-quick" role="group" aria-label="มัดจำด่วน">{[30, 50, 70].map((p) => <button key={p} type="button" aria-pressed={amt === `${p}%`} onClick={() => setAmt(`${p}%`)}>{p}%</button>)}</span></div>
      </div>
      <div className="two">
        <div className="field"><label htmlFor="depMethod">วิธีชำระ</label><select id="depMethod" name="method" defaultValue={methods[0]} {...bad("method")}>{methods.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div className="field"><label htmlFor="depRef">เลขอ้างอิง (ถ้ามี)</label><input id="depRef" name="reference" maxLength={100} placeholder="เลขที่รายการโอน" /></div>
      </div>
      <div className="wht-sum" aria-live="polite">
        <span>มัดจำครั้งนี้<b>{m(sat)}</b></span>
        <span>ยอดใบเสนอราคา<b>{m(grand)}</b></span>
        <span className="net">คงเหลือชำระตามใบแจ้งหนี้<b>{m(Math.max(0, left - sat))}</b></span>
      </div>
      {sat > left && <small className="err-msg">ยอดมัดจำเกินยอดคงเหลือ (รับได้อีก {m(Math.max(0, left))} บาท)</small>}
      <small className="sub">ออกใบเสร็จรับเงินมัดจำทันที · เมื่อแปลงเป็นใบแจ้งหนี้ ระบบหักเงินมัดจำให้อัตโนมัติ (ใบแจ้งหนี้แสดง “หักเงินมัดจำ”)</small>
      <button className="btn btn-primary" type="submit" disabled={pending || sat <= 0 || sat > left}>{pending ? "กำลังบันทึก…" : "บันทึกรับมัดจำ + ออกใบเสร็จ"}</button>
    </form>
  );
}

/** reopen (ใบเสร็จ/ใบแจ้งหนี้): ok = เลือก "ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม" ได้ · why = เหตุผลที่ใช้ไม่ได้ · reasons = ปุ่มเหตุผลที่ใช้บ่อย · note = คำอธิบายใต้ตัวเลือก */
export function VoidForm({ id, label, hint, reopen }: { id: string; label: string; hint?: string; reopen?: { ok: boolean; why?: string | null; reasons?: readonly string[]; note?: string } }) {
  const [state, onSubmit, pending] = useFormAction<DocState>(voidDoc, {});
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"edit" | "void">(reopen?.ok ? "edit" : "void");
  const [reason, setReason] = useState("");
  if (!open) return <button className="btn btn-ghost" type="button" onClick={() => setOpen(true)} style={{ color: "var(--c-err)" }} data-void-open>ยกเลิก{label}</button>;
  const edit = !!reopen && mode === "edit";
  const chips = edit ? reopen?.reasons ?? REOPEN_REASONS : null;
  return (
    <form onSubmit={onSubmit} className="void-form" data-void-form>
      <input type="hidden" name="id" value={id} />
      {reopen && <input type="hidden" name="mode" value={mode} />}
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      {reopen && (
        <div className="vf-modes" role="radiogroup" aria-label="วิธียกเลิก">
          <label className={`vf-mode${mode === "edit" ? " on" : ""}${reopen.ok ? "" : " off"}`} data-void-mode="edit">
            <input type="radio" name="vfMode" checked={mode === "edit"} disabled={!reopen.ok} onChange={() => setMode("edit")} />
            <span><b>ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม</b>
              <small>{reopen.ok ? reopen.note ?? "เปิดแก้ไขใบนี้แล้วออกใหม่ด้วยเลขที่เดิม — ฉบับเดิมเก็บไว้ในประวัติ ระหว่างแก้ยอดรับชำระยังนับตามเดิม" : reopen.why}</small></span>
          </label>
          <label className={`vf-mode danger${mode === "void" ? " on" : ""}`} data-void-mode="void">
            <input type="radio" name="vfMode" checked={mode === "void"} onChange={() => setMode("void")} />
            <span><b>ยกเลิกถาวร</b><small>เลขที่นี้ใช้ต่อไม่ได้ เอกสารมีตรา “ยกเลิก” · ถ้าต้องออกใหม่จะได้เลขที่ใหม่</small></span>
          </label>
        </div>
      )}
      <div className="field">
        <label htmlFor="vReason">{edit ? "เหตุผลที่แก้ไข (บันทึกในประวัติ)" : "เหตุผลการยกเลิก (แสดงบนเอกสาร)"}</label>
        <input id="vReason" name="reason" required minLength={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder={edit ? "เช่น ชื่อลูกค้าผิด, ราคาผิด" : "เช่น ออกผิดลูกค้า, ลูกค้ายกเลิกคำสั่งซื้อ"} autoFocus />
        {chips && (
          <div className="vf-chips" aria-label="เหตุผลที่ใช้บ่อย">
            {chips.map((c) => <button key={c} type="button" className={`vf-chip${reason === c ? " on" : ""}`} onClick={() => setReason(c)} data-void-chip>{c}</button>)}
          </div>
        )}
        {hint && !edit && <small className="vf-hint">{hint}</small>}
      </div>
      <div className="act-row">
        <button className="btn btn-outline btn-sm" type="button" onClick={() => setOpen(false)}>ไม่ยกเลิก</button>
        {edit
          ? <button className="btn btn-primary btn-sm" type="submit" disabled={pending} data-void-submit>{pending ? "กำลังเปิดแก้ไข…" : "ยกเลิกและไปหน้าแก้ไข"}</button>
          : <button className="btn btn-danger btn-sm" type="submit" disabled={pending} data-void-submit>{pending ? "กำลังยกเลิก…" : `ยืนยันยกเลิก${label}`}</button>}
      </div>
    </form>
  );
}


/** ไอคอน "ยกเลิก" ในตารางรายการเอกสาร: เปิดกล่องให้ระบุเหตุผล แล้วยกเลิก (ไปหน้าเอกสารที่ยกเลิกแล้ว) */
export function VoidIcon({ id, label }: { id: string; label: string }) {
  const [state, onSubmit, pending] = useFormAction<DocState>(voidDoc, {});
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ra ra-void" data-tip="ยกเลิกเอกสาร" aria-label={`ยกเลิก ${label}`} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m5.7 5.7 12.6 12.6" /></svg>
      </button>
      {/* วาดที่ body: ในตารางกล่องถูกครอบด้วย .row-acts (form = display:contents) */}
      {open &&
        createPortal(
        <div className="dlg">
          <div className="dlg-bg" onClick={() => setOpen(false)} />
          <form className="dlg-card" role="alertdialog" aria-modal="true" aria-label={`ยกเลิก ${label}`} onSubmit={onSubmit}>
            <h2>ยกเลิก {label}?</h2>
            <input type="hidden" name="id" value={id} />
            <div className="dlg-body">
              เลขที่เอกสารยังคงอยู่ (ไม่นำกลับมาใช้ซ้ำ) และเอกสารจะมีตราประทับ &quot;ยกเลิก&quot;
              <div className="field" style={{ marginTop: 10, textAlign: "left" }}>
                <label htmlFor={`vr-${id}`}>เหตุผลการยกเลิก (แสดงบนเอกสาร)</label>
                <input id={`vr-${id}`} name="reason" required minLength={3} maxLength={200} placeholder="เช่น ออกผิดลูกค้า, ลูกค้ายกเลิก" autoFocus />
              </div>
              {state.error && <div className="login-err" role="alert">{state.error}</div>}
            </div>
            <div className="dlg-acts">
              <button className="btn btn-outline" type="button" onClick={() => setOpen(false)}>ไม่ยกเลิก</button>
              <button className="btn btn-danger" type="submit" disabled={pending}>{pending ? "กำลังยกเลิก…" : "ยืนยันยกเลิก"}</button>
            </div>
          </form>
        </div>,
          document.body,
        )}
    </>
  );
}

/** แปลงใบเสนอราคาเป็นใบเสร็จรับเงิน (ลูกค้าจ่ายเต็มจำนวนแล้ว): วันที่รับเงิน · วิธีชำระ · เลขอ้างอิง → ออกทันที หรือสร้างฉบับร่าง */
export function QuoteToReceiptForm({ id, total, today, minDate, methods, defaultMethod }: { id: string; total: string; today: string; minDate: string; methods: string[]; defaultMethod: string }) {
  const [state, onSubmit, pending] = useFormAction<DocState>(convertQuoteToReceipt, {});
  const [open, setOpen] = useState(false);
  const bad = (k: string) => (state.fields?.includes(k) ? { style: { borderColor: "var(--c-err)" } } : {});
  if (!open)
    return (
      <button className="btn btn-outline btn-rc" type="button" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="m9 11 2 2 4-4" /></svg>
        แปลงเป็นใบเสร็จรับเงิน
      </button>
    );
  return (
    <form onSubmit={onSubmit} className="qrc-form" aria-label="แปลงเป็นใบเสร็จรับเงิน">
      <input type="hidden" name="id" value={id} />
      <div className="qrc-head">
        <b>แปลงเป็นใบเสร็จรับเงิน</b>
        <small>ใช้เมื่อลูกค้าชำระเต็มจำนวน <b className="num">฿{total}</b> แล้ว (ไม่ต้องออกใบแจ้งหนี้)</small>
      </div>
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      <div className="field"><label htmlFor="qrcDate">วันที่รับเงิน (= วันที่ใบเสร็จ)</label><input id="qrcDate" name="paidDate" type="date" defaultValue={today} min={minDate} max={today} required {...bad("paidDate")} /></div>
      <div className="field">
        <label htmlFor="qrcMethod">ชำระโดย</label>
        <select id="qrcMethod" name="method" defaultValue={methods.includes(defaultMethod) ? defaultMethod : methods[0]} {...bad("method")}>
          {methods.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="qrcRef">เลขอ้างอิง (ไม่บังคับ)</label><input id="qrcRef" name="reference" maxLength={120} placeholder="เช่น เลขที่สลิป, เลขเช็ค" /></div>
      <div className="qrc-acts">
        <button className="btn btn-primary" type="submit" name="intent" value="issue" disabled={pending}>{pending ? "กำลังออกใบเสร็จ…" : "ออกใบเสร็จทันที"}</button>
        <button className="btn btn-outline" type="submit" name="intent" value="draft" disabled={pending}>สร้างฉบับร่าง (ตรวจ/แก้ก่อนออก)</button>
        <button className="btn btn-ghost" type="button" onClick={() => setOpen(false)}>ยกเลิก</button>
      </div>
    </form>
  );
}
