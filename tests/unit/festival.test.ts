// ไฮไลท์เทศกาล (src/lib/festival.ts): เวลาไทย · วันประจำปี/วนทุกปี · ตรวจค่า · ข้อมูลที่ส่งให้หน้าร้าน · เลือกเทศกาลที่แสดง
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  FEST_ART, FEST_KEYS, activeFestival, bkkMs, bkkStr, calendarOrder, compactFestivals, defaultFestival, festState, festivalError,
  festivalPayload, fillYear, nextRange, parseFestivals, rollYearly, safeFestHref,
} from "../../src/lib/festival";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const at = (s: string) => bkkMs(s);

// เวลาไทย
eq(bkkMs("2026-12-25T00:00"), Date.UTC(2026, 11, 24, 17, 0), "เที่ยงคืนไทย = 17:00 UTC วันก่อน");
eq(bkkStr(Date.UTC(2026, 11, 24, 17, 0)), "2026-12-25T00:00", "แปลงกลับ");
ok(Number.isNaN(bkkMs("2026-02-31T00:00")), "31 ก.พ. ใช้ไม่ได้");
ok(Number.isNaN(bkkMs("2026-12-25")), "ต้องมีเวลา");
ok(Number.isNaN(bkkMs("2026-12-25T24:00")), "ชั่วโมงเกิน 23");

// วันประจำปี
const now = at("2026-12-22T10:00");
eq(nextRange(["12-14", "12-26"], now), { start: "2026-12-14T00:00", end: "2026-12-26T23:59" }, "คริสต์มาสปีนี้ยังไม่จบ");
eq(nextRange(["04-08", "04-17"], now), { start: "2027-04-08T00:00", end: "2027-04-17T23:59" }, "สงกรานต์ = ปีหน้า");
eq(nextRange(["12-26", "01-03"], now), { start: "2026-12-26T00:00", end: "2027-01-03T23:59" }, "ปีใหม่ข้ามปี");
eq(nextRange(["12-26", "01-03"], at("2027-01-02T00:00")), { start: "2026-12-26T00:00", end: "2027-01-03T23:59" }, "ปีใหม่ระหว่างช่วง = ช่วงเดิม");
eq(rollYearly({ start: "2025-04-08T00:00", end: "2025-04-17T23:59", yearly: true }, now), { start: "2027-04-08T00:00", end: "2027-04-17T23:59" }, "วนทุกปีเลื่อนจนยังไม่จบ");
eq(rollYearly({ start: "2025-04-08T00:00", end: "2025-04-17T23:59", yearly: false }, now), { start: "2025-04-08T00:00", end: "2025-04-17T23:59" }, "ไม่วน = คงเดิม");

// ค่าเริ่มต้น
const base = parseFestivals({}, now);
eq(base.list.map((f) => f.key), [...FEST_KEYS], "ครบ 12 เทศกาลตามลำดับ");
ok(base.list.every((f) => !f.on), "เริ่มต้นปิดทุกเทศกาล");
eq(base.list.find((f) => f.key === "cny")!.start, "", "ตรุษจีนไม่มีวันเริ่มต้น (ต้องตั้งเอง)");
eq(base.list.find((f) => f.key === "loy")!.end, "", "ลอยกระทงไม่มีวันเริ่มต้น");
eq(base.list.find((f) => f.key === "xmas")!.art, ["tree", "snowman"], "การ์ตูนคริสต์มาส");
for (const a of FEST_ART) ok(existsSync(`public/img/fest/${a}.svg`), `มีไฟล์การ์ตูน ${a}`);
ok(existsSync("public/img/fest/hat-santa.svg") && existsSync("public/img/fest/hat-party.svg"), "มีไฟล์หมวก");
eq(compactFestivals(base, now), {}, "ค่าเริ่มต้น = เก็บ {}");

// ตรวจค่า
const x = parseFestivals({ list: [{ key: "xmas", on: true, title: "<b>ลด</b>", code: "xmas15", c1: "#zzz", fx: "rain", art: ["tree", "nope"], img: "../a.webp", href: "javascript:alert(1)", parts: { popup: true, pill: "yes" } }] }, now).list.find((f) => f.key === "xmas")!;
eq(x.title, "b ลด /b", "ตัด < > ออกจากข้อความ");
eq(x.code, "XMAS15", "โค้ดเป็นตัวพิมพ์ใหญ่");
eq(x.c1, "#B5102A", "สีผิด = สีของเทศกาล");
eq(x.fx, "snow", "เอฟเฟกต์ผิด = ค่าเดิม");
eq(x.art, ["tree", "snowman"], "การ์ตูนที่ไม่มี = ค่าเดิม");
eq(x.img, "", "รูปต้องเป็น festival/…webp");
eq(x.href, "/products", "ลิงก์อันตราย = ค่าเดิม");
eq([x.parts.popup, x.parts.pill], [true, true], "ชิ้นส่วน: boolean เท่านั้น ค่าอื่นใช้ค่าเดิม");
eq(parseFestivals({ list: [{ key: "xmas", img: "festival/2026/12/abc123.webp" }] }, now).list[10].img, "festival/2026/12/abc123.webp", "รูปที่อัปโหลดถูกต้อง");
eq(parseFestivals({ list: [{ key: "hack", on: true }] }, now).list.filter((f) => f.on).length, 0, "key ไม่รู้จัก = ไม่สนใจ");
eq(parseFestivals({ list: [{ key: "xmas", sub: "" }] }, now).list[10].sub, "", "คำอธิบายว่างได้");
eq(parseFestivals({ list: [{ key: "xmas", title: "" }] }, now).list[10].title, "Merry Christmas Sale", "หัวข้อว่าง = ค่าเดิม");
eq(safeFestHref("/category/pool-light"), "/category/pool-light", "ลิงก์ในเว็บ");
eq(safeFestHref("//evil.com"), null, "// ไม่อนุญาต");
eq(safeFestHref("http://x.com"), null, "http ไม่อนุญาต");
eq(safeFestHref("https://line.me/R/ti/p/@mongdoweb"), "https://line.me/R/ti/p/@mongdoweb", "https ได้");

eq(festivalError({ list: [{ key: "xmas", on: true, start: "", end: "2026-12-26T23:59", title: "x" }] })?.field, "fe-start", "เปิดแต่ไม่มีวันเริ่ม");
eq(festivalError({ list: [{ key: "xmas", on: true, start: "2026-12-26T00:00", end: "2026-12-20T23:59", title: "x" }] })?.field, "fe-end", "จบก่อนเริ่ม");
eq(festivalError({ list: [{ key: "xmas", on: true, start: "2026-01-01T00:00", end: "2026-12-20T23:59", title: "x" }] })?.field, "fe-end", "นานเกิน 120 วัน");
eq(festivalError({ list: [{ key: "xmas", on: false, href: "javascript:x" }] })?.field, "fe-href", "ลิงก์ผิดแม้ปิดอยู่");
eq(festivalError({ list: [{ key: "xmas", on: true, start: "2026-12-14T00:00", end: "2026-12-26T23:59", title: "" }] })?.field, "fe-title", "ต้องมีหัวข้อ");
eq(festivalError({ list: [{ key: "cny", on: false, start: "", end: "" }] }), null, "ปิดอยู่ไม่ต้องมีวัน");
eq(festivalError({ list: [{ key: "xmas", on: true, start: "2026-12-14T00:00", end: "2026-12-26T23:59", title: "x", code: "ab c" }] })?.field, "fe-code", "โค้ดผิดรูปแบบ");

// สถานะ / ปฏิทิน
const cfg = parseFestivals({ list: [
  { key: "xmas", on: true, start: "2026-12-14T00:00", end: "2026-12-26T23:59" },
  { key: "newyear", on: true },
  { key: "s1212", on: true },
  { key: "cny", on: true },
] }, now);
const get = (k: string) => cfg.list.find((f) => f.key === k)!;
eq(festState(get("xmas"), now), "live", "คริสต์มาสกำลังแสดง");
eq(festState(get("newyear"), now), "next", "ปีใหม่ตั้งเวลาแล้ว");
eq(festState(get("songkran"), now), "off", "ปิด");
eq(festState(get("cny"), now), "nodate", "เปิดแต่ยังไม่ตั้งวัน");
eq(festState(get("s1212"), now), "next", "12.12 ปีนี้จบแล้ว วนไปปีหน้า");
eq(calendarOrder(cfg.list, now)[0].key, "xmas", "ปฏิทินเรียงตามวันเริ่มครั้งถัดไป");
eq(calendarOrder(cfg.list, now).slice(-3).map((f) => f.key).sort(), ["anniv", "cny", "loy"], "ไม่มีวัน = ท้ายสุด");

// ข้อมูลที่ส่งให้หน้าร้าน
const pay = festivalPayload(cfg, now, (k) => `/media/${k}`);
eq(pay.map((f) => f.key), ["newyear", "xmas"], "ส่งเฉพาะที่กำลังแสดง + เริ่มภายใน 7 วัน (ปีใหม่ 26 ธ.ค.)");
eq(pay.find((f) => f.key === "newyear")!.title, "สวัสดีปีใหม่ 2027", "{year} = ปีของวันสิ้นสุด");
ok(!("on" in pay[0]) && !("start" in pay[0]), "ไม่ส่งฟิลด์ภายใน");
eq(activeFestival(pay, now)?.key, "xmas", "ตอนนี้ = คริสต์มาส");
eq(activeFestival(pay, at("2026-12-26T12:00"))?.key, "newyear", "ซ้อนกัน = อันที่เริ่มทีหลัง");
eq(activeFestival(pay, at("2027-01-04T00:00")), null, "หมดเวลา = ไม่แสดง");
eq(festivalPayload(parseFestivals({ list: [{ key: "xmas", on: true, img: "festival/2026/12/abc123.webp" }] }, now), now, (k) => `/media/${k}`)[0].img, "/media/festival/2026/12/abc123.webp", "รูปที่อัปโหลดเป็น URL");
eq(fillYear("ปี {year}", at("2027-01-03T23:59")), "ปี 2027", "fillYear");
ok(JSON.stringify(compactFestivals(cfg, now)).includes("xmas"), "เก็บเฉพาะที่แก้");
eq(defaultFestival("xmas", now).parts.popup, false, "ป๊อปอัปปิดเป็นค่าเริ่มต้น");

console.log(`festival: ${n} passed`);
