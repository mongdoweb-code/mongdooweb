// ขนส่ง + ลิงก์ติดตามพัสดุ (src/lib/carriers.ts): ค่าเริ่มต้น · ตรวจแม่แบบลิงก์ · จับคู่ชื่อเก่า/ชื่อเรียกอื่น · คำแนะนำลิงก์ใหม่ · ผลตรวจ
import assert from "node:assert/strict";
import {
  CARRIER_PRESETS, activeCarrierNames, carrierTrackUrl, carriersError, findCarrier, healthOf, keepOldNames, needsAttention,
  normalizeCarrierName, parseCarriers, parseHealth, suggestTemplate, templateFromFinal, trackTemplateError,
} from "../../src/lib/carriers";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

const def = parseCarriers({}).list;
eq(def.map((c) => c.id), CARRIER_PRESETS.map((c) => c.id), "{} = รายการเริ่มต้น");
eq(activeCarrierNames(def), ["Kerry Express", "Flash Express", "ไปรษณีย์ไทย (EMS)", "J&T Express"], "ชื่อเดิมที่คำสั่งซื้อเก่าเก็บไว้ยังตรง");
ok(!def[0].url.includes("kerryexpress.com"), "Kerry ใช้โดเมนใหม่ KEX แล้ว");

// แม่แบบลิงก์
eq(trackTemplateError("https://x.co/t?n={no}"), null, "แม่แบบถูก");
ok(trackTemplateError("http://x.co/t?n={no}"), "ต้อง https");
ok(trackTemplateError("https://x.co/t"), "ต้องมี {no}");
ok(trackTemplateError("https://x.co/{no}/{no}"), "{no} ได้ที่เดียว");
ok(trackTemplateError("javascript:alert(1)//{no}"), "กัน javascript:");
ok(trackTemplateError('https://x.co/t?n={no}"><script>'), "กันอักษรอันตราย");
ok(trackTemplateError("https://user:pw@x.co/{no}"), "กัน user:pass ในลิงก์");

// ลิงก์ติดตาม
eq(carrierTrackUrl(def, "Kerry Express", "TREE202259720"), "https://th.kex-express.com/th/track/?track=TREE202259720", "Kerry → KEX");
eq(carrierTrackUrl(def, "Flash Express", "TH02019DWYA20M0"), "https://www.flashexpress.co.th/fle/tracking?se=TH02019DWYA20M0", "Flash");
eq(carrierTrackUrl(def, "ไปรษณีย์ไทย (EMS)", "EF123456789TH"), "https://track.thailandpost.co.th/?trackNumber=EF123456789TH", "ไปรษณีย์");
eq(carrierTrackUrl(def, "J&T Express", "820012345678"), "https://www.jtexpress.co.th/service/track?bills=820012345678", "J&T");
eq(carrierTrackUrl(def, "ขนส่งที่ไม่รู้จัก", "TH123456789"), null, "ไม่รู้จักขนส่ง = ไม่มีลิงก์");
eq(carrierTrackUrl(def, "Kerry Express", "ab"), null, "เลขสั้นเกิน = ไม่มีลิงก์");
eq(carrierTrackUrl(def, "Kerry Express", "TH1234<x>"), null, "เลขแปลก = ไม่มีลิงก์");

// จับคู่ชื่อ
eq(findCarrier(def, "kerry")?.id, "kerry", "ชื่อเรียกอื่นตรง");
eq(findCarrier(def, "เคอรี่ เอ็กซ์เพรส")?.id, "kerry", "มีคำเรียกอื่นอยู่ในชื่อ");
eq(findCarrier(def, "EMS")?.id, "thaipost", "EMS → ไปรษณีย์ไทย");
eq(findCarrier(def, "jnt")?.id, "jt", "jnt → J&T");
eq(normalizeCarrierName(def, "Ninja Van"), null, "ขนส่งที่ปิดใช้ ไม่รับจาก CSV");
eq(carrierTrackUrl(def, "Ninja Van", "NVTH12345678"), "https://www.ninjavan.co/th-th/tracking?id=NVTH12345678", "แต่คำสั่งซื้อเก่ายังมีลิงก์");

// บันทึกเอง + เปลี่ยนชื่อเก็บชื่อเดิม
const mine = parseCarriers({ list: [{ id: "kerry", name: "KEX Express", aliases: ["kerry"], url: "https://th.kex-express.com/th/track/?track={no}", on: true, color: "#f26b21" }, { id: "x", name: "ขนส่งด่วน", url: "bad", on: true }] }).list;
eq(mine.map((c) => c.id), ["kerry"], "แถวที่ลิงก์ผิดถูกตัดทิ้ง");
eq(mine[0].color, "#F26B21", "สีตัวใหญ่");
const renamed = keepOldNames(def, mine);
ok(renamed[0].aliases.includes("kerry express"), "ชื่อเดิมกลายเป็นชื่อเรียกอื่น");
eq(carrierTrackUrl(renamed, "Kerry Express", "TREE1234567"), "https://th.kex-express.com/th/track/?track=TREE1234567", "คำสั่งซื้อเก่าที่เก็บชื่อเดิมยังมีลิงก์");

// ตรวจก่อนบันทึก
eq(carriersError({ list: [] }), "ต้องมีขนส่งอย่างน้อย 1 ราย", "ว่าง");
ok(/ยังไม่ได้ใส่ชื่อ/.test(carriersError({ list: [{ id: "a", name: "", url: "https://a.co/{no}" }]}) ?? ""), "ไม่มีชื่อ");
ok(/ซ้ำ/.test(carriersError({ list: [{ id: "a", name: "A", url: "https://a.co/{no}" }, { id: "b", name: "a", url: "https://a.co/{no}" }]}) ?? ""), "ชื่อซ้ำ");
ok(/\{no\}/.test(carriersError({ list: [{ id: "a", name: "A", url: "https://a.co/" }]}) ?? ""), "ลิงก์ไม่มี {no}");
ok(/เปิดใช้/.test(carriersError({ list: [{ id: "a", name: "A", url: "https://a.co/{no}", on: false }]}) ?? ""), "ต้องเปิดใช้อย่างน้อย 1");
eq(carriersError({ list: def }), null, "ค่าเริ่มต้นผ่าน");

// คำแนะนำลิงก์ใหม่
eq(templateFromFinal("https://new.example.com/track/TH0123456789?lang=th", "TH0123456789"), "https://new.example.com/track/{no}?lang=th", "แม่แบบจาก redirect");
eq(templateFromFinal("https://new.example.com/home", "TH0123456789"), null, "redirect ไปหน้าแรก = ไม่มีเลข ไม่แนะนำ");
const oldKerry = { ...def[0], url: "https://th.kerryexpress.com/th/track/?track={no}" };
eq(suggestTemplate(oldKerry, { sample: "TH0123456789" })?.url, "https://th.kex-express.com/th/track/?track={no}", "Kerry เดิม → แนะนำ KEX");
eq(suggestTemplate({ ...def[1], url: "https://old.flash.co/{no}" }, { sample: "TH0123456789" })?.url, def[1].url, "ลิงก์เดิมแปลก → แนะนำลิงก์มาตรฐาน");
eq(suggestTemplate({ ...def[1], id: "custom" , url: "https://a.co/{no}" }, { sample: "X" }), null, "ขนส่งเองที่ไม่รู้จัก = ไม่แนะนำ");

// ผลตรวจ
const h = parseHealth({ checkedAt: "2026-12-03T00:00:00Z", rows: { kerry: { status: "broken", code: 0, at: "2026-12-03T00:00:00Z", fails: 2, note: "x", url: def[0].url, suggest: "javascript:{no}" }, "BAD ID": { status: "ok" } } });
eq(Object.keys(h.rows), ["kerry"], "id แปลกถูกตัด");
eq(h.rows.kerry.suggest, undefined, "ลิงก์แนะนำอันตรายถูกตัด");
ok(needsAttention(healthOf(h, def[0]), def[0]), "เสีย 2 ครั้ง = แจ้ง");
ok(!needsAttention(healthOf(h, def[0]), { ...def[0], on: false }), "ปิดใช้ = ไม่แจ้ง");
eq(healthOf(h, { ...def[0], url: "https://a.co/{no}" }), null, "แก้ลิงก์แล้ว ผลเก่าไม่ใช้");
ok(!needsAttention({ ...h.rows.kerry, fails: 1 }, def[0]), "เสียครั้งเดียว ยังไม่แจ้ง");
ok(needsAttention({ ...h.rows.kerry, status: "moved", fails: 0 }, def[0]), "ย้ายเว็บ = แจ้งทันที");

console.log(`carriers: ${n} cases passed`);
