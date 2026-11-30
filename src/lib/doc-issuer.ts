// ผู้ออกเอกสาร (หัวเอกสารฝั่งผู้ขาย) ต่อเอกสาร — ฟังก์ชันล้วน ใช้ทั้ง server และตัวแก้ไข
// ค่าเริ่มต้น = ข้อมูลร้านในตั้งค่าร้าน (issuer = null) · เลือกได้: ผู้ออกที่บันทึกไว้ (ShopSetting.docIssuers) หรือกำหนดเอง เช่น ออกในนามบุคคล
// เก็บเป็นสำเนา (snapshot) ในเอกสาร → แก้ตั้งค่าร้าน/รายชื่อภายหลังไม่ทำให้เอกสารที่ออกแล้วเปลี่ยน
// เอกสารที่สร้างต่อกัน (QT → IV → RC, มัดจำ, ใบลดหนี้, ใบส่งของ, ทำสำเนา/ฉบับแก้ไข) ใช้ผู้ออกเดียวกันอัตโนมัติ
import type { ShopHead } from "@/lib/doc-render";

export type Issuer = {
  /** ชื่อบนหัวเอกสาร (บริษัท/ร้าน/ชื่อบุคคล) */
  name: string;
  address: string;
  phone: string;
  email: string;
  line: string;
  /** เลขประจำตัวผู้เสียภาษี / เลขบัตรประชาชน 13 หลัก (ไม่บังคับ) */
  taxId: string;
  /** สาขา (นิติบุคคล) — บุคคลธรรมดาเว้นว่าง */
  branch: string;
  /** แสดงโลโก้ร้าน */
  logo: boolean;
  /** ใช้ตราประทับร้าน (ในนามบุคคลปกติไม่ใช้) */
  stamp: boolean;
  /** ชื่อ/ตำแหน่งผู้ลงนามฝั่งผู้ออก — ว่าง = ตามตั้งค่าร้าน */
  signerName: string;
  signerTitle: string;
};
/** รายชื่อผู้ออกที่บันทึกไว้ใช้ซ้ำ */
export type SavedIssuer = Issuer & { id: string };

export const ISSUER_MAX = 10;
export const ISSUER_LIMITS = { name: 120, address: 300, phone: 60, email: 120, line: 60, taxId: 13, branch: 60, signerName: 80, signerTitle: 80 } as const;
export const ISSUER_BLANK: Issuer = { name: "", address: "", phone: "", email: "", line: "", taxId: "", branch: "", logo: false, stamp: false, signerName: "", signerTitle: "" };

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max) : "");

/** ตรวจ/ทำความสะอาด — ไม่มีชื่อ = null (ใช้ข้อมูลร้าน) */
export function parseIssuer(raw: unknown): Issuer | null {
  const o = obj(typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw);
  if (!o) return null;
  const L = ISSUER_LIMITS;
  const name = txt(o.name, L.name);
  if (!name) return null;
  return {
    name,
    address: txt(o.address, L.address).replace(/\n{2,}/g, "\n"),
    phone: txt(o.phone, L.phone), email: txt(o.email, L.email), line: txt(o.line, L.line),
    taxId: txt(o.taxId, 20).replace(/\D/g, "").slice(0, L.taxId),
    branch: txt(o.branch, L.branch),
    logo: o.logo === true, stamp: o.stamp === true,
    signerName: txt(o.signerName, L.signerName), signerTitle: txt(o.signerTitle, L.signerTitle),
  };
}

export function parseSavedIssuers(raw: unknown): SavedIssuer[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedIssuer[] = [];
  for (const x of raw) {
    const i = parseIssuer(x);
    const id = typeof obj(x)?.id === "string" ? String(obj(x)!.id).replace(/[^\w-]/g, "").slice(0, 24) : "";
    if (i && id && !out.some((y) => y.id === id)) out.push({ ...i, id });
    if (out.length >= ISSUER_MAX) break;
  }
  return out;
}

/** ข้อผิดพลาดที่ต้องแก้ก่อนบันทึก (ว่าง = ผ่าน) · checkTaxId = ฟังก์ชันตรวจเลข 13 หลัก (isValidThaiTaxId) */
export function issuerError(i: Issuer, checkTaxId: (s: string) => boolean): { field: string; msg: string } | null {
  if (i.taxId && (i.taxId.length !== 13 || !checkTaxId(i.taxId))) return { field: "issuerTaxId", msg: "เลขประจำตัวผู้เสียภาษี/เลขบัตรประชาชนของผู้ออกเอกสารไม่ถูกต้อง (13 หลัก)" };
  if (i.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) return { field: "issuerEmail", msg: "อีเมลของผู้ออกเอกสารไม่ถูกต้อง" };
  return null;
}

const strip = (i: Issuer): Issuer => ({ name: i.name, address: i.address, phone: i.phone, email: i.email, line: i.line, taxId: i.taxId, branch: i.branch, logo: i.logo, stamp: i.stamp, signerName: i.signerName, signerTitle: i.signerTitle });
/** เทียบเฉพาะข้อมูล (ไม่สน id) */
export const issuerKey = (i: Issuer | null) => (i ? JSON.stringify(strip(i)) : "");

/** หัวเอกสารของร้าน + ผู้ออกที่เลือก → หัวเอกสารที่พิมพ์ */
export function applyIssuer(head: ShopHead, i: Issuer | null): ShopHead {
  if (!i) return head;
  return {
    ...head,
    name: i.name, address: i.address, phone: i.phone, email: i.email, line: i.line, taxId: i.taxId, branch: i.branch,
    logo: i.logo ? head.logo : "",
    stamp: i.stamp ? head.stamp : "",
    signerName: i.signerName || head.signerName,
    signerTitle: i.signerName ? i.signerTitle : head.signerTitle,
  };
}

/** ข้อมูลร้านปัจจุบันเป็นจุดเริ่มต้นของ "กำหนดเอง" */
export const issuerFromHead = (h: ShopHead): Issuer => ({
  name: h.name, address: h.address, phone: h.phone, email: h.email, line: h.line, taxId: h.taxId, branch: h.branch,
  logo: !!h.logo, stamp: !!h.stamp, signerName: h.signerName ?? "", signerTitle: h.signerTitle ?? "",
});
