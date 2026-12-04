"use client";
// ปุ่ม "สอบถาม … ทาง LINE" ในหน้าสินค้า
// - คอมพิวเตอร์ (เมาส์ + จอ ≥ 769px): กดแล้วเปิดป๊อปอัป QR "แอดไลน์ร้าน" ให้สแกนด้วยมือถือ + คัดลอกรหัสสินค้า + ปุ่มเปิด LINE บนคอมพิวเตอร์
// - มือถือ/แท็บเล็ต: เปิดลิงก์ LINE ตามเดิม (สแกน QR บนจอตัวเองไม่ได้)
// href คงเดิม (oaMessage พร้อมชื่อ/รหัสสินค้า) — เปิดในแท็บใหม่ได้ด้วยคลิกกลาง/Ctrl+คลิก
// QR = ลิงก์เพิ่มเพื่อน (สั้น สแกนง่าย) สร้างจากไลบรารี qrcode ฝั่งเซิร์ฟเวอร์ ไม่มีข้อความจากผู้ใช้ปน
import { useEffect, useRef, useState } from "react";

type Props = {
  href: string;
  className?: string;
  children: React.ReactNode;
  qrSvg: string | null;
  lineId: string | null;
  product: { name: string; sku: string; img?: string | null };
  topic: string;
  dataAsk?: boolean;
};

const desktop = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 769px)").matches;

export function LineAskButton({ href, className, children, qrSvg, lineId, product, topic, dataAsk }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!qrSvg || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !desktop()) return;
    e.preventDefault();
    setCopied(false);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };
  const copy = async () => {
    const text = `${topic}\n${product.name}\nรหัสสินค้า: ${product.sku}\n${location.href.split("#")[0]}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <a ref={opener} className={className} href={href} target="_blank" rel="noopener" onClick={onClick} data-line-ask={dataAsk || undefined} aria-haspopup={qrSvg ? "dialog" : undefined}>
        {children}
      </a>
      {/* dialog + showModal() อยู่บนสุด (top layer) เองโดยไม่ต้อง portal */}
      {qrSvg && (
          <dialog
            ref={dlg}
            className="lq-dlg"
            aria-labelledby="lq-title"
            data-line-qr
            onClose={() => open && close()}
            onClick={(e) => e.target === e.currentTarget && close()}
          >
            <div className="lq-box">
              <button type="button" className="lq-x" onClick={close} aria-label="ปิด">
                ×
              </button>
              <div className="lq-head">
                <span className="lq-logo" aria-hidden="true">
                  LINE
                </span>
                <div>
                  <h2 id="lq-title">แอดไลน์ร้าน สอบถามได้ทันที</h2>
                  {lineId && <p className="lq-id">{lineId}</p>}
                </div>
              </div>
              <div className="lq-body">
                <div className="lq-qr" aria-label={`QR Code เพิ่มเพื่อน LINE ${lineId ?? ""}`} role="img">
                  <span className="lq-qr-svg" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  <i className="lq-c tl" />
                  <i className="lq-c tr" />
                  <i className="lq-c bl" />
                  <i className="lq-c br" />
                </div>
                <ol className="lq-steps">
                <li>
                  <span>
                    เปิดกล้องมือถือหรือแอป LINE แล้ว<b>สแกน QR</b>
                  </span>
                </li>
                <li>
                  <span>
                    กด <b>เพิ่มเพื่อน</b> ร้านมองดูเว็บ
                  </span>
                </li>
                <li>
                  <span>
                    ส่ง<b>รหัสสินค้า</b>ให้ร้าน — ตอบเร็วในเวลาทำการ
                  </span>
                </li>
              </ol>
              </div>
              <div className="lq-prod">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {product.img ? <img src={product.img} alt="" width={44} height={44} loading="lazy" decoding="async" /> : <span className="lq-ph" />}
                <div>
                  <small>{topic}</small>
                  <b>{product.name}</b>
                  <span>รหัสสินค้า {product.sku}</span>
                </div>
                <button type="button" className="lq-copy" onClick={copy} data-line-copy>
                  {copied ? "คัดลอกแล้ว ✓" : "คัดลอก"}
                </button>
              </div>
              <a className="lq-open" href={href} target="_blank" rel="noopener" data-line-open>
                เปิด LINE บนคอมพิวเตอร์ พร้อมข้อความ
              </a>
            </div>
          </dialog>
      )}
    </>
  );
}
