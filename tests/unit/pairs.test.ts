// ซื้อคู่กัน (src/lib/pairs.ts): ตั้งค่า · โหมดต่อสินค้า · หม้อแปลงตรงแรงดัน · ปักหมุด/ซ่อน · ซื้อคู่กันจริง · สินค้าหมวดเดียวกัน · เตือนในตะกร้า
import assert from "node:assert/strict";
import {
  PAIR_DEFAULT, buildPairs, coBoughtIndex, isDefaultPairs, missingPsu, parsePairSettings, parseProductPairs, powerOf, relatedProducts, samePower,
} from "../../src/lib/pairs";
import type { CatalogItem } from "../../src/lib/storefront";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

const it = (id: string, name: string, catId: string, extra: Partial<CatalogItem> = {}): CatalogItem =>
  ({ id, name, cat: catId, catId, specs: [], price: 100, inStock: true, use: [], color: "white", ...extra });
const catalog: CatalogItem[] = [
  it("lamp12", "ไฟใต้น้ำ 9W DC12V", "underwater-light", { price: 900 }),
  it("lamp12b", "ไฟใต้น้ำ 6W DC12V", "underwater-light", { price: 700 }),
  it("lamp-rgb", "ไฟใต้น้ำ RGB 12V", "underwater-light", { color: "rgb", price: 1200 }),
  it("psu12", "หม้อแปลง DC12V 100W", "power-supply", { price: 450, acc: true }),
  it("psu24", "หม้อแปลง AC24V 100W", "power-supply", { price: 400, acc: true }),
  it("psu12-out", "หม้อแปลง DC12V 200W", "power-supply", { price: 300, acc: true, inStock: false }),
  it("shrink", "ท่อหดกันน้ำ 3:1", "accessories", { price: 50, acc: true }),
  it("remote", "รีโมท RGB 3 ช่อง", "led-controller", { price: 350, acc: true }),
  it("garden", "ไฟสนาม 12V", "garden-light", { cats: ["underwater-light"], price: 800 }),
  it("inquire", "ไฟใต้น้ำ สั่งผลิต", "underwater-light", { price: 0 }),
];
const lamp = { slug: "lamp12", name: "ไฟใต้น้ำ 9W DC12V", category: { slug: "underwater-light" }, isAccessory: false, includesPsu: false, lightColor: "white" };

// ตั้งค่า
eq(parsePairSettings({}), PAIR_DEFAULT, "{} = ค่าเริ่มต้น");
eq(parsePairSettings({ max: 99, minCobuy: 0, related: { n: 1, sort: "x" } }).max, 8, "max ≤ 8");
eq(parsePairSettings({ minCobuy: 0 }).minCobuy, 1, "minCobuy ≥ 1");
eq(parsePairSettings({ related: { n: 1, sort: "x" } }).related.sort, "default", "sort แปลก → default");
ok(parsePairSettings({ related: { n: 1 } }).related.n >= 2, "related n ≥ 2");
eq(parsePairSettings({ title: "<b>x</b>".repeat(20) }).title.length <= 40, true, "หัวข้อยาวถูกตัด");

// โหมดต่อสินค้า
eq(parseProductPairs(null), { mode: "auto", pins: [], hide: [] }, "null = อัตโนมัติ");
eq(parseProductPairs({ mode: "zzz" }).mode, "auto", "โหมดแปลก → auto");
eq(parseProductPairs({ mode: "mix", pins: [{ id: "bad id!" }, { id: "abcdefgh12", note: "x".repeat(99) }] }).pins.map((p) => p.note.length), [60], "id ผิดรูปแบบถูกตัด · note ≤ 60");
ok(isDefaultPairs(parseProductPairs({})), "ค่าเริ่มต้นไม่ต้องเก็บ");

// แรงดัน
ok(samePower(powerOf("DC12V")!, powerOf("หม้อแปลง 12V")), "12V ไม่ระบุ AC/DC = เข้ากัน");
ok(!samePower(powerOf("AC12V")!, powerOf("DC12V")), "AC ≠ DC");

// อัตโนมัติ: หม้อแปลงตรงแรงดัน + ท่อหด, ไม่เอาของหมด/ไม่มีราคา
const auto = buildPairs({ product: lamp, catalog });
eq(auto[0].item.id, "psu12", "หม้อแปลงแรงดันเดียวกันขึ้นก่อน");
eq(auto[0].source, "psu", "แหล่ง = psu");
ok(!auto.some((x) => x.item.id === "psu24"), "ไม่แนะนำหม้อแปลงคนละแรงดัน");
ok(!auto.some((x) => x.item.id === "psu12-out"), "ไม่แนะนำของหมด");
ok(auto.some((x) => x.item.id === "shrink"), "ไฟใต้น้ำ → ท่อหด");
eq(buildPairs({ product: { ...lamp, name: "ไฟใต้น้ำ 9W" }, catalog }).some((x) => x.source === "psu"), false, "ไม่รู้แรงดัน = ไม่แนะนำหม้อแปลง");
eq(buildPairs({ product: { ...lamp, includesPsu: true }, catalog }).some((x) => x.source === "psu"), false, "มีหม้อแปลงในชุดแล้ว");
eq(buildPairs({ product: lamp, catalog, settings: { ...PAIR_DEFAULT, src: { ...PAIR_DEFAULT.src, psu: false } } }).some((x) => x.source === "psu"), false, "ปิดแหล่ง psu");
eq(buildPairs({ product: lamp, catalog, settings: { ...PAIR_DEFAULT, on: false } }), [], "ปิดทั้งร้าน");
eq(buildPairs({ product: lamp, catalog, cfg: { mode: "off", pins: [], hide: [] } }), [], "โหมดปิด");
const rgb = buildPairs({ product: { ...lamp, slug: "lamp-rgb", name: "ไฟใต้น้ำ RGB 12V", lightColor: "rgb" }, catalog });
ok(rgb.some((x) => x.item.id === "remote" && x.source === "remote"), "ไฟ RGB → รีโมท");

// ปักหมุด / ซ่อน / กำหนดเอง
const mix = buildPairs({ product: lamp, catalog, cfg: { mode: "mix", pins: [], hide: [] }, pins: [{ slug: "remote", note: "ใช้คู่กัน" }], hide: ["shrink"] });
eq(mix[0], { item: catalog[7], reason: "ใช้คู่กัน", source: "pin" }, "ปักหมุดขึ้นก่อน + ข้อความ");
ok(!mix.some((x) => x.item.id === "shrink"), "ซ่อนแล้วไม่แสดง");
ok(mix.some((x) => x.item.id === "psu12"), "ผสม = เติมอัตโนมัติต่อ");
const man = buildPairs({ product: lamp, catalog, cfg: { mode: "manual", pins: [], hide: [] }, pins: [{ slug: "psu12-out", note: "" }, { slug: "remote", note: "" }, { slug: "lamp12", note: "" }] });
eq(man.map((x) => x.item.id), ["remote"], "กำหนดเอง = เฉพาะที่ปักหมุด · ตัดของหมด/ตัวเอง");
eq(buildPairs({ product: lamp, catalog, settings: { ...PAIR_DEFAULT, max: 1 } }).length, 1, "max");

// ซื้อคู่กันจริง
const idx = coBoughtIndex([["lamp12", "remote"], ["lamp12", "remote", "lamp12"], ["lamp12", "garden"], ["lamp12"]]);
eq(idx.get("lamp12"), [["remote", 2], ["garden", 1]], "นับคู่ละครั้งต่อคำสั่งซื้อ");
eq(idx.get("remote"), [["lamp12", 2]], "สองทาง");
const cb = buildPairs({ product: lamp, catalog, settings: { ...PAIR_DEFAULT, src: { psu: false, remote: false, shrink: false, cobuy: true, fill: false } }, cobuy: idx.get("lamp12") });
eq(cb.map((x) => [x.item.id, x.source]), [["remote", "cobuy"]], "≥ minCobuy (2) เท่านั้น");
ok(cb[0].reason.includes("2 ครั้ง"), "เหตุผลบอกจำนวนครั้ง");

// หมวดเดียวกัน: ไม่ซ้ำคู่ · รวมหมวดเพิ่มเติม · ไม่เอาของหมด
const inCat = (x: CatalogItem, s: string) => x.catId === s || !!x.cats?.includes(s);
const rel = relatedProducts({ slug: "lamp12", category: { slug: "underwater-light" } }, catalog, new Set(["lamp12b"]), { ...PAIR_DEFAULT.related, n: 6 }, 900, inCat);
eq(rel.map((x) => x.id).sort(), ["garden", "inquire", "lamp-rgb"].sort(), "หมวดเดียวกัน");
eq(relatedProducts({ slug: "lamp12", category: { slug: "underwater-light" } }, catalog, new Set(), { ...PAIR_DEFAULT.related, n: 2, sort: "price" }, 900, inCat).map((x) => x.id), ["garden", "lamp12b"], "เรียงราคาใกล้เคียง (800 ห่าง 100 ก่อน 700)");
eq(relatedProducts(lamp, catalog, new Set(), { ...PAIR_DEFAULT.related, on: false }, 900, inCat), [], "ปิด");

// เตือนในตะกร้า
eq(missingPsu([{ id: "a", need: "DC12V" }]), [{ id: "a", need: "DC12V" }], "ยังไม่มีหม้อแปลง");
eq(missingPsu([{ id: "a", need: "DC12V" }, { id: "p", psu: "12V" }]), [], "มีหม้อแปลงแรงดันเดียวกันแล้ว");
eq(missingPsu([{ id: "a", need: "AC24V" }, { id: "p", psu: "DC12V" }]).length, 1, "หม้อแปลงคนละแรงดัน = ยังเตือน");

console.log(`pairs: ${n} checks passed`);
