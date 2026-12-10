"use client";
// ฟอร์มตั้งค่าร้าน — บัญชีรับโอนและขั้นค่าส่งเพิ่ม/ลบได้, บันทึกด้วย server action
import { useState } from "react";
import { DocFootWebField } from "./DocFootWebField";
import { DocTaglineField } from "./DocTaglineField";
import { PayBoxStyleField } from "./PayBoxStyleField";
import { WatermarkField } from "./WatermarkField";
import type { Watermark } from "@/lib/watermark";
import { useFormAction } from "../../_components/useFormAction";
import { saveSettings, type FormState } from "./actions";
import { PromptPayPreview } from "./PromptPayPreview";
import "./settings.css";
import { BADGE_LAYOUTS, BADGE_OPACITY_DEFAULT, BADGE_OPACITY_MAX, BADGE_OPACITY_MIN, type BadgeLayout } from "@/lib/badges";
import { SHIP_LINE_IMG, type ShipImgMode } from "@/lib/doc-ship-img";

export type SettingsValues = {
  legalName: string; phone: string; email: string; lineId: string; lineOaUrl: string; website: string; addressText: string;
  businessHours: string; facebookUrl: string; youtubeUrl: string; tiktokUrl: string;
  bankAccounts: { bank: string; account: string; holder: string }[];
  promptpayId: string; promptpayName: string;
  tiers: { min: string; fee: string }[]; expressEnabled: boolean; expressExtra: string;
  slipCheckWithin: string; newOrderSound: boolean;
  taxId: string; branch: string; vatEnabled: boolean; vatMode: string;
  prefixQuote: string; prefixInvoice: string; prefixReceipt: string; prefixCredit: string; prefixDelivery: string; dateEra: string;
  quoteValidDays: number; invoiceDueDays: number; termsQuote: string; termsInvoice: string; termsReceipt: string; showSignature: boolean;
  logoUrl: string | null;
  signatureUrl: string | null; stampUrl: string | null; shipImgMode: ShipImgMode; shipImgUrl: string | null; signerName: string; signerTitle: string; quotePayInfo: boolean; quoteOnlineQr: boolean; docTagline: string | null; docTaglineOn: boolean; docTaglineStyle: string; docFootWeb: string | null; docFootWebOn: boolean; docFootWebHide: string | null; payBoxStyle: string; watermark: Watermark; watermarkUrl: string | null;
  announcementEnabled: boolean; announcementText: string; announcementHref: string;
  datasheetStyle: string; datasheetCompare: boolean; cardBadgeStyle: string; cardBadgeLayout: string; cardBadgeOpacity: number;
  ga4Id: string; metaPixelId: string;
  autoCancelDays: number; lowStockThreshold: number; lineLowStock: boolean; lineDailySummary: boolean;
};

const bahtNum = (v: string) => Number(String(v).replace(/[,\s]/g, ""));
const fmt = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });

export function SettingsForm({ v, banks }: { v: SettingsValues; banks: Record<string, string> }) {
  const [state, onSubmit] = useFormAction<FormState>(saveSettings, {});
  const [accounts, setAccounts] = useState(v.bankAccounts.length ? v.bankAccounts : [{ bank: "KBANK", account: "", holder: "" }]);
  const [bStyle, setBStyle] = useState(["A", "B", "C"].includes(v.cardBadgeStyle) ? v.cardBadgeStyle : "A");
  const [bLayout, setBLayout] = useState<string>(v.cardBadgeLayout || "1");
  const [bOpacity, setBOpacity] = useState(v.cardBadgeOpacity || BADGE_OPACITY_DEFAULT);
  const [tiers, setTiers] = useState(v.tiers.length ? v.tiers : [{ min: "0", fee: "0" }]);
  const [express, setExpress] = useState(v.expressEnabled);
  const [vat, setVat] = useState(v.vatEnabled);
  const [logoPreview, setLogoPreview] = useState<string | null>(v.logoUrl);
  const [sigPreview, setSigPreview] = useState<string | null>(v.signatureUrl);
  const [stampPreview, setStampPreview] = useState<string | null>(v.stampUrl);
  const [shipMode, setShipMode] = useState<ShipImgMode>(v.shipImgMode);
  const [shipPreview, setShipPreview] = useState<string | null>(v.shipImgUrl);
  const [pp, setPp] = useState(v.promptpayId);
  const [annOn, setAnnOn] = useState(v.announcementEnabled);
  const [annText, setAnnText] = useState(v.announcementText);
  const bad = (k: string) => (state.fields?.includes(k) ? { style: { borderColor: "var(--c-err)" } } : {});
  const sortedTiers = [...tiers].sort((a, b) => bahtNum(a.min) - bahtNum(b.min));

  return (
    <form onSubmit={onSubmit} id="settingsMain">
      <input type="hidden" name="bankAccounts" value={JSON.stringify(accounts)} />
      <input type="hidden" name="shippingTiers" value={JSON.stringify(tiers)} />
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      {state.ok && <div className="login-info" role="status">{state.ok}</div>}

      <div className="set-grid">
        <div className="box" id="shopInfo" data-set-tab="shop">
          <h3>ข้อมูลร้าน (แสดงท้ายเว็บ ใบปะหน้า และหัวเอกสาร)</h3>
          <div className="field"><label htmlFor="legalName">ชื่อร้าน / ชื่อบริษัท</label><input id="legalName" name="legalName" defaultValue={v.legalName} required maxLength={120} {...bad("legalName")} /></div>
          <div className="two">
            <div className="field"><label htmlFor="phone">เบอร์โทร</label><input id="phone" name="phone" defaultValue={v.phone} required inputMode="tel" maxLength={40} {...bad("phone")} /></div>
            <div className="field"><label htmlFor="email">อีเมล</label><input id="email" name="email" type="email" defaultValue={v.email} maxLength={120} {...bad("email")} /></div>
          </div>
          <div className="field"><label htmlFor="addressText">ที่อยู่ร้าน</label><textarea id="addressText" name="addressText" defaultValue={v.addressText} required maxLength={300} rows={2} {...bad("addressText")} /></div>
          <div className="field"><label htmlFor="businessHours">เวลาทำการ</label><input id="businessHours" name="businessHours" defaultValue={v.businessHours} maxLength={120} placeholder="เช่น จ.–ส. 09:00–18:00" /></div>
          <div className="field"><label htmlFor="website">เว็บไซต์</label><input id="website" name="website" defaultValue={v.website} placeholder="https://..." {...bad("website")} /></div>
        </div>

        <div className="box" id="social" data-set-tab="shop">
          <h3>LINE และโซเชียล</h3>
          <div className="two">
            <div className="field"><label htmlFor="lineId">LINE ID</label><input id="lineId" name="lineId" defaultValue={v.lineId} placeholder="@mongdoweb" maxLength={60} /></div>
            <div className="field"><label htmlFor="lineOaUrl">ลิงก์ LINE OA</label><input id="lineOaUrl" name="lineOaUrl" defaultValue={v.lineOaUrl} placeholder="https://line.me/ti/p/~@..." {...bad("lineOaUrl")} /></div>
          </div>
          <div className="field"><label htmlFor="facebookUrl">Facebook</label><input id="facebookUrl" name="facebookUrl" defaultValue={v.facebookUrl} placeholder="https://facebook.com/... (เว้นว่าง = ไม่แสดง)" {...bad("facebookUrl")} /></div>
          <div className="field"><label htmlFor="youtubeUrl">YouTube</label><input id="youtubeUrl" name="youtubeUrl" defaultValue={v.youtubeUrl} placeholder="เว้นว่าง = ไม่แสดง" {...bad("youtubeUrl")} /></div>
          <div className="field"><label htmlFor="tiktokUrl">TikTok</label><input id="tiktokUrl" name="tiktokUrl" defaultValue={v.tiktokUrl} placeholder="เว้นว่าง = ไม่แสดง" {...bad("tiktokUrl")} /></div>
        </div>

        <div className="box" id="bankBox" data-set-tab="pay">
          <h3>บัญชีรับโอน</h3>
          {accounts.map((a, i) => (
            <div key={i} className="bank-edit" {...bad("bankAccounts")}>
              <div className="two">
                <div className="field">
                  <label htmlFor={`bk-${i}`}>ธนาคาร</label>
                  <select id={`bk-${i}`} value={a.bank} onChange={(e) => setAccounts(accounts.map((x, k) => (k === i ? { ...x, bank: e.target.value } : x)))}>
                    {Object.entries(banks).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor={`ac-${i}`}>เลขที่บัญชี</label>
                  <input id={`ac-${i}`} value={a.account} inputMode="numeric" onChange={(e) => setAccounts(accounts.map((x, k) => (k === i ? { ...x, account: e.target.value } : x)))} />
                </div>
              </div>
              <div className="field">
                <label htmlFor={`ho-${i}`}>ชื่อบัญชี (ลูกค้าเห็นในหน้าชำระเงิน)</label>
                <input id={`ho-${i}`} value={a.holder} placeholder="เช่น นาย... / บจก. ..." onChange={(e) => setAccounts(accounts.map((x, k) => (k === i ? { ...x, holder: e.target.value } : x)))} />
              </div>
              {accounts.length > 1 && <button type="button" className="link" onClick={() => setAccounts(accounts.filter((_, k) => k !== i))}>ลบบัญชีนี้</button>}
            </div>
          ))}
          <div><button type="button" className="btn btn-outline btn-sm" onClick={() => setAccounts([...accounts, { bank: "SCB", account: "", holder: "" }])}>+ เพิ่มบัญชี</button></div>
        </div>

        <div className="box" id="promptpay" data-set-tab="pay">
          <h3>PromptPay</h3>
          <div className="field">
            <label htmlFor="promptpayId">เบอร์มือถือ / เลขผู้เสียภาษีที่ผูก PromptPay</label>
            <input id="promptpayId" name="promptpayId" value={pp} onChange={(e) => setPp(e.target.value)} inputMode="numeric" placeholder="เว้นว่าง = ไม่แสดง QR" {...bad("promptpayId")} />
            <small>ใส่เลขที่ผูก PromptPay จริงเท่านั้น ระบบสร้าง QR พร้อมยอดเงินให้อัตโนมัติ (เบอร์ 10 หลัก หรือเลข 13 หลัก)</small>
          </div>
          <div className="field"><label htmlFor="promptpayName">ชื่อที่ลูกค้าเห็นตอนสแกน</label><input id="promptpayName" name="promptpayName" defaultValue={v.promptpayName} required {...bad("promptpayName")} /></div>
          <PromptPayPreview id={pp} />
        </div>

        <div className="box" id="shipTiers" data-set-tab="ship">
          <h3>ค่าจัดส่งตามยอดสั่งซื้อ</h3>
          <table className="tier-tbl" {...bad("shippingTiers")}>
            <thead><tr><th>ยอดสินค้าตั้งแต่ (บาท)</th><th>ค่าส่ง (บาท, 0 = ส่งฟรี)</th><th /></tr></thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={i}>
                  <td><input aria-label={`ยอดขั้นที่ ${i + 1}`} value={t.min} inputMode="numeric" disabled={i === 0} onChange={(e) => setTiers(tiers.map((x, k) => (k === i ? { ...x, min: e.target.value } : x)))} /></td>
                  <td><input aria-label={`ค่าส่งขั้นที่ ${i + 1}`} value={t.fee} inputMode="numeric" onChange={(e) => setTiers(tiers.map((x, k) => (k === i ? { ...x, fee: e.target.value } : x)))} /></td>
                  <td>{i > 0 && <button type="button" className="link" onClick={() => setTiers(tiers.filter((_, k) => k !== i))}>ลบ</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div><button type="button" className="btn btn-outline btn-sm" onClick={() => setTiers([...tiers, { min: "", fee: "" }])}>+ เพิ่มขั้น</button></div>
          <small className="sub">
            ลูกค้าเห็น:{" "}
            {sortedTiers.map((t, i) => {
              const next = sortedTiers[i + 1];
              const fee = bahtNum(t.fee);
              return `${fmt(bahtNum(t.min))}${next ? `–${fmt(bahtNum(next.min) - 0.01)}` : "+"} บาท = ${fee ? `฿${fmt(fee)}` : "ส่งฟรี"}`;
            }).join(" · ")}
          </small>
          <label className="chk-row"><input type="checkbox" name="expressEnabled" checked={express} onChange={(e) => setExpress(e.target.checked)} /> เปิดตัวเลือก &quot;ส่งด่วน&quot;</label>
          {express && <div className="field"><label htmlFor="expressExtra">ส่งด่วน คิดเพิ่มจากค่าส่งปกติ (บาท)</label><input id="expressExtra" name="expressExtra" defaultValue={v.expressExtra} inputMode="numeric" {...bad("expressExtra")} /></div>}
          {!express && <input type="hidden" name="expressExtra" value={v.expressExtra} />}
        </div>

        <div className="box" id="slipCheck" data-set-tab="pay">
          <h3>การตรวจสลิปและแจ้งเตือน</h3>
          <div className="field"><label htmlFor="slipCheckWithin">ระยะเวลาตรวจสลิป (แสดงหลังลูกค้าสั่งซื้อ)</label><input id="slipCheckWithin" name="slipCheckWithin" defaultValue={v.slipCheckWithin} required {...bad("slipCheckWithin")} /></div>
          <label className="chk-row"><input type="checkbox" name="newOrderSound" defaultChecked={v.newOrderSound} /> เล่นเสียงเตือนเมื่อมีสลิปใหม่ (ต้องเปิดหน้าคำสั่งซื้อค้างไว้)</label>
        </div>

        <div className="box" id="datasheet" data-set-tab="front">
          <h3>Data Sheet หน้าสินค้า</h3>
          <div className="field">
            <label htmlFor="datasheetStyle">รูปแบบเริ่มต้น (สินค้าแต่ละตัวเลือกเองได้ในหน้าแก้ไขสินค้า)</label>
            <select id="datasheetStyle" name="datasheetStyle" defaultValue={v.datasheetStyle}>
              <option value="B">B · Data Sheet มืออาชีพ (จัดกลุ่ม + แถบไฮไลต์ + ไทย/EN)</option>
              <option value="A">A · ตารางเรียบ (รายการ | Specification)</option>
            </select>
          </div>
          <label className="chk-row"><input type="checkbox" name="datasheetCompare" defaultChecked={v.datasheetCompare} /> แสดงตารางเทียบทุกรุ่น (แบบ C) ในสินค้าที่มีหลายรุ่น และมี Data Sheet ตั้งแต่ 2 รุ่น</label>
        </div>

        <div className="box" id="cardBadge" data-set-tab="front">
          <h3>ป้ายบนการ์ดสินค้า</h3>
          <p className="sub" style={{ marginTop: -4 }}>ป้ายมุมรูปสินค้า (ใส่ได้หลายป้ายต่อสินค้า ที่ช่อง “ป้ายบนการ์ด” ในหน้าแก้ไขสินค้า) · ป้าย “ลด xx%” สีแดงอยู่ลำดับแรกเสมอ</p>
          <div className="cb-live">
            <span className={`cb-prev cb-big cb-${bStyle.toLowerCase()} cbl-${bLayout}`} style={{ "--bo": bOpacity / 100 } as React.CSSProperties} aria-label="ตัวอย่างการ์ดตามที่เลือก">
              <i className="cb-img" />
              <span className="cb-badges"><b className="cb-sale">ลด 13%</b><b>3000K</b><b className="cb-blue">12-24V</b></span>
            </span>
            <small>ตัวอย่างตามที่เลือก (ยังไม่บันทึก)</small>
          </div>
          <span className="lbl cb-h">ทรงป้าย</span>
          <div className="cb-opts" role="radiogroup" aria-label="รูปแบบป้ายบนการ์ดสินค้า">
            {([["A", "แคปซูลเล็ก", "มุมโค้งมน ห่างขอบ 8px"], ["B", "สี่เหลี่ยมมุมโค้งเล็ก", "ทรงเดิมแต่เล็กลง"], ["C", "ป้ายชิดมุม", "ติดมุมบนซ้าย บังรูปน้อยที่สุด"]] as const).map(([k, t, d]) => (
              <label key={k} className="cb-opt">
                <input type="radio" name="cardBadgeStyle" value={k} checked={bStyle === k} onChange={() => setBStyle(k)} />
                <span className={`cb-prev cb-${k.toLowerCase()} cbl-1`} aria-hidden="true"><i className="cb-img" /><span className="cb-badges"><b>ขายดี</b></span></span>
                <span className="cb-txt"><b>แบบ {k} · {t}</b><small>{d}</small></span>
              </label>
            ))}
          </div>
          <span className="lbl cb-h">การจัดวางเมื่อมีหลายป้าย</span>
          <div className="cb-opts" role="radiogroup" aria-label="การจัดวางป้ายบนการ์ด">
            {(Object.entries(BADGE_LAYOUTS) as [BadgeLayout, { label: string; hint: string }][]).map(([k, o]) => (
              <label key={k} className="cb-opt">
                <input type="radio" name="cardBadgeLayout" value={k} checked={bLayout === k} onChange={() => setBLayout(k)} />
                <span className={`cb-prev cb-${bStyle.toLowerCase()} cbl-${k}`} aria-hidden="true"><i className="cb-img" /><span className="cb-badges"><b className="cb-sale">ลด 13%</b><b>3000K</b><b className="cb-blue">12-24V</b></span></span>
                <span className="cb-txt"><b>แบบ {k} · {o.label}</b><small>{o.hint}</small></span>
              </label>
            ))}
          </div>
          <div className="field cb-op">
            <label htmlFor="cardBadgeOpacity">ความทึบของพื้นป้าย <b className="num">{bOpacity}%</b></label>
            <input type="range" id="cardBadgeOpacity" name="cardBadgeOpacity" min={BADGE_OPACITY_MIN} max={BADGE_OPACITY_MAX} step={5} value={bOpacity} onChange={(e) => setBOpacity(Number(e.target.value))} />
            <small className={bOpacity < BADGE_OPACITY_DEFAULT ? "cb-warn" : undefined}>
              {bOpacity < BADGE_OPACITY_DEFAULT ? `ต่ำกว่า ${BADGE_OPACITY_DEFAULT}% ตัวอักษรขาวอาจอ่านยากบนรูปพื้นขาว` : "100% = ทึบ ไม่โปร่งแสง · ค่าแนะนำ 85% ขึ้นไป (อ่านชัดทุกรูป)"}
            </small>
          </div>
        </div>

        <div className="box" id="announcement" data-set-tab="front">
          <h3>แถบประกาศบนหน้าร้าน</h3>
          <label className="chk-row"><input type="checkbox" name="announcementEnabled" checked={annOn} onChange={(e) => setAnnOn(e.target.checked)} /> แสดงแถบประกาศด้านบนทุกหน้า</label>
          <div className="field">
            <div className="lbl-row"><label htmlFor="announcementText">ข้อความ</label><span className={`cnt${annText.length > 110 ? " red" : ""}`}>{annText.length}/120</span></div>
            <input id="announcementText" name="announcementText" value={annText} onChange={(e) => setAnnText(e.target.value)} maxLength={120} required={annOn} {...bad("announcementText")} />
          </div>
          <div className="field">
            <label htmlFor="announcementHref">ลิงก์เมื่อกดแถบ (ไม่บังคับ)</label>
            <input id="announcementHref" name="announcementHref" defaultValue={v.announcementHref} placeholder="/products หรือ https://..." maxLength={300} {...bad("announcementHref")} />
            <small>ขึ้นต้นด้วย / (หน้าในเว็บ), https://, tel: หรือ mailto: เท่านั้น</small>
          </div>
          {annOn && annText && <div className="ann-preview" aria-label="ตัวอย่างแถบประกาศ">{annText}</div>}
        </div>

        <div className="box" id="analytics" data-set-tab="notify">
          <h3>วิเคราะห์การใช้งาน (โหลดเมื่อลูกค้ายินยอมคุกกี้เท่านั้น)</h3>
          <div className="field">
            <label htmlFor="ga4Id">Google Analytics 4 — Measurement ID</label>
            <input id="ga4Id" name="ga4Id" defaultValue={v.ga4Id} placeholder="G-XXXXXXXXXX" maxLength={20} autoCapitalize="characters" {...bad("ga4Id")} />
            <small>รูปแบบ G- ตามด้วยตัวอักษร/ตัวเลข 6–12 ตัว · เว้นว่าง = ปิด</small>
          </div>
          <div className="field">
            <label htmlFor="metaPixelId">Meta (Facebook) Pixel ID</label>
            <input id="metaPixelId" name="metaPixelId" defaultValue={v.metaPixelId} placeholder="ตัวเลข 15–16 หลัก" inputMode="numeric" maxLength={20} {...bad("metaPixelId")} />
            <small>เว้นว่าง = ปิด</small>
          </div>
        </div>

        <div className="box set-auto" id="automation" data-set-tab="notify">
          <h3>งานอัตโนมัติ</h3>
          <div className="two">
            <div className="field">
              <label htmlFor="autoCancelDays">ยกเลิกคำสั่งซื้อที่ไม่แนบสลิปเกิน (วัน)</label>
              <input id="autoCancelDays" name="autoCancelDays" defaultValue={v.autoCancelDays} inputMode="numeric" {...bad("autoCancelDays")} />
              <small>0 = ปิด · สูงสุด 60 วัน</small>
            </div>
            <div className="field">
              <label htmlFor="lowStockThreshold">เกณฑ์สินค้าใกล้หมด (ชิ้น)</label>
              <input id="lowStockThreshold" name="lowStockThreshold" defaultValue={v.lowStockThreshold} inputMode="numeric" {...bad("lowStockThreshold")} />
              <small>เตือนเมื่อสต็อกเหลือไม่เกินจำนวนนี้ (สินค้าที่นับสต็อก)</small>
            </div>
          </div>
          <label className="chk-row"><input type="checkbox" name="lineLowStock" defaultChecked={v.lineLowStock} /> แจ้ง LINE เมื่อสินค้าใกล้หมด</label>
          <label className="chk-row"><input type="checkbox" name="lineDailySummary" defaultChecked={v.lineDailySummary} /> ส่งสรุปยอดขายประจำวันทาง LINE</label>
          <small className="sub">งานเหล่านี้ทำงานวันละครั้งผ่าน /api/cron/daily · ข้อความ LINE ส่งถึงผู้รับที่เปิดใช้ในหน้า &quot;แจ้งเตือน LINE&quot;</small>
        </div>

        <div className="box" id="docTax" data-set-tab="docs">
          <h3>ภาษีและโลโก้บนเอกสาร</h3>
          <div className="two">
            <div className="field"><label htmlFor="taxId">เลขประจำตัวผู้เสียภาษีของร้าน (13 หลัก)</label><input id="taxId" name="taxId" defaultValue={v.taxId} inputMode="numeric" maxLength={17} placeholder="เว้นว่างได้ถ้ายังไม่มี" {...bad("taxId")} /></div>
            <div className="field"><label htmlFor="branch">สาขา</label><input id="branch" name="branch" defaultValue={v.branch} maxLength={40} placeholder="สำนักงานใหญ่" /></div>
          </div>
          <div className="field">
            <span className="lbl">โลโก้บนเอกสาร</span>
            <div className="logo-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logoPreview ? <img src={logoPreview} alt="โลโก้ปัจจุบัน" /> : <span className="sub">ยังไม่มีโลโก้</span>}
              <label className="btn btn-outline btn-sm" htmlFor="logo">อัปโหลดโลโก้ใหม่</label>
              <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setLogoPreview(URL.createObjectURL(f)); }} />
              {v.logoUrl && <label className="chk-row"><input type="checkbox" name="removeLogo" /> ลบโลโก้</label>}
            </div>
            <small>PNG พื้นใสคมชัดที่สุด · ระบบย่อให้อัตโนมัติ</small>
          </div>
          <label className="chk-row"><input type="checkbox" name="vatEnabled" checked={vat} onChange={(e) => setVat(e.target.checked)} /> คิดภาษีมูลค่าเพิ่ม 7% (จดทะเบียน VAT แล้ว) — ใบเสร็จจะเป็น &quot;ใบเสร็จรับเงิน / ใบกำกับภาษี&quot;</label>
          {vat && (
            <div className="field">
              <label htmlFor="vatMode">รูปแบบราคา (ค่าเริ่มต้นของเอกสารใหม่)</label>
              <select id="vatMode" name="vatMode" defaultValue={v.vatMode}>
                <option value="EXCLUSIVE">ราคาไม่รวม VAT (บวกเพิ่ม 7%)</option>
                <option value="INCLUSIVE">ราคารวม VAT แล้ว (ถอดภาษีออกมาแสดง)</option>
              </select>
            </div>
          )}
        </div>

        <div className="box set-docs-num" id="docNumbers" data-set-tab="docs">
          <h3>เลขที่และวันที่เอกสาร</h3>
          <div className="three">
            <div className="field"><label htmlFor="prefixQuote">คำนำหน้า ใบเสนอราคา</label><input id="prefixQuote" name="prefixQuote" defaultValue={v.prefixQuote} maxLength={6} {...bad("prefixQuote")} /></div>
            <div className="field"><label htmlFor="prefixInvoice">คำนำหน้า ใบแจ้งหนี้</label><input id="prefixInvoice" name="prefixInvoice" defaultValue={v.prefixInvoice} maxLength={6} {...bad("prefixInvoice")} /></div>
            <div className="field"><label htmlFor="prefixReceipt">คำนำหน้า ใบเสร็จ</label><input id="prefixReceipt" name="prefixReceipt" defaultValue={v.prefixReceipt} maxLength={6} {...bad("prefixReceipt")} /></div>
            <div className="field"><label htmlFor="prefixCredit">คำนำหน้า ใบลดหนี้</label><input id="prefixCredit" name="prefixCredit" defaultValue={v.prefixCredit} maxLength={6} {...bad("prefixCredit")} /></div>
            <div className="field"><label htmlFor="prefixDelivery">คำนำหน้า ใบส่งของ</label><input id="prefixDelivery" name="prefixDelivery" defaultValue={v.prefixDelivery} maxLength={6} {...bad("prefixDelivery")} /></div>
          </div>
          <small className="sub">รูปแบบเลขที่: คำนำหน้า + ปี ค.ศ. 2 หลัก + เดือน + ลำดับ 5 หลัก เช่น {v.prefixQuote}2610-00001 (เริ่มใหม่ทุกเดือน)</small>
          <div className="three">
            <div className="field"><label htmlFor="dateEra">รูปแบบวันที่</label><select id="dateEra" name="dateEra" defaultValue={v.dateEra}><option value="AD">ค.ศ. (5/5/2026)</option><option value="BE">พ.ศ. (5/5/2569)</option></select></div>
            <div className="field"><label htmlFor="quoteValidDays">ยืนราคา (วัน)</label><input id="quoteValidDays" name="quoteValidDays" defaultValue={v.quoteValidDays} inputMode="numeric" {...bad("quoteValidDays")} /></div>
            <div className="field"><label htmlFor="invoiceDueDays">ครบกำหนดชำระ (วัน)</label><input id="invoiceDueDays" name="invoiceDueDays" defaultValue={v.invoiceDueDays} inputMode="numeric" {...bad("invoiceDueDays")} /></div>
          </div>
        </div>

        <div className="box full set-docs-terms" id="docTerms" data-set-tab="docs">
          <h3>เงื่อนไขและข้อความท้ายเอกสาร</h3>
          <div className="three">
            <div className="field"><label htmlFor="termsQuote">เงื่อนไข ใบเสนอราคา</label><textarea id="termsQuote" name="termsQuote" defaultValue={v.termsQuote} maxLength={600} rows={4} /></div>
            <div className="field"><label htmlFor="termsInvoice">เงื่อนไข ใบแจ้งหนี้</label><textarea id="termsInvoice" name="termsInvoice" defaultValue={v.termsInvoice} maxLength={600} rows={4} /></div>
            <div className="field"><label htmlFor="termsReceipt">ข้อความ ใบเสร็จ</label><textarea id="termsReceipt" name="termsReceipt" defaultValue={v.termsReceipt} maxLength={600} rows={4} placeholder="ไม่บังคับ" /></div>
          </div>
        </div>

        <fieldset className="set-sign" id="docSign" data-set-tab="docs">
            <legend>ลายเซ็นและตราประทับ (พิมพ์ในช่องลงนามฝั่งร้าน)</legend>
            <label className="chk-row"><input type="checkbox" name="showSignature" defaultChecked={v.showSignature} /> แสดงช่องลงชื่อท้ายเอกสาร</label>
            <div className="two">
              <div className="field"><label htmlFor="signerName">ชื่อผู้ลงนาม</label><input id="signerName" name="signerName" defaultValue={v.signerName} maxLength={80} placeholder="เช่น นายสมชาย ใจดี" /><small>พิมพ์ใต้เส้นลงชื่อ และเป็น &quot;ผู้ติดต่อ&quot; บนใบเสนอราคา/ใบแจ้งหนี้</small></div>
              <div className="field"><label htmlFor="signerTitle">ตำแหน่ง</label><input id="signerTitle" name="signerTitle" defaultValue={v.signerTitle} maxLength={60} placeholder="เช่น ผู้จัดการฝ่ายขาย" /></div>
            </div>
            <div className="sig-grid">
              <div className="field">
                <span className="lbl">รูปลายเซ็น</span>
                <div className="sig-prev">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {sigPreview ? <img src={sigPreview} alt="ลายเซ็นปัจจุบัน" /> : <span className="sub">ยังไม่มีลายเซ็น</span>}
                </div>
                <div className="logo-row">
                  <label className="btn btn-outline btn-sm" htmlFor="signature">อัปโหลดลายเซ็น</label>
                  <input id="signature" name="signature" type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setSigPreview(URL.createObjectURL(f)); }} />
                  {v.signatureUrl && <label className="chk-row"><input type="checkbox" name="removeSignature" /> ลบลายเซ็น</label>}
                </div>
              </div>
              <div className="field">
                <span className="lbl">รูปตราประทับ</span>
                <div className="sig-prev stamp">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {stampPreview ? <img src={stampPreview} alt="ตราประทับปัจจุบัน" /> : <span className="sub">ยังไม่มีตราประทับ</span>}
                </div>
                <div className="logo-row">
                  <label className="btn btn-outline btn-sm" htmlFor="stamp">อัปโหลดตราประทับ</label>
                  <input id="stamp" name="stamp" type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setStampPreview(URL.createObjectURL(f)); }} />
                  {v.stampUrl && <label className="chk-row"><input type="checkbox" name="removeStamp" /> ลบตราประทับ</label>}
                </div>
              </div>
            </div>
            <small>เลือกใส่/ไม่ใส่ลายเซ็นได้ในแต่ละเอกสาร (ช่อง &quot;ใส่ลายเซ็นอิเล็กทรอนิกส์&quot; ในหน้าสร้างเอกสาร) · ใช้ไฟล์ PNG พื้นใส (สแกน/ถ่ายลายเซ็นบนกระดาษขาว แล้วลบพื้นหลัง) · พิมพ์เฉพาะเอกสารที่<b>ออกแล้ว</b> — ฉบับร่างไม่แสดง กันนำร่างไปใช้แทนเอกสารจริง</small>
        </fieldset>
        <fieldset className="set-sign" id="shipImgBox" data-set-tab="docs">
            <legend>รูปหน้ารายการค่าส่ง</legend>
            <div className="ship-img-set">
              <div className="ship-img-prev">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {shipMode === "off" ? <span className="sub">ไม่แสดงรูป</span> : shipMode === "custom" ? (shipPreview ? <img src={shipPreview} alt="รูปค่าส่งที่อัปโหลด" /> : <span className="sub">ยังไม่ได้เลือกไฟล์</span>) : <img src={SHIP_LINE_IMG} alt="รูปรถขนส่ง" />}
              </div>
              <div className="ship-img-opts">
                <label className="chk-row"><input type="radio" name="shipImgMode" value="truck" checked={shipMode === "truck"} onChange={() => setShipMode("truck")} /> รูปรถขนส่ง (ค่าเริ่มต้น)</label>
                <label className="chk-row"><input type="radio" name="shipImgMode" value="custom" checked={shipMode === "custom"} onChange={() => setShipMode("custom")} /> ใช้รูปของร้านเอง</label>
                {shipMode === "custom" && (
                  <div className="logo-row">
                    <label className="btn btn-outline btn-sm" htmlFor="shipImgFile">{shipPreview ? "เปลี่ยนรูป" : "อัปโหลดรูป"}</label>
                    <input id="shipImgFile" name="shipImgFile" type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setShipPreview(URL.createObjectURL(f)); }} />
                  </div>
                )}
                <label className="chk-row"><input type="radio" name="shipImgMode" value="off" checked={shipMode === "off"} onChange={() => setShipMode("off")} /> ไม่แสดงรูป</label>
              </div>
            </div>
            <small>ใช้กับแถว &quot;ค่าส่งสินค้า&quot; ในใบเสนอราคา และแถวค่าจัดส่งของคำสั่งซื้อเว็บ (ใบแจ้งหนี้ ใบเสร็จ ใบลดหนี้ ใบส่งของ ไม่พิมพ์รูปสินค้าตามมาตรฐานเอกสารบัญชี) · ลบรูปเฉพาะบางใบได้ในหน้าสร้างเอกสาร (กดที่รูป → &quot;ไม่แสดงรูป&quot;) · แนะนำ PNG พื้นใส สี่เหลี่ยมจัตุรัส</small>
        </fieldset>
        <fieldset className="set-sign" id="quoteOpts" data-set-tab="docs">
            <legend>ใบเสนอราคา</legend>
            <label className="chk-row"><input type="checkbox" name="quotePayInfo" defaultChecked={v.quotePayInfo} /> แสดงบัญชีธนาคารบนใบเสนอราคา (ค่าเริ่มต้นของใบใหม่ — ติ๊กเปิด/ปิดได้ในแต่ละใบ)</label>
            <label className="chk-row"><input type="checkbox" name="quoteOnlineQr" defaultChecked={v.quoteOnlineQr} /> พิมพ์ QR ให้ลูกค้าสแกนเปิดดู/ยืนยันสั่งซื้อออนไลน์ (ใบเสนอราคา) และแนบสลิป (ใบแจ้งหนี้)</label>
        </fieldset>
          <PayBoxStyleField
            style={v.payBoxStyle}
            ppId={pp}
            promptpayName={v.promptpayName}
            banks={accounts.filter((a) => a.account.trim()).map((a) => ({ code: a.bank, name: banks[a.bank] ?? a.bank, account: a.account.trim(), holder: a.holder.trim() }))}
          />
          <DocTaglineField init={v.docTagline} on={v.docTaglineOn} style={v.docTaglineStyle} />
          <DocFootWebField init={v.docFootWeb} on={v.docFootWebOn} hide={v.docFootWebHide} />
          <WatermarkField init={v.watermark} url={v.watermarkUrl} />
      </div>
      {/* ปุ่มบันทึกอยู่ที่แถบล่างจอ (SettingsShell: button form="settingsMain") */}
    </form>
  );
}
