// สินค้าอยู่ได้หลายหมวด (src/lib/product-cats.ts) + คูปองเฉพาะหมวดนับหมวดเพิ่มเติม
import assert from "node:assert/strict";
import { EXTRA_CATS_MAX, allCategoryIds, inCategory, parseExtraCats, productInCategory } from "../../src/lib/product-cats";
import { evaluateCoupon } from "../../src/lib/coupon-calc";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq([inCategory({ catId: "a" }, "a"), inCategory({ catId: "a", cats: ["b"] }, "b"), inCategory({ catId: "a", cats: ["b"] }, "c")], [true, true, false], "inCategory");
eq(allCategoryIds("a", ["b", "a", "b", "c"]), ["a", "b", "c"], "หลักก่อน ไม่ซ้ำ");
eq(parseExtraCats('["x","p","x","y"]', "p"), ["x", "y"], "ตัดหมวดหลัก/ซ้ำ");
eq(parseExtraCats("x,y", "p"), ["x", "y"], "คั่นด้วยจุลภาค");
eq(parseExtraCats('["bad id!", 5]', "p"), ["5"], "รูปแบบ id");
eq(parseExtraCats(JSON.stringify(Array.from({ length: 20 }, (_, i) => `c${i}`)), "p").length, EXTRA_CATS_MAX, "จำกัดจำนวน");
eq(productInCategory("c1"), { OR: [{ categoryId: "c1" }, { extraCats: { some: { id: "c1" } } }] }, "เงื่อนไข Prisma");

// คูปองเฉพาะหมวด "garden": สินค้าหลัก pool แต่ตั้ง garden เป็นหมวดเพิ่มเติม = ร่วมรายการ
const rule = { code: "X", kind: "PERCENT" as const, value: 1000, minOrderSatang: 0, maxDiscountSatang: null, startsAt: null, endsAt: null, categoryIds: ["garden"], isActive: true };
const r = evaluateCoupon(rule as Parameters<typeof evaluateCoupon>[0], [
  { categoryId: "pool", lineSatang: 100000, extraCategoryIds: ["garden"] },
  { categoryId: "pool", lineSatang: 50000 },
]);
eq(r.ok && r.eligibleSatang, 100000, "คูปองเฉพาะหมวดนับหมวดเพิ่มเติม");
console.log(`product-cats: ${n} ผ่าน`);
