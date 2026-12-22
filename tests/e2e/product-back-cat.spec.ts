// หน้าแก้ไขสินค้า: แถบย้อนกลับ "สินค้าทั้งหมด › หมวดของสินค้า" → รายการสินค้ากรองตามหมวดหลัก · สินค้าใหม่ไม่มีปุ่มหมวด
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test("ปุ่มย้อนกลับไปหมวดสินค้า", async ({ page }) => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const [p] = (await c.query(`SELECT p.id, c.id cid, c."nameTh" FROM "Product" p JOIN "Category" c ON c.id = p."categoryId" ORDER BY p."createdAt" LIMIT 1`)).rows;
  await c.end();
  await login(page);
  await page.goto(`/admin/products/${p.id}`);
  const back = page.locator("[data-back-cat]");
  await expect(back).toHaveText(`← ${p.nameTh}`);
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/admin/products\\?cat=${p.cid}`));
  await expect(page.locator("#cat")).toHaveValue(p.cid);
  await page.goto("/admin/products/new");
  await expect(page.locator("[data-back-nav] a")).toHaveCount(1);
});
