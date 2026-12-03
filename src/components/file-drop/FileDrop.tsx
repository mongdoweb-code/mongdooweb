"use client";
// กล่องเลือกไฟล์ตามธีมร้าน (ใช้แทน <input type="file"> แบบเดิมของเบราว์เซอร์ที่ขึ้น "Choose File / No file chosen")
// - input จริงยังอยู่ (ซ่อนแบบเข้าถึงได้) → ฟอร์ม server action / FormData / onChange / setInputFiles ในเทสต์ใช้ได้เหมือนเดิม
// - คลิก/Enter/Space เปิดหน้าต่างเลือกไฟล์ · ลากไฟล์มาวาง (กรองตาม accept, ไม่ multiple = ไฟล์แรก) · ✕ ล้าง (ยิง change ให้ onChange ของหน้าเดิมรู้)
// - แสดงชื่อไฟล์ ขนาด และรูปย่อ (ไฟล์รูป) · ฟอร์มถูก reset (หลังบันทึก) = ล้างรายการเอง
// - สีจากตัวแปรธีม (--c-*) จึงตามธีมกลางวัน/กลางคืนทั้งหลังบ้านและหน้าร้าน
import { useCallback, useEffect, useId, useRef, useState, type InputHTMLAttributes, type Ref } from "react";
import "./file-drop.css";

type Picked = { name: string; size: number; url: string | null };

export type FileDropProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> & {
  ref?: Ref<HTMLInputElement>;
  /** ข้อความใต้ปุ่ม (ไม่ใส่ = สรุปจาก accept เช่น "PNG, WEBP") */
  hint?: string;
  /** ข้อความหัว (ไม่ใส่ = "เลือกไฟล์" / "เลือกรูป") */
  label?: string;
  /** ไม่แสดงรูปย่อ */
  noThumb?: boolean;
  /** กล่องเตี้ย (แถวเดียว) */
  compact?: boolean;
  /** ขอบแดงเมื่อช่องนี้ผิด */
  invalid?: boolean;
  /** หน้านั้นแสดงตัวอย่าง/รายการไฟล์เอง (และล้างค่า input เอง) → ไม่แสดงรายการซ้ำ */
  noList?: boolean;
};

const TYPE_LABEL: [RegExp, string][] = [
  [/^image\/jpe?g$|^\.jpe?g$/i, "JPG"], [/^image\/png$|^\.png$/i, "PNG"], [/^image\/webp$|^\.webp$/i, "WEBP"], [/^image\/gif$|^\.gif$/i, "GIF"],
  [/svg/i, "SVG"], [/pdf/i, "PDF"], [/csv|^text\/plain$/i, "CSV"], [/^video\/mp4$|^\.mp4$/i, "MP4"], [/^image\/\*$/i, "รูปภาพ"], [/^video\/\*$/i, "วิดีโอ"],
];
export function acceptLabel(accept?: string) {
  if (!accept) return "";
  const out: string[] = [];
  for (const a of accept.split(",").map((s) => s.trim()).filter(Boolean)) {
    const hit = TYPE_LABEL.find(([re]) => re.test(a))?.[1];
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.join(", ");
}
/** ไฟล์ตรงกับ accept ไหม (ตามนามสกุลหรือชนิด, รองรับ image/*) */
export function acceptOk(file: { name: string; type: string }, accept?: string) {
  if (!accept) return true;
  const name = file.name.toLowerCase(), type = (file.type || "").toLowerCase();
  return accept.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).some((a) =>
    a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a,
  );
}
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function FileDrop({ ref, hint, label, noThumb, compact, invalid: invalid0, noList, className, id: id0, accept, multiple, disabled, onChange, ...rest }: FileDropProps) {
  const auto = useId();
  const id = id0 ?? `fd${auto.replace(/[^a-zA-Z0-9]/g, "")}`;
  const input = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<Picked[]>([]);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState("");
  const invalid = !!invalid0 || rest["aria-invalid"] === true || rest["aria-invalid"] === "true";
  const isImg = /image/.test(accept ?? "") && !/pdf|csv|video/.test(accept ?? "");

  const setRef = useCallback((el: HTMLInputElement | null) => {
    input.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) (ref as { current: HTMLInputElement | null }).current = el;
  }, [ref]);

  const read = useCallback(() => {
    if (noList) return;
    const list = Array.from(input.current?.files ?? []);
    setFiles((old) => {
      old.forEach((f) => f.url && URL.revokeObjectURL(f.url));
      return list.map((f) => ({ name: f.name, size: f.size, url: !noThumb && /^image\//.test(f.type) ? URL.createObjectURL(f) : null }));
    });
  }, [noThumb, noList]);

  // ฟอร์มถูก reset (React ล้างช่องหลัง server action สำเร็จ) → ล้างรายการ
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onReset = () => setTimeout(read, 0);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [read]);
  useEffect(() => () => setFiles((old) => (old.forEach((f) => f.url && URL.revokeObjectURL(f.url)), [])), []);

  const put = (list: File[]) => {
    const el = input.current;
    if (!el) return;
    const ok = list.filter((f) => acceptOk(f, accept));
    if (!ok.length) { setErr(`ไฟล์ชนิดนี้ใช้ไม่ได้${acceptLabel(accept) ? ` — รองรับ ${acceptLabel(accept)}` : ""}`); return; }
    setErr(ok.length < list.length ? `ข้ามไฟล์ที่ชนิดไม่ตรง ${list.length - ok.length} ไฟล์` : "");
    const dt = new DataTransfer();
    (multiple ? ok : ok.slice(0, 1)).forEach((f) => dt.items.add(f));
    el.files = dt.files;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const clear = () => {
    const el = input.current;
    if (!el) return;
    el.value = "";
    setErr("");
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.focus();
  };

  const n = files.length;
  const kind = isImg ? "รูป" : "ไฟล์";
  const head = label ?? (n ? (multiple ? `เลือกแล้ว ${n} ${kind}` : `เปลี่ยน${kind}`) : multiple ? `เลือก${kind} (ได้หลาย${kind})` : `เลือก${kind}`);
  const sub = hint ?? [acceptLabel(accept), "คลิกหรือลากมาวาง"].filter(Boolean).join(" · ");
  return (
    <div
      className={`fd${compact ? " fd-compact" : ""}${over ? " is-over" : ""}${n ? " has-file" : ""}${invalid || err ? " is-bad" : ""}${disabled ? " is-off" : ""}${className ? ` ${className}` : ""}`}
      data-file-drop
      onDragOver={(e) => { if (disabled || !e.dataTransfer.types.includes("Files")) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { if (disabled) return; e.preventDefault(); setOver(false); put(Array.from(e.dataTransfer.files)); }}
    >
      <input
        {...rest}
        ref={setRef}
        id={id}
        type="file"
        className="fd-input"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(e) => { read(); if (!e.target.files?.length) setErr(""); onChange?.(e); }}
      />
      <label htmlFor={id} className="fd-zone">
        <span className="fd-ic" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
        </span>
        <span className="fd-txt">
          <b className="fd-btn">{head}</b>
          <small className="fd-sub">{sub}</small>
        </span>
      </label>
      {n > 0 && (
        <ul className="fd-list" aria-label={`${kind}ที่เลือก`}>
          {files.slice(0, 12).map((f, i) => (
            <li key={`${f.name}-${i}`} className="fd-item" data-file-name={f.name}>
              {f.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- รูปตัวอย่างจากเครื่องผู้ใช้ (blob:)
                <img src={f.url} alt="" className="fd-thumb" />
              ) : (
                <span className="fd-doc" aria-hidden="true">{(f.name.split(".").pop() ?? "").slice(0, 4).toUpperCase()}</span>
              )}
              <span className="fd-name" title={f.name}>{f.name}</span>
              <span className="fd-size">{fmtSize(f.size)}</span>
            </li>
          ))}
          {n > 12 && <li className="fd-more">+ อีก {n - 12} {kind}</li>}
          <li className="fd-clear-row">
            <button type="button" className="fd-clear" onClick={clear} disabled={disabled} data-file-clear>✕ ล้างที่เลือก</button>
          </li>
        </ul>
      )}
      {err && <small className="fd-err" role="alert">{err}</small>}
    </div>
  );
}
