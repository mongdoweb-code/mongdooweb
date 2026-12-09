"use client";
// ชื่อเว็บไซต์ในบรรทัดล่างสุดของเอกสาร (ต่อจาก "เลขที่ · พิมพ์เมื่อ …") — ตัวอย่างขนาดจริงกว้าง A4 ใช้ footHtml + .sh-foot ชุดเดียวกับเอกสารจริง
import { useState } from "react";
import { DOC_FOOT_WEB, DOC_FOOT_WEB_MAX, footHtml } from "@/lib/doc-render";

export function DocFootWebField({ init, on: on0 }: { init: string | null; on: boolean }) {
  const [text, setText] = useState(init ?? DOC_FOOT_WEB);
  const [on, setOn] = useState(on0);
  const shown = text.replace(/\s+/g, " ").trim() || DOC_FOOT_WEB;
  return (
    <fieldset className="set-sign dtl dfw" id="docFootWeb">
      <legend>เว็บไซต์ท้ายเอกสาร (บรรทัดล่างสุดทุกหน้า)</legend>
      <label className="chk-row"><input type="checkbox" name="docFootWebOn" checked={on} onChange={(e) => setOn(e.target.checked)} /> แสดงชื่อเว็บไซต์ต่อท้ายข้อมูลการพิมพ์ <span className="dtl-docs">(สีเทา ขนาดเดียวกับ &quot;พิมพ์เมื่อ&quot;)</span></label>
      <div className="field dtl-text">
        <label htmlFor="docFootWebText">ชื่อเว็บไซต์</label>
        <input id="docFootWebText" name="docFootWeb" maxLength={DOC_FOOT_WEB_MAX} value={text} disabled={!on} onChange={(e) => setText(e.target.value)} />
        <div className="dtl-row">
          <small>{text.length}/{DOC_FOOT_WEB_MAX} ตัวอักษร · หลายเว็บคั่นด้วย &quot; | &quot; · ไม่ต้องใส่ https:// · ปล่อยว่าง = ค่าเดิม</small>
          {text.trim() !== DOC_FOOT_WEB && <button type="button" className="btn btn-outline btn-sm" onClick={() => setText(DOC_FOOT_WEB)} disabled={!on}>ใช้ค่าเดิม</button>}
        </div>
      </div>
      {!on && <input type="hidden" name="docFootWeb" value={text} />}
      <div className="dtl-paper" aria-hidden="true">
        <span className="dtl-strip" data-foot-preview dangerouslySetInnerHTML={{ __html: footHtml("QT2612-00010 · พิมพ์เมื่อ 9/12/2026 21:47:46", on ? shown : "", "หน้า 1 / 1") }} />
      </div>
      <small className="dfw-tip">ถ้าในข้อความท้ายเอกสารด้านบนมีชื่อเว็บอยู่แล้ว ลบออกจากตรงนั้นได้ จะได้ไม่ซ้ำกัน 2 ที่</small>
    </fieldset>
  );
}
