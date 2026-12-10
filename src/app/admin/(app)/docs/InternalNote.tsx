"use client";
// โน้ตภายในร้าน = กระดาษโน้ตสีเหลืองติดหมุด บนสุดของแถบขวาในหน้าเอกสาร (แบบ A ที่เจ้าของร้านเลือก)
// อ่านง่าย ตัวใหญ่ · กด "แก้ไข" (หรือคลิกที่ข้อความ) แล้วพิมพ์ได้ทันทีในหน้านี้ ไม่ต้องไปหน้าแก้ไขเอกสาร
// บันทึกด้วย setInternalNote (เก็บประวัติเอกสาร) · ใช้ภายในร้านเท่านั้น ไม่พิมพ์บนเอกสาร ลูกค้าไม่เห็น
import { useEffect, useRef, useState, useTransition } from "react";
import { setInternalNote } from "./actions";
import { notifySave } from "../../_components/save-notify";

const MAX = 2000;

export function InternalNote({ id, note, meta }: { id: string; note: string | null; meta?: string | null }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note ?? "");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const ta = useRef<HTMLTextAreaElement>(null);
  const saved = note ?? "";

  const grow = (el: HTMLTextAreaElement) => { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight + 2, 420)}px`; };
  // เริ่มแก้ = เริ่มจากค่าล่าสุดจากเซิร์ฟเวอร์เสมอ
  const startEdit = () => { setText(saved); setErr(""); setEditing(true); };
  useEffect(() => {
    if (!editing || !ta.current) return;
    const el = ta.current;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    grow(el);
  }, [editing]);

  const cancel = () => { setText(saved); setErr(""); setEditing(false); };
  const save = () =>
    start(async () => {
      const f = new FormData();
      f.set("id", id);
      f.set("note", text);
      const r = await setInternalNote(f);
      notifySave(r.error ? { ok: false, message: r.error } : { ok: true, message: r.ok ?? "บันทึกโน้ตแล้ว" });
      if (r.error) setErr(r.error);
      else { setErr(""); setEditing(false); }
    });

  if (!saved && !editing)
    return (
      <button type="button" className="stnote-add" onClick={startEdit} data-inote-add>
        <span aria-hidden="true">📌</span> เพิ่มโน้ตภายในร้าน
        <small>เตือนตัวเองหรือทีม เช่น “ลูกค้าขอส่งก่อน 10 โมง” — ลูกค้าไม่เห็น</small>
      </button>
    );

  return (
    <section className={`stnote${editing ? " is-edit" : ""}`} data-inote aria-label="โน้ตภายในร้าน">
      <span className="stnote-pin" aria-hidden="true" />
      <header className="stnote-head">
        <b>📌 โน้ตภายในร้าน</b>
        {!editing && <button type="button" className="stnote-edit" onClick={startEdit} data-inote-edit>แก้ไข</button>}
      </header>
      {editing ? (
        <>
          <textarea
            ref={ta} className="stnote-ta" value={text} maxLength={MAX} rows={3} data-inote-input aria-label="โน้ตภายในร้าน"
            placeholder="พิมพ์โน้ต เช่น ลูกค้าขอส่งก่อน 10 โมง · โทรยืนยันก่อนส่ง"
            onChange={(e) => { setText(e.target.value); grow(e.target); }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && (e.key === "Enter" || e.key.toLowerCase() === "s")) { e.preventDefault(); save(); }
              else if (e.key === "Escape") { e.preventDefault(); cancel(); }
            }}
          />
          {err && <p className="stnote-err" role="alert">{err}</p>}
          <div className="stnote-acts">
            <small>{text.length}/{MAX} · Ctrl+Enter บันทึก · Esc ยกเลิก</small>
            <button type="button" className="btn btn-outline btn-sm" onClick={cancel} disabled={pending}>ยกเลิก</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={pending} data-inote-save>{pending ? "กำลังบันทึก…" : text.trim() ? "บันทึกโน้ต" : "ลบโน้ต"}</button>
          </div>
        </>
      ) : (
        <>
          <p className="stnote-text" onDoubleClick={startEdit} data-inote-text>{saved}</p>
          <footer className="stnote-foot">
            <span>ภายในร้านเท่านั้น · ไม่พิมพ์บนเอกสาร</span>
            {meta && <span>{meta}</span>}
          </footer>
        </>
      )}
    </section>
  );
}
