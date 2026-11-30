"use client";
// กล่อง "ผู้ออกเอกสาร" ในตัวแก้ไขเอกสาร (ใต้กล่องลูกค้า): ข้อมูลร้าน (ค่าเริ่มต้น) · ผู้ออกที่บันทึกไว้ · กำหนดเอง เช่น ออกในนามบุคคล
// ตัวอย่าง A4 ด้านขวาเปลี่ยนตามทันที (applyIssuer) · บันทึกลงเอกสารเป็นสำเนา · ติ๊ก "บันทึกไว้ใช้ครั้งหน้า" = เพิ่มในรายชื่อ
import { useState } from "react";
import { ISSUER_BLANK, ISSUER_LIMITS, issuerFromHead, issuerKey, type Issuer, type SavedIssuer } from "@/lib/doc-issuer";
import type { ShopHead } from "@/lib/doc-render";
import { isValidThaiTaxId } from "@/lib/format";
import { deleteDocIssuer } from "./actions";

type Props = {
  value: Issuer | null; shop: ShopHead; saved: SavedIssuer[]; save: boolean; vatDoc: boolean; bad: (k: string) => boolean | undefined;
  onChange: (v: Issuer | null) => void; onSave: (v: boolean) => void; onSaved: (list: SavedIssuer[]) => void;
};

export function IssuerBox({ value, shop, saved, save, vatDoc, bad, onChange, onSave, onSaved }: Props) {
  const match = value ? saved.find((s) => issuerKey(s) === issuerKey(value)) : undefined;
  const [custom, setCustom] = useState(!!value && !match);
  const mode = !value && !custom ? "shop" : match && !custom ? match.id : "custom";
  const set = <K extends keyof Issuer>(k: K, v: Issuer[K]) => onChange({ ...(value ?? ISSUER_BLANK), [k]: v });
  const taxBad = !!value?.taxId && (value.taxId.length !== 13 || !isValidThaiTaxId(value.taxId));
  const [busy, setBusy] = useState("");

  const pickShop = () => { setCustom(false); onChange(null); onSave(false); };
  const pickSaved = (s: SavedIssuer) => { setCustom(false); onChange(JSON.parse(JSON.stringify({ ...s, id: undefined })) as Issuer); onSave(false); };
  const pickCustom = () => { setCustom(true); if (!value) onChange({ ...ISSUER_BLANK, logo: false, stamp: false, signerName: shop.signerName ?? "" }); };
  const remove = async (s: SavedIssuer) => {
    if (!confirm(`ลบ "${s.name}" ออกจากรายชื่อผู้ออกเอกสาร?\nเอกสารที่ใช้ชื่อนี้ไปแล้วจะไม่เปลี่ยน`)) return;
    setBusy(s.id);
    try { const r = await deleteDocIssuer(s.id); onSaved(r.list); if (mode === s.id) pickShop(); } finally { setBusy(""); }
  };
  const field = (k: keyof typeof ISSUER_LIMITS, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field">
      <label htmlFor={`iss-${k}`}>{label}</label>
      <input id={`iss-${k}`} value={(value?.[k] as string) ?? ""} maxLength={ISSUER_LIMITS[k]} onChange={(e) => set(k, e.target.value)} data-issuer-field={k} {...extra} />
    </div>
  );

  return (
    <section className="box iss-box" aria-labelledby="issH" data-issuer-box>
      <h3 id="issH">ผู้ออกเอกสาร</h3>
      <p className="sub iss-sub">ชื่อ ที่อยู่ และเลขผู้เสียภาษีบนหัวเอกสาร — ค่าเริ่มต้นคือข้อมูลร้าน · ออกในนามบุคคลได้ที่ &quot;กำหนดเอง&quot;</p>
      <div className="iss-opts" role="radiogroup" aria-label="ผู้ออกเอกสาร">
        <label className={`iss-opt${mode === "shop" ? " on" : ""}`}>
          <input type="radio" name="issuerMode" checked={mode === "shop"} onChange={pickShop} data-issuer-mode="shop" />
          <span><b>ข้อมูลร้าน</b><small>{shop.name || "ตามตั้งค่าร้าน"}</small></span>
        </label>
        {saved.map((s) => (
          <label key={s.id} className={`iss-opt${mode === s.id ? " on" : ""}`}>
            <input type="radio" name="issuerMode" checked={mode === s.id} onChange={() => pickSaved(s)} data-issuer-mode={s.id} />
            <span><b>{s.name}</b><small>{s.taxId ? `เลขผู้เสียภาษี ${s.taxId}` : s.phone || "บันทึกไว้"}</small></span>
            <button type="button" className="iss-x" aria-label={`ลบ ${s.name} ออกจากรายชื่อ`} title="ลบออกจากรายชื่อ" disabled={busy === s.id} onClick={(e) => { e.preventDefault(); remove(s); }}>×</button>
          </label>
        ))}
        <label className={`iss-opt${mode === "custom" ? " on" : ""}`}>
          <input type="radio" name="issuerMode" checked={mode === "custom"} onChange={pickCustom} data-issuer-mode="custom" />
          <span><b>กำหนดเอง</b><small>เช่น ออกในนามบุคคล</small></span>
        </label>
      </div>

      {mode !== "shop" && mode !== "custom" && (
        <p className="iss-note">ใช้ข้อมูลที่บันทึกไว้ · <button type="button" className="link" onClick={() => setCustom(true)} data-issuer-edit>แก้ไขสำหรับเอกสารนี้</button></p>
      )}

      {mode === "custom" && (
        <div className="iss-form" data-issuer-form>
          <div className="iss-quick">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange(issuerFromHead(shop))}>เริ่มจากข้อมูลร้าน</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange({ ...ISSUER_BLANK })}>ล้างข้อมูล</button>
          </div>
          <div className="iss-grid">
            {field("name", "ชื่อผู้ออกเอกสาร *", { required: true, placeholder: "เช่น นายสมชาย ใจดี หรือ ชื่อร้าน/บริษัท", style: !value?.name && bad("issuerName") ? { borderColor: "var(--c-err)" } : undefined })}
            {field("taxId", "เลขผู้เสียภาษี / เลขบัตรประชาชน", { inputMode: "numeric", placeholder: "13 หลัก (ไม่บังคับ)", style: taxBad || bad("issuerTaxId") ? { borderColor: "var(--c-err)" } : undefined })}
          </div>
          {taxBad && <small className="iss-err" role="alert">เลข 13 หลักไม่ถูกต้อง — ตรวจอีกครั้ง</small>}
          <div className="field">
            <label htmlFor="iss-address">ที่อยู่</label>
            <textarea id="iss-address" rows={2} value={value?.address ?? ""} maxLength={ISSUER_LIMITS.address} onChange={(e) => set("address", e.target.value)} data-issuer-field="address" />
          </div>
          <div className="iss-grid iss-g3">
            {field("phone", "โทร")}
            {field("email", "อีเมล", { type: "email", style: bad("issuerEmail") ? { borderColor: "var(--c-err)" } : undefined })}
            {field("line", "ไลน์")}
          </div>
          <div className="iss-grid iss-g3">
            {field("branch", "สาขา (นิติบุคคล)", { placeholder: "บุคคลธรรมดาเว้นว่าง" })}
            {field("signerName", "ชื่อผู้ลงนาม", { placeholder: shop.signerName || "ตามตั้งค่าร้าน" })}
            {field("signerTitle", "ตำแหน่งผู้ลงนาม")}
          </div>
          <div className="iss-checks">
            <label className="chk-row"><input type="checkbox" checked={!!value?.logo} onChange={(e) => set("logo", e.target.checked)} data-issuer-logo /> แสดงโลโก้ร้าน</label>
            <label className="chk-row"><input type="checkbox" checked={!!value?.stamp} disabled={!shop.stamp} onChange={(e) => set("stamp", e.target.checked)} /> ใช้ตราประทับร้าน{!shop.stamp ? " (ยังไม่ได้อัปโหลด)" : ""}</label>
            <label className="chk-row"><input type="checkbox" checked={save} onChange={(e) => onSave(e.target.checked)} data-issuer-save /> บันทึกไว้ในรายชื่อ ใช้ครั้งหน้า</label>
          </div>
          {vatDoc && value?.name && !value.taxId && <p className="iss-warn" role="note">เอกสารมี VAT — ใบกำกับภาษีควรมีเลขประจำตัวผู้เสียภาษีของผู้ออกเอกสาร</p>}
        </div>
      )}
    </section>
  );
}
