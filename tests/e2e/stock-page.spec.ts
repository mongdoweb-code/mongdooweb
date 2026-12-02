// หน้าสต็อก (แบบเดียวกับหน้าสินค้า): ค้นหา · กรองหมวด · ยอดรวม · เลือกหลายรายการ รับของเข้า/ปรับราคา/ปรับ± ต้องมีเหตุผล
// · แท็บยังไม่นับสต็อก → เริ่มนับหลายรายการ · ส่งออก CSV ตามตัวกรอง
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";

async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const TAG = Date.now().toString(36).slice(-5).toUpperCase();
const SKU = `E2E-STK-${TAG}`;
const IDS = [`e2e-stk-${TAG}-a`, `e2e-stk-${TAG}-b`, `e2e-stk-${TAG}-c`];
let cat = { id: "", slug: "" };

test.beforeAll(async () => {
  [cat] = await q<{ id: string; slug: string }>(`SELECT id, slug FROM "Category" WHERE "isActive" ORDER BY "sortOrder" LIMIT 1`);
  const rows: [string, string, number, boolean, number][] = [[IDS[0], `${SKU}-A`, 10, true, 100000], [IDS[1], `${SKU}-B`, 3, true, 20000], [IDS[2], `${SKU}-C`, 0, false, 50000]];
  for (const [id, sku, stock, track, price] of rows) {
    await q(
      `INSERT INTO "Product" (id, sku, slug, name, "priceSatang", "categoryId", "trackStock", stock, "inStock", "isActive", "sortOrder", "lightColor", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,false,999999,'ANY',now())`,
      [id, sku, id, `สินค้าสต็อกทดสอบ ${sku}`, price, cat.id, track, stock],
    );
  }
});
test.afterAll(async () => {
  await q(`DELETE FROM "Product" WHERE id = ANY($1)`, [IDS]);
});
const prod = async (id: string) => (await q<{ stock: number; priceSatang: number; trackStock: boolean }>(`SELECT stock, "priceSatang", "trackStock" FROM "Product" WHERE id=$1`, [id]))[0];

test("สต็อก: ค้นหา กรอง ยอดรวม แก้หลายรายการ และส่งออก", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto(`/admin/stock?q=${SKU}&cat=${cat.id}`);
  const rows = page.locator("#stockTbl tbody tr" + V);
  await expect(rows).toHaveCount(2);
  await expect(page.locator("[data-stock-sum]" + V)).toContainText("13");
  await expect(page.locator("[data-stock-tab=untracked] em" + V)).toHaveText("1");

  // รับของเข้า +5 ทั้งสองรายการ
  await page.locator("#bulkAll" + V).check();
  await page.locator("#bulkOp" + V).selectOption("stockAdd");
  await page.locator("[data-bulk-qty]" + V).fill("5");
  await page.locator('#bulkForm input[name="note"]' + V).fill(`PO-${TAG}`);
  await page.locator("#bulkForm button[type=submit]" + V).click();
  await expect.poll(async () => (await prod(IDS[0])).stock, { timeout: 15_000 }).toBe(15);
  expect((await prod(IDS[1])).stock).toBe(8);
  const mv = await q<{ reason: string; ref: string }>(`SELECT reason, ref FROM "StockMovement" WHERE "productId"=$1 ORDER BY "createdAt" DESC LIMIT 1`, [IDS[0]]);
  expect(mv[0]).toEqual({ reason: "RESTOCK", ref: `PO-${TAG}` });

  // ปรับ ± ต้องมีเหตุผล
  await page.goto(`/admin/stock?q=${SKU}`);
  await page.locator("#bulkAll" + V).check();
  await page.locator("#bulkOp" + V).selectOption("stockAdj");
  await page.locator("[data-bulk-qty]" + V).fill("-1");
  await page.locator("#bulkForm button[type=submit]" + V).click();
  await expect(page.locator("#bulkForm [role=alert]" + V)).toContainText("เหตุผล");

  // ปรับราคา +10%
  await page.locator("#bulkOp" + V).selectOption("price");
  await page.locator('#bulkForm select[name="priceMode"]' + V).selectOption("pct");
  await page.locator('#bulkForm input[name="priceValue"]' + V).fill("10");
  await page.locator("#bulkForm button[type=submit]" + V).click();
  await expect.poll(async () => (await prod(IDS[0])).priceSatang, { timeout: 15_000 }).toBe(110000);
  expect((await prod(IDS[1])).priceSatang).toBe(22000);

  // แท็บยังไม่นับสต็อก → เริ่มนับ 4 ชิ้น
  await page.goto(`/admin/stock?tab=untracked&q=${SKU}`);
  await expect(page.locator("#stockTbl tbody tr" + V)).toHaveCount(1);
  await page.locator("#bulkAll" + V).check();
  await page.locator("#bulkOp" + V).selectOption("stockTrack");
  await page.locator("[data-bulk-qty]" + V).fill("4");
  await page.locator("#bulkForm button[type=submit]" + V).click();
  await expect.poll(async () => (await prod(IDS[2])).trackStock, { timeout: 15_000 }).toBe(true);
  expect((await prod(IDS[2])).stock).toBe(4);

  // ส่งออก CSV ตามตัวกรอง
  const res = await page.request.get(`/admin/stock/export?q=${SKU}`);
  expect(res.status()).toBe(200);
  const csv = (await res.text()).replace(/^﻿/, "");
  expect(csv.split(/\r?\n/)[0]).toMatch(/^sku,name,category,unit,stock,price,stock_value/);
  for (const s of ["A", "B", "C"]) expect(csv).toContain(`${SKU}-${s}`);
});
