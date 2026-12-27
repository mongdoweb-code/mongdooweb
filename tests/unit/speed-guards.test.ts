// แคชลิงก์ไทยยาว (cache-handler.js) และบอทที่บล็อก (src/lib/blocked-bots.ts)
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { isBlockedBot } from "../../src/lib/blocked-bots";

const { shortenKey } = createRequire(import.meta.url)("../../cache-handler.js") as { shortenKey: (k: string) => string };
const long = "%E0%B9%84%E0%B8%9F".repeat(20);
const base = `/route-cache/APP_PAGE/abc/$/product/${long}`;

assert.equal(shortenKey("/route-cache/APP_PAGE/abc/$/product/led-1.html"), "/route-cache/APP_PAGE/abc/$/product/led-1.html", "ชื่อสั้นไม่เปลี่ยน");
for (const part of shortenKey(`${base}.segments/_tree.segment.rsc`).split("/")) assert.ok(Buffer.byteLength(part) <= 200, "ทุกส่วนสั้นพอ");
// Next.js สลับ .html → .meta / .segments จากชื่อที่ย่อแล้ว ต้องตรงกับตอนอ่าน
assert.equal(shortenKey(`${base}.html`).replace(/\.html$/, ".meta"), shortenKey(`${base}.meta`));
assert.equal(shortenKey(`${base}.html`).replace(/\.html$/, ".segments") + "/_tree.segment.rsc", shortenKey(`${base}.segments/_tree.segment.rsc`));
assert.notEqual(shortenKey(`${base}.html`), shortenKey(`${base}x.html`), "คนละสินค้า คนละไฟล์");

assert.ok(isBlockedBot("Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)"));
for (const ua of ["Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 (compatible; bingbot/2.0)", "facebookexternalhit/1.1", "Line/13.0", "", null]) assert.ok(!isBlockedBot(ua), String(ua));
console.log("speed-guards ok");
