"use client";
// รูปแบบกล่อง "ช่องทางชำระเงิน" บนใบแจ้งหนี้/ใบเสนอราคา (A กะทัดรัด · B บัญชีวางคู่กัน · C มินิมอล)
// ตัวอย่างใช้ HTML/CSS ชุดเดียวกับเอกสารจริง (invoicePayBoxHtml + .sh-pay ใน admin.css) ขนาดจริงตามกล่องบน A4
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { promptPayPayload } from "@/lib/doc-calc";
import { PAY_BOX_STYLES, invoicePayBoxHtml, isPayBoxStyle, type PayBoxStyle, type ShopHead } from "@/lib/doc-render";

const STYLES = Object.keys(PAY_BOX_STYLES) as PayBoxStyle[];
/** ยอดตัวอย่าง 10,550.00 บาท */
const SAMPLE_SATANG = 1_055_000;

/** banks/ppId มาจากช่องที่กำลังแก้ในฟอร์ม — ตัวอย่างเปลี่ยนตามทันที (QR สูตรเดียวกับใบแจ้งหนี้ ยอดตัวอย่าง) */
export function PayBoxStyleField({ style: style0, ppId, promptpayName, banks }: { style: string; ppId: string; promptpayName: string; banks: ShopHead["banks"] }) {
  const [style, setStyle] = useState<PayBoxStyle>(isPayBoxStyle(style0) ? style0 : "A");
  const [qr, setQr] = useState<string | null>(null);
  const digits = ppId.replace(/\D/g, "");
  const valid = [10, 13, 15].includes(digits.length);
  useEffect(() => {
    let live = true;
    if (valid) QRCode.toDataURL(promptPayPayload(digits, SAMPLE_SATANG), { errorCorrectionLevel: "M", margin: 1, width: 300 }).then((src) => live && setQr(src));
    return () => {
      live = false;
    };
  }, [digits, valid]);
  return (
    <fieldset className="set-sign pbs full" id="payBoxStyle" data-set-tab="docs">
      <legend>กล่องช่องทางชำระเงิน (ใบแจ้งหนี้ · ใบเสนอราคา)</legend>
      <input type="hidden" name="payBoxStyle" value={style} />
      <p className="pbs-h">รูปแบบกล่อง <small>คลิกเพื่อเลือก · ตัวอย่างขนาดจริงบน A4 จากบัญชีธนาคารและพร้อมเพย์ที่กรอกไว้ด้านบน (ยอดตัวอย่าง) · โลโก้ธนาคารแสดงตามธนาคารที่เลือก</small></p>
      <div className="pbs-grid" role="radiogroup" aria-label="รูปแบบกล่องช่องทางชำระเงิน">
        {STYLES.map((k) => (
          <label key={k} className={`pbs-opt${style === k ? " on" : ""}`} data-pay-style-opt={k}>
            <input type="radio" name="pbsStyle" value={k} checked={style === k} onChange={() => setStyle(k)} />
            <span className="pbs-name">
              <b>{k} · {PAY_BOX_STYLES[k].label}</b>
              <small>{PAY_BOX_STYLES[k].desc}</small>
            </span>
            <span className="pbs-paper" aria-hidden="true" dangerouslySetInnerHTML={{ __html: invoicePayBoxHtml({ style: k, qr: valid ? qr : null, promptpayName, outstanding: SAMPLE_SATANG, banks }) }} />
          </label>
        ))}
      </div>
      {!banks.length && <small className="dtl-warn">ยังไม่มีบัญชีธนาคาร — เพิ่มได้ที่ส่วน &quot;การชำระเงิน&quot; ด้านบน</small>}
      <small>ใช้กับเอกสารทุกใบทันที (รวมเอกสารเก่าเมื่อเปิดดู/พิมพ์ใหม่) · ซ่อนกล่องเฉพาะบางใบได้ที่หน้าใบแจ้งหนี้ (&quot;ข้อมูลการชำระเงินบนเอกสาร&quot;)</small>
    </fieldset>
  );
}
