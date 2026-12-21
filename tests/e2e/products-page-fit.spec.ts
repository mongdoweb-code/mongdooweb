// รอบตรวจหน้าสินค้า (2026-12-21): คำอธิบายที่มีข้อความยาวติดกัน (****, ลิงก์ยาว) ไม่ทำให้หน้าสินค้าบนมือถือเลื่อนข้าง
// · ตารางสินค้า/สต็อกพอดีกรอบที่ 1280 · มือถือเป็นการ์ดจัดช่อง (ปุ่มไม่ล้นขอบ) · หมวดหมู่บนมือถือชื่อไม่ทับปุ่มเลื่อน
// · ช่องติ๊กในฟอร์มขนาดปกติ · ฟอร์มลดราคาทั้งหมวด 2 คอลัมน์ มีระยะห่างระหว่างช่อง
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";
import { refreshStorefront } from "./storefront-fixtures";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const P = { id: `e2e-ppf-${TAG}`, sku: `E2E-PPF-${TAG}`, slug: `e2e-ppf-${TAG}`, name: `สินค้าทดสอบคำอธิบายยาว ${TAG}` };
const DESC = `<p>${"*".repeat(90)}</p><p>https://example.com/${"a".repeat(120)}</p><p>รายละเอียดปกติ</p>`;
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const pageOver = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeAll(async ({ browser }) => {
  const [cat] = await q<{ id: string }>(`SELECT id FROM "Category" WHERE "isActive" ORDER BY "sortOrder" LIMIT 1`);
  await q(
    `INSERT INTO "Product" (id, sku, slug, name, description, "priceSatang", "inStock", "isActive", images, "categoryId", "sortOrder", "updatedAt") VALUES ($1,$2,$3,$4,$5,12300,true,true,'{}',$6,970001,now())`,
    [P.id, P.sku, P.slug, P.name, DESC, cat.id],
  );
  await refreshStorefront(browser);
});
test.afterAll(async () => {
  await q(`DELETE FROM "Product" WHERE id=$1`, [P.id]);
});

test("หน้าสินค้าบนมือถือ: คำอธิบายที่มี **** / ลิงก์ยาวติดกัน ไม่ทำให้จอเลื่อนข้าง", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/product/${P.slug}`);
  await expect(page.locator(".prose-desc")).toContainText("รายละเอียดปกติ");
  expect(await pageOver(page)).toBeLessThanOrEqual(0);
  const wrap = await page.locator(".prose-desc").evaluate((el) => getComputedStyle(el).overflowWrap);
  expect(wrap).toBe("anywhere");
});

test("แล็ปท็อป 1280: ตารางสินค้าและสต็อกพอดีกรอบ (คอลัมน์การดำเนินการไม่โดนตัด)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  for (const [url, sel] of [["/admin/products", "#prodTbl"], ["/admin/stock", "#stockTbl"]] as const) {
    await page.goto(url);
    const wrap = page.locator(`.tbl-wrap:has(${sel})`);
    const d = await wrap.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(d, url).toBeLessThanOrEqual(0);
  }
});

test("มือถือ 390: สินค้า/สต็อกเป็นการ์ด ปุ่มอยู่ในจอ · หมวดหมู่ชื่อไม่ทับปุ่มเลื่อน", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto(`/admin/products?q=${P.sku}`);
  const row = page.locator("#prodTbl tbody tr").filter({ hasText: P.sku });
  await expect(row).toHaveCount(1);
  const r = await row.evaluate((tr) => {
    const box = (s: string) => tr.querySelector(s)!.getBoundingClientRect();
    return { ac: box("td.pc-ac").right, name: box("td.p-name").bottom, price: box("td.pc-price").top, img: box("td.pc-img").left, nameL: box("td.p-name").left };
  });
  expect(r.ac).toBeLessThanOrEqual(390);
  expect(r.price).toBeGreaterThanOrEqual(r.name);
  expect(r.nameL).toBeGreaterThan(r.img);
  expect(await pageOver(page)).toBeLessThanOrEqual(0);

  await page.goto("/admin/stock");
  const sr = page.locator("#stockTbl tbody tr").first();
  const ac = await sr.locator("td.pc-ac").evaluate((el) => el.getBoundingClientRect().right);
  expect(ac).toBeLessThanOrEqual(390);

  await page.goto("/admin/categories");
  const cr = page.locator("#catTbl tbody tr").first();
  const c = await cr.evaluate((tr) => {
    const n = tr.querySelector("td.cg-name")!.getBoundingClientRect();
    const o = tr.querySelector("td.cg-ord")!.getBoundingClientRect();
    const g = tr.querySelector("td.cg-grp") as HTMLElement;
    return { nameBottom: n.bottom, ordTop: o.top, grpH: g.getBoundingClientRect().height, grpLine: parseFloat(getComputedStyle(g).lineHeight) || 20 };
  });
  expect(c.ordTop).toBeGreaterThanOrEqual(c.nameBottom - 1);
  expect(c.grpH).toBeLessThan(c.grpLine * 2); // ชื่อกลุ่มอยู่บรรทัดเดียว (เดิมเรียงทีละตัวอักษร)
  expect(await pageOver(page)).toBeLessThanOrEqual(0);
});

test("ฟอร์ม: ช่องติ๊กขนาดปกติ (ซื้อคู่กัน) · ลดราคาทั้งหมวด 2 คอลัมน์และมีระยะห่าง", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  await page.goto("/admin/products/pairs");
  const sizes = await page.locator(".pv-src input[type=checkbox]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(sizes.length).toBeGreaterThan(0);
  for (const w of sizes) expect(w).toBeLessThanOrEqual(24);

  await page.goto("/admin/products/sale");
  const f = await page.locator("#catSaleForm").evaluate((form) => {
    const fields = [...form.querySelectorAll(".field")].map((e) => e.getBoundingClientRect());
    const rows = [...form.querySelectorAll(":scope > .two")].map((e) => e.getBoundingClientRect());
    return { sameRow: Math.abs(fields[0].top - fields[1].top) < 2, gap: rows[1].top - rows[0].bottom };
  });
  expect(f.sameRow).toBe(true);
  expect(f.gap).toBeGreaterThanOrEqual(10);
});
