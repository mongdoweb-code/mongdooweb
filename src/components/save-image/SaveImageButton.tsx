"use client";
// ปุ่ม "บันทึกไฟล์ภาพ" ของหน้าพิมพ์เอกสาร — แปลงแต่ละหน้า (A4/ใบปะหน้า) เป็นรูปในเครื่องของผู้ใช้เอง (ไม่ส่งข้อมูลออกนอกเบราว์เซอร์)
// ปุ่มหลัก = PNG คมชัด (หน้าละ 1 ไฟล์ ชื่อ = เลขที่เอกสาร) · เมนู ▾ = JPG ไฟล์เล็ก / คัดลอกรูป / แชร์ (มือถือ)
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import "./save-image.css";

/** หน้าของเอกสารบนหน้าพิมพ์ (ไม่รวมแผ่นวัดขนาดที่ซ่อนอยู่ #docMeasure) */
export const PAGE_SELECTOR =
  ":is(.pp-sheets, .pv-sheets) :is(.sheet, .osheet, .lsheet, .label, .dsp-sheet):not(.lsheet .label)";

type Fmt = "png" | "jpg";
/** ชื่อไฟล์ปลอดภัยทุกระบบ = ตัวอักษรอังกฤษ/ตัวเลขเท่านั้น (เลขที่เอกสารเป็นภาษาอังกฤษอยู่แล้ว)
 *  — Chrome บางเครื่อง (Linux/ภาษาระบบไม่ใช่ UTF-8) ทิ้งชื่อภาษาไทยแล้วตั้งเป็น "download" */
export const safeFileName = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 100) || "document";
/** ชื่อไฟล์ของหน้าที่ i (เริ่ม 0) — มีหน้าเดียวไม่ต่อท้ายเลขหน้า */
export const pageFileName = (base: string, i: number, n: number, fmt: Fmt) =>
  `${safeFileName(base)}${n > 1 ? `-p${i + 1}` : ""}.${fmt}`;

const BLANK =
  "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

function pages(selector: string) {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(
    (el) =>
      !el.closest("#docMeasure") && el.offsetWidth > 0 && el.offsetHeight > 0,
  );
}

/** html-to-image คัดลอกความกว้างจริง (ทศนิยม) ของทุกกล่องไปไว้ในรูป — ข้อความที่พอดีบรรทัดพอดีอาจปัดเศษแล้วตกบรรทัดซ้อนกัน
 *  จึงล็อก "บรรทัดเดียว" ชั่วคราวเฉพาะสิ่งที่บนจอเป็นบรรทัดเดียวอยู่แล้ว (หน้าตาบนจอไม่เปลี่ยน) แล้วคืนค่าเดิมหลังถ่ายรูป */
function lockLines(root: HTMLElement) {
  const undo: (() => void)[] = [];
  const set = (el: HTMLElement, prop: string, val: string) => {
    const old = el.style.getPropertyValue(prop),
      pri = el.style.getPropertyPriority(prop);
    el.style.setProperty(prop, val, "important");
    undo.push(() =>
      old
        ? el.style.setProperty(prop, old, pri)
        : el.style.removeProperty(prop),
    );
  };
  for (const el of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
    if (!(el instanceof HTMLElement) || !el.offsetParent) continue;
    const cs = getComputedStyle(el);
    // flex ที่ตัดบรรทัดได้ แต่บนจอทุกชิ้นอยู่บรรทัดเดียว (แนวตั้งซ้อนกัน) → ห้ามตัดบรรทัดในรูป
    if (cs.display.includes("flex") && cs.flexWrap === "wrap") {
      const rs = [...el.children].filter((k): k is HTMLElement => k instanceof HTMLElement && k.offsetParent !== null).map((k) => k.getBoundingClientRect());
      if (rs.length > 1 && rs.every((r) => r.top < rs[0].bottom - 1 && r.bottom > rs[0].top + 1)) set(el, "flex-wrap", "nowrap");
    }
    // flex แบบ align-items: baseline วาดผิดตำแหน่งในรูป (SVG foreignObject) → ชิดบนแล้วเลื่อนลูกแต่ละตัวกลับที่เดิมแบบพิกเซล
    if (cs.display.includes("flex") && cs.alignItems.includes("baseline")) {
      const kids = [...el.children].filter((k): k is HTMLElement => k instanceof HTMLElement && k.offsetParent !== null && getComputedStyle(k).position === "static");
      const before = kids.map((k) => k.getBoundingClientRect().top);
      set(el, "height", cs.height);
      set(el, "align-items", "flex-start");
      kids.forEach((k, i) => {
        const dy = before[i] - k.getBoundingClientRect().top;
        if (Math.abs(dy) > 0.01) {
          set(k, "position", "relative");
          set(k, "top", `${dy}px`);
        }
      });
    }
    if (cs.whiteSpace === "nowrap" || cs.whiteSpace === "pre") continue;
    const hasText = [...el.childNodes].some(
      (n) => n.nodeType === 3 && n.textContent!.trim(),
    );
    if (!hasText) continue;
    const fs = parseFloat(cs.fontSize) || 12,
      lh = parseFloat(cs.lineHeight) || fs * 1.6;
    const r = document.createRange();
    r.selectNodeContents(el);
    const tops = new Set(
      [...r.getClientRects()]
        .filter((x) => x.width > 0)
        .map((x) => Math.round(x.bottom / (lh * 0.6))),
    );
    if (
      tops.size <= 1 &&
      el.getBoundingClientRect().height <
        lh * 1.6 + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
    )
      set(el, "white-space", "nowrap");
  }
  return () => undo.reverse().forEach((f) => f());
}

async function renderPages(
  selector: string,
  onStep: (i: number, n: number) => void,
) {
  const { toCanvas, getFontEmbedCSS } = await import("html-to-image");
  const els = pages(selector);
  if (!els.length) throw new Error("ไม่พบหน้าเอกสาร");
  await document.fonts?.ready;
  const fontEmbedCSS = await getFontEmbedCSS(els[0]).catch(() => undefined);
  const out: HTMLCanvasElement[] = [];
  for (let i = 0; i < els.length; i++) {
    onStep(i + 1, els.length);
    const el = els[i];
    // ขนาดจริงของแผ่น (offset ไม่นับ transform ของหน้าตัวอย่างที่ย่อไว้) · ~2× = คมพอพิมพ์ซ้ำ/ซูมอ่าน
    const w = el.offsetWidth,
      h = el.offsetHeight;
    const unlock = lockLines(el);
    // si-cap = ภาพไม่มีสี/เส้นลิงก์รายการสินค้า (หน้าตาเหมือนพิมพ์)
    el.classList.add("si-cap");
    try {
      out.push(
        await toCanvas(el, {
          width: w,
          height: h,
          pixelRatio: Math.max(2, Math.min(3, window.devicePixelRatio || 1)),
          backgroundColor: "#ffffff",
          fontEmbedCSS,
          imagePlaceholder: BLANK,
          cacheBust: false,
          style: {
            transform: "none",
            margin: "0",
            boxShadow: "none",
            outline: "none",
          },
        }),
      );
    } finally {
      el.classList.remove("si-cap");
      unlock();
    }
  }
  return out;
}

const blobOf = (c: HTMLCanvasElement, fmt: Fmt) =>
  new Promise<Blob>((ok, bad) =>
    c.toBlob(
      (b) => (b ? ok(b) : bad(new Error("สร้างไฟล์ไม่สำเร็จ"))),
      fmt === "jpg" ? "image/jpeg" : "image/png",
      0.9,
    ),
  );

/** รวมทุกหน้าเป็นรูปเดียว (เรียงลงล่าง เว้นช่อง) สำหรับคัดลอก — คลิปบอร์ดเก็บได้ทีละรูป */
function stack(cs: HTMLCanvasElement[]) {
  if (cs.length === 1) return cs[0];
  const gap = 24,
    w = Math.max(...cs.map((c) => c.width)),
    h = cs.reduce((s, c) => s + c.height, 0) + gap * (cs.length - 1);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const g = out.getContext("2d")!;
  g.fillStyle = "#e5e7eb";
  g.fillRect(0, 0, w, h);
  let y = 0;
  for (const c of cs) {
    g.drawImage(c, 0, y);
    y += c.height + gap;
  }
  return out;
}

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** ความสามารถของเบราว์เซอร์: c = คัดลอกรูปได้ · s = แชร์ไฟล์ได้ (มือถือ) — คำนวณครั้งเดียว */
let capsCache: string | null = null;
function browserCaps() {
  if (capsCache !== null) return capsCache;
  let c = "";
  if (
    typeof ClipboardItem !== "undefined" &&
    typeof navigator.clipboard?.write === "function"
  )
    c += "c";
  try {
    if (
      navigator.canShare?.({
        files: [
          new File([new Blob(["x"], { type: "image/png" })], "a.png", {
            type: "image/png",
          }),
        ],
      })
    )
      c += "s";
  } catch {}
  return (capsCache = c);
}
const noSub = () => () => {};

type Props = {
  /** ชื่อไฟล์ (ไม่มีนามสกุล) เช่น เลขที่เอกสาร */
  fileName: string;
  selector?: string;
  disabled?: boolean;
  /** class ของปุ่ม (ให้เข้ากับแถบเครื่องมือของแต่ละหน้า) */
  className?: string;
  /** เรียกหลังบันทึก/คัดลอก/แชร์สำเร็จ เช่น บันทึกประวัติการออกเอกสาร */
  onDone?: (how: "png" | "jpg" | "copy" | "share") => void;
};

export function SaveImageButton({
  fileName,
  selector = PAGE_SELECTOR,
  disabled,
  className = "btn btn-outline btn-sm",
  onDone,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const caps = useSyncExternalStore(noSub, browserCaps, () => "");
  const canCopy = caps.includes("c"),
    canShare = caps.includes("s");
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.ok ? 4000 : 8000);
    return () => clearTimeout(t);
  }, [msg]);

  async function run(how: "png" | "jpg" | "copy" | "share") {
    setOpen(false);
    setMsg(null);
    setBusy("กำลังสร้างรูป…");
    try {
      // คัดลอก: ต้องเรียก clipboard.write ภายใน user gesture — ส่ง Promise ให้ ClipboardItem (Safari)
      if (how === "copy") {
        const p = renderPages(selector, (i, n) =>
          setBusy(n > 1 ? `กำลังสร้างรูป ${i}/${n}…` : "กำลังสร้างรูป…"),
        ).then((cs) => blobOf(stack(cs), "png"));
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": p }),
        ]);
        const n = pages(selector).length;
        setMsg({
          ok: true,
          text:
            n > 1
              ? `คัดลอกรูปแล้ว (${n} หน้าต่อกัน) — วางในแชตได้เลย`
              : "คัดลอกรูปแล้ว — วางในแชตได้เลย",
        });
        onDone?.(how);
        return;
      }
      const cs = await renderPages(selector, (i, n) =>
        setBusy(n > 1 ? `กำลังสร้างรูป ${i}/${n}…` : "กำลังสร้างรูป…"),
      );
      const fmt: Fmt = how === "png" ? "png" : "jpg";
      const files = await Promise.all(
        cs.map(
          async (c, i) =>
            new File(
              [await blobOf(c, fmt)],
              pageFileName(fileName, i, cs.length, fmt),
              { type: fmt === "jpg" ? "image/jpeg" : "image/png" },
            ),
        ),
      );
      if (how === "share") {
        try {
          await navigator.share({ files, title: fileName });
        } catch (e) {
          if ((e as Error)?.name === "AbortError") {
            setMsg(null);
            return;
          }
          throw e;
        }
        setMsg({ ok: true, text: "ส่งต่อแล้ว" });
        onDone?.(how);
        return;
      }
      for (let i = 0; i < files.length; i++) {
        download(files[i], files[i].name);
        // หลายหน้า: เว้นจังหวะให้เบราว์เซอร์รับทีละไฟล์
        if (i < files.length - 1) await new Promise((r) => setTimeout(r, 350));
      }
      setMsg({
        ok: true,
        text:
          files.length > 1
            ? `บันทึก ${files.length} ไฟล์แล้ว (${files.map((f) => f.name).join(", ")})`
            : `บันทึก ${files[0].name} แล้ว`,
      });
      onDone?.(how);
    } catch (e) {
      setMsg({
        ok: false,
        text: `บันทึกรูปไม่สำเร็จ: ${(e as Error)?.message || "ลองใหม่อีกครั้ง"} — ใช้ “พิมพ์ / บันทึก PDF” แทนได้`,
      });
    } finally {
      setBusy(null);
    }
  }

  const off = disabled || !!busy;
  return (
    <div className="si-wrap" ref={wrap} data-save-image>
      <div className="si-split">
        <button
          type="button"
          className={`${className} si-main`}
          onClick={() => run("png")}
          disabled={off}
          aria-busy={!!busy || undefined}
          data-save-image-btn
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="si-ic">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="9" cy="10" r="1.8" />
            <path d="m21 16-5-5-9 9" />
          </svg>
          {busy ?? "บันทึกไฟล์ภาพ"}
        </button>
        <button
          type="button"
          className={`${className} si-more`}
          onClick={() => setOpen((o) => !o)}
          disabled={off}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="ตัวเลือกการบันทึกรูป"
          data-save-image-more
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="si-chev">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
      {open && (
        <div className="si-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => run("png")}
            data-si="png"
          >
            <b>PNG คมชัด</b>
            <small>เหมาะสำหรับพิมพ์ซ้ำ · ตัวหนังสือชัด</small>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => run("jpg")}
            data-si="jpg"
          >
            <b>JPG ไฟล์เล็ก</b>
            <small>ส่งทาง LINE / อีเมล ได้เร็ว</small>
          </button>
          {canCopy && (
            <button
              type="button"
              role="menuitem"
              onClick={() => run("copy")}
              data-si="copy"
            >
              <b>คัดลอกรูปภาพ</b>
              <small>แล้ววาง (Ctrl+V) ในแชตได้ทันที</small>
            </button>
          )}
          {canShare && (
            <button
              type="button"
              role="menuitem"
              onClick={() => run("share")}
              data-si="share"
            >
              <b>แชร์…</b>
              <small>ส่งเข้า LINE หรือแอปอื่นในมือถือ</small>
            </button>
          )}
        </div>
      )}
      {msg && (
        <span
          className={`si-msg ${msg.ok ? "ok" : "bad"}`}
          role={msg.ok ? "status" : "alert"}
          data-save-image-msg
        >
          {msg.text}
        </span>
      )}
    </div>
  );
}
