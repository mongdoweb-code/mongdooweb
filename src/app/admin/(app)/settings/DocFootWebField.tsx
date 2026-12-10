"use client";
// ชื่อเว็บไซต์ในบรรทัดล่างสุดของเอกสาร (ต่อจาก "เลขที่ · พิมพ์เมื่อ …")
// รายชื่อเว็บทั้งหมดเก็บไว้ในช่องข้อความ · แต่ละเว็บเลือก แสดง/ซ่อน ได้ (ซ่อน = เก็บไว้ใช้ภายหลัง ไม่ลบ)
// ตัวอย่างขนาดจริงกว้าง A4 ใช้ footHtml + .sh-foot ชุดเดียวกับเอกสารจริง
import { useState } from "react";
import { DOC_FOOT_WEB, DOC_FOOT_WEB_MAX, footHidden, footHtml, footSites } from "@/lib/doc-render";

export function DocFootWebField({ init, on: on0, hide }: { init: string | null; on: boolean; hide: string | null }) {
  const [text, setText] = useState(init ?? DOC_FOOT_WEB);
  const [on, setOn] = useState(on0);
  const [hidden, setHidden] = useState<string[]>(() => footHidden(footSites(init ?? DOC_FOOT_WEB), hide).map((x) => x.toLowerCase()));
  const sites = footSites(text.replace(/\s+/g, " ") || DOC_FOOT_WEB).map((x) => x.replace(/^https?:\/\//i, "").replace(/\/+$/, ""));
  const isHidden = (x: string) => hidden.includes(x.toLowerCase());
  const shown = sites.filter((x) => !isHidden(x));
  const toggle = (x: string) => setHidden((h) => (isHidden(x) ? h.filter((y) => y !== x.toLowerCase()) : [...h, x.toLowerCase()]));
  return (
    <fieldset className="set-sign dtl dfw full" id="docFootWeb" data-set-tab="docs">
      <legend>เว็บไซต์ท้ายเอกสาร (บรรทัดล่างสุดทุกหน้า)</legend>
      <label className="chk-row"><input type="checkbox" name="docFootWebOn" checked={on} onChange={(e) => setOn(e.target.checked)} /> แสดงชื่อเว็บไซต์ต่อท้ายข้อมูลการพิมพ์ <span className="dtl-docs">(สีเทา ขนาดเดียวกับ &quot;พิมพ์เมื่อ&quot;)</span></label>
      <div className="field dtl-text">
        <label htmlFor="docFootWebText">รายชื่อเว็บไซต์</label>
        <input id="docFootWebText" name="docFootWeb" maxLength={DOC_FOOT_WEB_MAX} value={text} disabled={!on} onChange={(e) => setText(e.target.value)} />
        <div className="dtl-row">
          <small>{text.length}/{DOC_FOOT_WEB_MAX} ตัวอักษร · หลายเว็บคั่นด้วย &quot; | &quot; · ไม่ต้องใส่ https:// · ปล่อยว่าง = ค่าเดิม</small>
          {text.trim() !== DOC_FOOT_WEB && <button type="button" className="btn btn-outline btn-sm" onClick={() => setText(DOC_FOOT_WEB)} disabled={!on}>ใช้ค่าเดิม</button>}
        </div>
      </div>
      {!on && <input type="hidden" name="docFootWeb" value={text} />}
      <input type="hidden" name="docFootWebHide" value={sites.filter(isHidden).join(" | ")} />
      {sites.length > 0 && (
        <div className="dfw-sites" role="group" aria-label="เลือกเว็บที่จะแสดง">
          <span className="dfw-h">แสดงบนเอกสาร</span>
          {sites.map((x) => (
            <label key={x} className={`dfw-site${isHidden(x) ? " off" : ""}`} data-foot-site={x}>
              <input type="checkbox" checked={!isHidden(x)} disabled={!on} onChange={() => toggle(x)} />
              <span>{x}</span>
              {isHidden(x) && <em>ซ่อนไว้</em>}
            </label>
          ))}
        </div>
      )}
      <div className="dtl-paper" aria-hidden="true">
        <span className="dtl-strip" data-foot-preview dangerouslySetInnerHTML={{ __html: footHtml("QT2612-00010 · พิมพ์เมื่อ 9/12/2026 21:47:46", on ? shown.join(" | ") : "", "หน้า 1 / 1") }} />
      </div>
      <small className="dfw-tip">เว็บที่ซ่อนยังเก็บไว้ในรายชื่อ ติ๊กกลับเพื่อแสดงได้ทุกเมื่อ · ถ้าในข้อความท้ายเอกสารด้านบนมีชื่อเว็บอยู่แล้ว ลบออกจากตรงนั้นได้ จะได้ไม่ซ้ำกัน 2 ที่</small>
    </fieldset>
  );
}
