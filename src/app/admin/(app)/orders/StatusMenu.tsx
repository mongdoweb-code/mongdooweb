"use client";
// เมนูเปลี่ยนสถานะคำสั่งซื้อ (แบบช่องเลือกสถานะของ WooCommerce)
// StatusMenu  — ปุ่มในแถวรายการ (variant "icon") หรือป้ายสถานะ ▾ ในหน้ารายละเอียด (variant "pill")
//   ตัวเลือก "direct" = เปลี่ยนทันทีหลังยืนยัน (+ เหตุผล) ผ่าน setOrderStatus · อื่น ๆ = เปิดหน้ารายละเอียดในโหมดที่มีฟอร์มของมัน
// BulkStatus  — แถบเปลี่ยนสถานะหลายรายการที่ติ๊กไว้ (BULK_TARGETS)
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { BULK_TARGETS, STATUS_LABEL, type StatusOption } from "@/lib/order-status";
import type { OrderStatus } from "../../../../../generated/prisma/enums";
import { bulkSetStatus, setOrderStatus } from "../order-actions";
import { notifySave } from "../../_components/save-notify";

const FlowIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h11M4 7l3-3M4 7l3 3" /><path d="M20 17H9m11 0-3-3m3 3-3 3" />
  </svg>
);

type Props = {
  orderNo: string;
  status: OrderStatus;
  /** ป้ายสถานะที่แสดง (เช่น "ยกเลิก · คืนเงินแล้ว") */
  label: string;
  options: StatusOption[];
  /** ลิงก์หน้ารายละเอียดของรายการนี้ (ใส่ &mode=… ต่อท้ายตามตัวเลือก) */
  openHref: string;
  variant?: "icon" | "pill";
};

export function StatusMenu({ orderNo, status, label, options, openHref, variant = "icon" }: Props) {
  const router = useRouter();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<StatusOption | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [pending, start] = useTransition();

  const close = (focus = true) => { setOpen(false); setPick(null); setNote(""); setErr(""); if (focus) btn.current?.focus(); };

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const w = pop.current?.offsetWidth ?? 300, h = pop.current?.offsetHeight ?? 320;
      const left = Math.max(8, Math.min(window.innerWidth - w - 8, variant === "icon" ? r.right - w : r.left));
      const below = r.bottom + 6;
      const top = below + h > window.innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below;
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, pick, variant]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); if (pick) setPick(null); else close(); }
      if (!pick && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const items = [...(pop.current?.querySelectorAll<HTMLElement>("[data-st-opt]") ?? [])];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    const first = pop.current?.querySelector<HTMLElement>(pick ? "textarea,input,[data-st-confirm]" : "[data-st-opt]");
    first?.focus();
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, pick]);

  const choose = (o: StatusOption) => {
    if (o.kind === "direct") { setPick(o); setErr(""); return; }
    const sep = openHref.includes("?") ? "&" : "?";
    close(false);
    router.push(o.kind === "open" ? openHref : `${openHref}${sep}mode=${o.kind}`, { scroll: false });
  };
  const confirm = () => {
    if (!pick) return;
    if (pick.note === "required" && !note.trim()) { setErr("กรุณากรอกเหตุผล"); return; }
    start(async () => {
      const r = await setOrderStatus(orderNo, status, pick.to, note);
      notifySave(r.error ? { ok: false, message: r.error } : { ok: true, message: r.ok });
      if (r.error) { setErr(r.error); return; }
      close(false);
      router.refresh();
    });
  };

  const none = options.length === 0;
  return (
    <>
      {variant === "icon" ? (
        <button
          ref={btn} type="button" className="ra ra-status" data-tip={none ? "ไม่มีสถานะให้เปลี่ยน" : "เปลี่ยนสถานะ"} aria-label={`เปลี่ยนสถานะ ${orderNo} (ตอนนี้ ${label})`}
          aria-haspopup="dialog" aria-expanded={open} disabled={none} onClick={() => (open ? close() : setOpen(true))} data-status-menu={orderNo}
        >
          <FlowIcon />
        </button>
      ) : (
        <button
          ref={btn} type="button" className={`st st-${status} st-pick`} aria-label={`สถานะ: ${label} — กดเพื่อเปลี่ยน`} aria-haspopup="dialog" aria-expanded={open}
          disabled={none} onClick={() => (open ? close() : setOpen(true))} data-status-menu={orderNo}
        >
          {label}{!none && <span aria-hidden="true" className="st-caret">▾</span>}
        </button>
      )}
      {open && (
        <div ref={pop} className="stm" role="dialog" aria-label={`เปลี่ยนสถานะ ${orderNo}`} style={{ top: pos.top, left: pos.left }} data-status-pop>
          <div className="stm-head">
            <span>สถานะตอนนี้</span>
            <b className={`st st-${status}`}>{label}</b>
          </div>
          {!pick ? (
            <ul className="stm-list">
              {options.map((o) => (
                <li key={`${o.to}-${o.kind}`}>
                  <button type="button" className={`stm-opt${o.danger ? " danger" : ""}`} onClick={() => choose(o)} data-st-opt={o.to} data-st-kind={o.kind}>
                    <i className={`stm-dot st-${o.to}`} aria-hidden="true" />
                    <span><b>{o.label}</b><small>{o.hint}</small></span>
                    {o.kind !== "direct" && <em aria-label="เปิดหน้ารายละเอียด">↗</em>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="stm-confirm">
              <p>เปลี่ยน <b>{orderNo}</b> เป็น <b className={`st st-${pick.to}`}>{STATUS_LABEL[pick.to]}</b></p>
              {pick.note && (
                <label className="stm-note">
                  <span>{pick.note === "required" ? "เหตุผล (จำเป็น)" : "หมายเหตุ (ไม่บังคับ)"}</span>
                  <textarea
                    rows={2} maxLength={200} value={note} onChange={(e) => { setNote(e.target.value); setErr(""); }}
                    placeholder={pick.to === "ON_HOLD" ? "เช่น รอสินค้าเข้า 3 วัน / ลูกค้าขอเลื่อนส่ง" : pick.to === "PROCESSING" && status === "SHIPPED" ? "เช่น ใส่เลขพัสดุผิด / พัสดุตีกลับ" : ""}
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) confirm(); }}
                    data-st-note
                  />
                </label>
              )}
              {err && <p className="stm-err" role="alert">{err}</p>}
              <div className="stm-acts">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setPick(null)} disabled={pending}>ย้อนกลับ</button>
                <button type="button" className={`btn btn-sm ${pick.danger ? "btn-danger" : "btn-dark"}`} onClick={confirm} disabled={pending} data-st-confirm>
                  {pending ? "กำลังบันทึก…" : "ยืนยัน"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** เปลี่ยนสถานะรายการที่ติ๊กไว้ (checkbox name="pick" form={formId}) */
export function BulkStatus({ formId, targets }: { formId: string; targets: OrderStatus[] }) {
  const router = useRouter();
  const [n, setN] = useState(0);
  const [to, setTo] = useState<OrderStatus | "">("");
  const [pending, start] = useTransition();
  useEffect(() => {
    const count = () => setN(document.querySelectorAll<HTMLInputElement>(`input[form="${formId}"][name="pick"]:checked`).length);
    const all = document.getElementById(`${formId}-all`) as HTMLInputElement | null;
    const onAll = () => {
      document.querySelectorAll<HTMLInputElement>(`input[form="${formId}"][name="pick"]`).forEach((c) => (c.checked = !!all?.checked));
      count();
    };
    document.addEventListener("change", count);
    all?.addEventListener("change", onAll);
    count();
    return () => { document.removeEventListener("change", count); all?.removeEventListener("change", onAll); };
  }, [formId]);
  const list = BULK_TARGETS.filter((t) => targets.includes(t.to));
  if (!list.length) return null;
  const apply = () => {
    if (!to) return;
    const nos = [...document.querySelectorAll<HTMLInputElement>(`input[form="${formId}"][name="pick"]:checked`)].map((c) => c.value);
    if (!nos.length) return;
    start(async () => {
      const r = await bulkSetStatus(nos, to);
      notifySave(r.error ? { ok: false, message: r.error } : { ok: true, message: r.ok });
      if (!r.error) { setTo(""); router.refresh(); }
    });
  };
  return (
    <div className="bulkbar bulk-st" hidden={!n} data-bulk-status>
      <b>เลือก {n} รายการ</b>
      <label className="sr-only" htmlFor={`${formId}-to`}>เปลี่ยนสถานะเป็น</label>
      <select id={`${formId}-to`} value={to} onChange={(e) => setTo(e.target.value as OrderStatus | "")}>
        <option value="">เปลี่ยนสถานะเป็น…</option>
        {list.map((t) => <option key={t.to} value={t.to}>{t.label}</option>)}
      </select>
      <button type="button" className="btn btn-dark btn-sm" disabled={!to || pending} onClick={apply} data-bulk-apply>{pending ? "กำลังบันทึก…" : "เปลี่ยนสถานะ"}</button>
    </div>
  );
}

/** โฟกัสช่องเมื่อเปิดจากเมนูสถานะ (เช่น เลขพัสดุ) — autoFocus ไม่ทำงานตอนเปลี่ยนหน้าแบบ client */
export function FocusField({ id }: { id: string }) {
  useEffect(() => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.focus({ preventScroll: true });
  }, [id]);
  return null;
}
