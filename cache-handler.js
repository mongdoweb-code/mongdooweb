// ที่เก็บแคชหน้าเว็บ (ISR) ของ Next.js แบบเดิม แต่ย่อชื่อไฟล์ที่ยาวเกินไป
// ลิงก์สินค้าภาษาไทย 1 ตัวอักษร = 9 ไบต์ (%E0%B8%81) → ชื่อไฟล์เกิน 255 ไบต์ของ Linux แล้วเขียนแคชไม่ได้ (ENAMETOOLONG)
// ทำให้หน้าสินค้าต้องสร้างใหม่ทุกครั้งที่มีคนเปิด · แก้โดยใช้ hash แทนชื่อที่ยาว (เฉพาะไฟล์แคช ลิงก์บนเว็บไม่เปลี่ยน)
/* eslint-disable @typescript-eslint/no-require-imports */
const { createHash } = require("node:crypto");
const FileSystemCache = require("next/dist/server/lib/incremental-cache/file-system-cache").default;

const MAX_BYTES = 180; // เผื่อส่วนท้ายที่ Next.js เติม (.segments, .meta, ไฟล์ชั่วคราว)
// ส่วนท้ายต้องคงไว้ เพราะ Next.js สลับ .html → .meta / .segments จากชื่อที่ได้
const SUFFIX = /\.(?:segments|segment\.rsc|html|meta|rsc|body|json)$/;

/** ชื่อโฟลเดอร์/ไฟล์ที่ยาวเกิน → "h-<sha256>" + ส่วนท้ายเดิม (ชื่อเดียวกันได้ผลเดียวกันเสมอ) */
function shortenKey(key) {
  return key
    .split("/")
    .map((part) => {
      const suffix = SUFFIX.exec(part)?.[0] ?? "";
      const stem = suffix ? part.slice(0, -suffix.length) : part;
      return Buffer.byteLength(stem) > MAX_BYTES ? `h-${createHash("sha256").update(stem).digest("hex")}${suffix}` : part;
    })
    .join("/");
}

/**
 * ชื่อแคชแบบเดียวกันเสมอ: ตอน build Next.js เก็บชื่อเป็นอักษรไทย แต่ตอนเปิดหน้าค้นด้วยชื่อที่เข้ารหัส (%E0%B8%81)
 * → หาหน้าที่เตรียมไว้ไม่เจอแล้วสร้างใหม่ทุกหน้า · ถอดรหัสเฉพาะอักษรที่ไม่ใช่ ASCII (ไม่แตะ %2F, %2E, %25 จึงเปลี่ยนโฟลเดอร์ไม่ได้)
 */
function canonicalKey(key) {
  return key.replace(/(?:%[89a-f][0-9a-f])+/gi, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

module.exports = class LongNameCache extends FileSystemCache {
  get(key, ctx) {
    return super.get(canonicalKey(key), ctx);
  }
  set(key, data, ctx) {
    return super.set(canonicalKey(key), data, ctx);
  }
  getFilePath(key, kind) {
    return super.getFilePath(shortenKey(key), kind);
  }
};
module.exports.shortenKey = shortenKey;
module.exports.canonicalKey = canonicalKey;
