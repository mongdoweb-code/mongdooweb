"use client";
// ช่องข้อความสไลด์แบบจัดรูปแบบได้ (contentEditable + แถบเครื่องมือ):
// หนา · เอียง · ขีดเส้นใต้ · ขีดฆ่า · ขนาด (em) · สีตัวอักษร · ไฮไลต์ · ขึ้นบรรทัดใหม่ (Enter / Shift+Enter) · ล้างรูปแบบ · ย้อน/ทำซ้ำ
// ผลลัพธ์ = HTML แบบจำกัด (cleanSlideHtmlDom) ส่งขึ้นผ่าน onChange · server ทำความสะอาดซ้ำ (src/lib/slide-html.ts)
import { useEffect, useRef, useState } from "react";
import { SLIDE_SIZES, cleanSlideHtmlDom, slideHtmlLines, slideHtmlText } from "@/lib/slide-text";
import { ColorPopover } from "../../_components/ColorPalette";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (html: string) => void;
  max: number;
  maxLines: number;
  placeholder?: string;
  big?: boolean;
  required?: boolean;
  invalid?: boolean;
  hint?: string;
};

const Ic = {
  undo: <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />,
  redo: <path d="m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" />,
  br: <path d="M20 5v6a4 4 0 0 1-4 4H5m4-4-4 4 4 4" />,
  clear: <><path d="M6 4h12M12 4l-3 16M15 20H5" /><path d="m16 13 5 5m0-5-5 5" /></>,
  color: <path d="m6 18 6-14 6 14M8.5 12.5h7" />,
  mark: <><path d="m9 11-5 5v3h3l5-5" /><path d="m14 4 6 6-7 7-6-6z" /></>,
};
const Svg = ({ d }: { d: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

export function SlideRich({ id, label, value, onChange, max, maxLines, placeholder, big, required, invalid, hint }: Props) {
  const ed = useRef<HTMLDivElement>(null);
  const last = useRef<string>("");
  const range = useRef<Range | null>(null);
  const [state, setState] = useState({ b: false, i: false, u: false, s: false });
  const [pop, setPop] = useState<null | "color" | "mark">(null);
  const [sizeOpen, setSizeOpen] = useState(false);
  const text = slideHtmlText(value);
  const lines = slideHtmlLines(value);

  // ค่าเริ่มต้น / ค่าที่เปลี่ยนจากภายนอก (เช่น คืนค่า) → เขียนลงช่อง (ไม่เขียนทับระหว่างพิมพ์ เคอร์เซอร์จะกระโดด)
  useEffect(() => {
    if (ed.current && value !== last.current) {
      ed.current.innerHTML = value;
      last.current = value;
    }
  }, [value]);

  const emit = () => {
    const el = ed.current;
    if (!el) return;
    // ขนาดตัวอักษร: <font size="7"> ที่ execCommand สร้าง → <span style="font-size:…">
    el.querySelectorAll("font[size]").forEach((f) => {
      const span = document.createElement("span");
      span.style.fontSize = f.getAttribute("data-em") ?? "1em";
      span.innerHTML = f.innerHTML;
      f.replaceWith(span);
    });
    const html = cleanSlideHtmlDom(el.innerHTML, document);
    last.current = html;
    onChange(html);
  };
  const refreshState = () => {
    try {
      setState({ b: document.queryCommandState("bold"), i: document.queryCommandState("italic"), u: document.queryCommandState("underline"), s: document.queryCommandState("strikeThrough") });
    } catch {}
  };
  useEffect(() => {
    const onSel = () => {
      const sel = document.getSelection();
      if (sel && sel.rangeCount && ed.current?.contains(sel.anchorNode)) {
        range.current = sel.getRangeAt(0).cloneRange();
        refreshState();
      }
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  // คืนตำแหน่งที่เลือกไว้ เฉพาะเมื่อโฟกัสหลุดไปที่ป๊อปอัป/ปุ่ม — ถ้ายังพิมพ์อยู่ในช่อง ใช้ตำแหน่งปัจจุบัน (ค่าที่เก็บอาจยังไม่อัปเดต)
  const restore = () => {
    const el = ed.current;
    if (!el) return;
    const cur = document.getSelection();
    if (document.activeElement === el && cur && cur.rangeCount && el.contains(cur.anchorNode)) return;
    el.focus({ preventScroll: true });
    const sel = document.getSelection();
    if (range.current && sel) { sel.removeAllRanges(); sel.addRange(range.current); }
  };
  const cmd = (name: string, arg?: string, css = false) => {
    restore();
    document.execCommand("styleWithCSS", false, css ? "true" : "false");
    document.execCommand(name, false, arg);
    emit();
    refreshState();
  };
  const lineBreak = () => {
    if (slideHtmlLines(last.current) >= maxLines) return;
    restore();
    if (!document.execCommand("insertLineBreak")) document.execCommand("insertHTML", false, "<br>");
    emit();
  };
  const setSize = (em: string) => {
    setSizeOpen(false);
    restore();
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed) return;
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("fontSize", false, "7");
    ed.current?.querySelectorAll('font[size="7"]').forEach((f) => f.setAttribute("data-em", em));
    emit();
  };

  const tb = (key: keyof typeof state, title: string, command: string, glyph: React.ReactNode, kbd: string) => (
    <button type="button" className="sr-tb" aria-pressed={state[key]} aria-label={`${title} (${kbd})`} data-tip={`${title} · ${kbd}`}
      onMouseDown={(e) => e.preventDefault()} onClick={() => cmd(command)} data-sr-cmd={command}>{glyph}</button>
  );

  return (
    <div className={`sr${invalid ? " bad" : ""}`} data-slide-rich={id}>
      <div className="sr-head">
        <label htmlFor={id} onClick={() => ed.current?.focus()}>{label}{required ? " *" : ""}</label>
        <span className={`cnt${text.length > max || lines > maxLines ? " over" : ""}`} data-sr-count>{text.length}/{max}{maxLines > 1 ? ` · ${lines}/${maxLines} บรรทัด` : ""}</span>
      </div>
      <div className="sr-bar" role="toolbar" aria-label={`จัดรูปแบบ ${label}`}>
        {tb("b", "ตัวหนา", "bold", <b>B</b>, "Ctrl+B")}
        {tb("i", "ตัวเอียง", "italic", <i>I</i>, "Ctrl+I")}
        {tb("u", "ขีดเส้นใต้", "underline", <u>U</u>, "Ctrl+U")}
        {tb("s", "ขีดฆ่า", "strikeThrough", <s>S</s>, "Alt+Shift+5")}
        <span className="sr-sep" />
        <span className="sr-pop">
          <button type="button" className="sr-tb sr-wide" aria-haspopup="menu" aria-expanded={sizeOpen} data-tip="ขนาดตัวอักษร (เลือกข้อความก่อน)"
            onMouseDown={(e) => e.preventDefault()} onClick={() => setSizeOpen((v) => !v)} data-sr-size>ขนาด ▾</button>
          {sizeOpen && (
            <span className="sr-menu" role="menu">
              {SLIDE_SIZES.map((sz) => (
                <button key={sz.em} type="button" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={() => setSize(sz.em)} style={{ fontSize: `calc(14px * ${parseFloat(sz.em)})` }} data-sr-em={sz.em}>{sz.label}</button>
              ))}
            </span>
          )}
        </span>
        <span className="sr-pop">
          <button type="button" className="sr-tb" aria-label="สีตัวอักษร" data-tip="สีตัวอักษร (เลือกข้อความก่อน)" onMouseDown={(e) => e.preventDefault()} onClick={() => setPop(pop === "color" ? null : "color")} data-sr-color><Svg d={Ic.color} /></button>
          <ColorPopover open={pop === "color"} onClose={() => setPop(null)} label="สีตัวอักษร" value={null} resetLabel="สีเดิม"
            presets={{ title: "สีที่ใช้บ่อยบนสไลด์", colors: [{ hex: "#FFFFFF", name: "ขาว" }, { hex: "#F26B38", name: "ส้มแบรนด์" }, { hex: "#FFB692", name: "ส้มอ่อน" }, { hex: "#FFD166", name: "เหลืองทอง" }, { hex: "#7DD3FC", name: "ฟ้า" }, { hex: "#86EFAC", name: "เขียวอ่อน" }] }}
            onPick={(h) => { setPop(null); if (h) cmd("foreColor", h, true); else cmd("removeFormat"); }} />
        </span>
        <span className="sr-pop">
          <button type="button" className="sr-tb" aria-label="ไฮไลต์" data-tip="สีพื้นหลังข้อความ (ไฮไลต์)" onMouseDown={(e) => e.preventDefault()} onClick={() => setPop(pop === "mark" ? null : "mark")} data-sr-mark><Svg d={Ic.mark} /></button>
          <ColorPopover open={pop === "mark"} onClose={() => setPop(null)} label="ไฮไลต์" value={null} resetLabel="ไม่มีสี"
            presets={{ title: "ไฮไลต์บนรูปมืด", colors: [{ hex: "#F26B38", name: "ส้มแบรนด์" }, { hex: "#141414", name: "ดำ" }, { hex: "#FFFFFF", name: "ขาว" }, { hex: "#FFD166", name: "เหลืองทอง" }] }}
            onPick={(h) => { setPop(null); cmd("hiliteColor", h ?? "transparent", true); }} />
        </span>
        <span className="sr-sep" />
        <button type="button" className="sr-tb" aria-label="ขึ้นบรรทัดใหม่ (Enter)" data-tip="ขึ้นบรรทัดใหม่ · Enter" disabled={lines >= maxLines} onMouseDown={(e) => e.preventDefault()} onClick={lineBreak} data-sr-br><Svg d={Ic.br} /></button>
        <button type="button" className="sr-tb" aria-label="ล้างรูปแบบ" data-tip="ล้างรูปแบบข้อความที่เลือก" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("removeFormat")} data-sr-clear><Svg d={Ic.clear} /></button>
        <span className="sr-sep" />
        <button type="button" className="sr-tb" aria-label="ย้อนกลับ (Ctrl+Z)" data-tip="ย้อนกลับ · Ctrl+Z" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("undo")}><Svg d={Ic.undo} /></button>
        <button type="button" className="sr-tb" aria-label="ทำซ้ำ (Ctrl+Y)" data-tip="ทำซ้ำ · Ctrl+Y" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("redo")}><Svg d={Ic.redo} /></button>
      </div>
      <div
        ref={ed} id={id} className={`sr-ed${big ? " big" : ""}`} contentEditable suppressContentEditableWarning role="textbox" aria-multiline={maxLines > 1}
        aria-label={label} aria-required={required} aria-invalid={invalid || undefined} data-ph={placeholder}
        onInput={emit} onBlur={emit}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); lineBreak(); return; }
          // Ctrl+B/I/U (ใช้ e.code เพื่อให้ทำงานทั้งแป้นไทย/อังกฤษ) — จัดการเองให้ข้อความที่ได้เป็นแท็กเดียวกับปุ่มบนแถบ
          const k = { KeyB: "bold", KeyI: "italic", KeyU: "underline" }[e.code];
          if ((e.ctrlKey || e.metaKey) && !e.altKey && k) { e.preventDefault(); cmd(k); return; }
          if (e.altKey && e.shiftKey && e.key === "5") { e.preventDefault(); cmd("strikeThrough"); }
        }}
        onPaste={(e) => {
          // วางเป็นข้อความล้วน (ขึ้นบรรทัดตามต้นฉบับ แต่ไม่เกินจำนวนบรรทัดที่กำหนด)
          e.preventDefault();
          const t = e.clipboardData.getData("text/plain").replace(/\r/g, "");
          const parts = t.split("\n");
          parts.forEach((p, k) => {
            if (k > 0 && slideHtmlLines(ed.current ? cleanSlideHtmlDom(ed.current.innerHTML, document) : "") < maxLines) document.execCommand("insertLineBreak");
            else if (k > 0) document.execCommand("insertText", false, " ");
            document.execCommand("insertText", false, p);
          });
          emit();
        }}
      />
      {hint && <small className="sr-hint">{hint}</small>}
    </div>
  );
}
