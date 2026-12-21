// รายการสินค้าในคำสั่งซื้อคลิกไปหน้าสินค้าได้: หลังบ้าน (ลิ้นชักคำสั่งซื้อ: รูป + ชื่อ → หน้าร้านแท็บใหม่, ดินสอ → แก้ไขสินค้า,
// รหัส + ราคาต่อหน่วย) · สินค้าที่ลบแล้ว = ข้อความธรรมดา + ป้าย "ลบสินค้าแล้ว" · ลูกค้า: /track และ /track/order ลิงก์หน้าร้าน
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const ID = `e2e-oil-${TAG}`;
const NO = `MDW-E2E-${TAG.slice(-6).toUpperCase()}`;
const PHONE = "0834567812";
const TOKEN = `oil${TAG}`.padEnd(43, "x").slice(0, 43);
let P: { id: string; slug: string; sku: string; name: string };
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
test.beforeAll(async () => {
  [P] = await q<typeof P>(`SELECT p.id, p.slug, p.sku, p.name FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
    WHERE p."isActive" AND NOT p."isService" AND c."isActive" AND p.sku IS NOT NULL ORDER BY p."createdAt" LIMIT 1`);
  await q(
    `INSERT INTO "Order" (id, "orderNo", status, "customerName", phone, "addressLine", subdistrict, district, province, "postalCode", "subtotalSatang", "shippingMethod", "shippingName", "shippingSatang", "totalSatang", "paidAt", "publicToken", "updatedAt")
     VALUES ($1,$2,'PAID','ลูกค้าทดสอบลิงก์สินค้า',$3,'1 ถนนทดสอบ','บางกรวย','บางกรวย','นนทบุรี','11130',59000,'std','ส่งธรรมดา',0,59000,now(),$4,now())`,
    [ID, NO, PHONE, TOKEN],
  );
  await q(`INSERT INTO "OrderItem" (id, "orderId", "productId", "nameSnapshot", "priceSatang", qty) VALUES ($1,$2,$3,$4,18000,2)`, [`${ID}-1`, ID, P.id, `${P.name} (ชื่อตอนสั่ง)`]);
  await q(`INSERT INTO "OrderItem" (id, "orderId", "productId", "nameSnapshot", "priceSatang", qty) VALUES ($1,$2,NULL,'สินค้าที่ถูกลบไปแล้ว',23000,1)`, [`${ID}-2`, ID]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "Order" WHERE id=$1`, [ID]);
});

test("ลิ้นชักคำสั่งซื้อ: ชื่อ/รูป → หน้าสินค้า (แท็บใหม่) · ดินสอ → แก้ไขสินค้า · สินค้าที่ลบแล้วไม่มีลิงก์", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto(`/admin?tab=ALL&open=${NO}`);
  const rows = page.locator(".drawer-panel .items .it-x");
  await expect(rows).toHaveCount(2);
  const r1 = rows.nth(0);
  const nm = r1.locator("a.it-nm[data-item-link=view]");
  await expect(nm).toContainText("(ชื่อตอนสั่ง)");
  await expect(nm).toHaveAttribute("href", `/product/${P.slug}`);
  await expect(nm).toHaveAttribute("target", "_blank");
  await expect(r1.locator("a.it-img")).toHaveAttribute("href", `/product/${P.slug}`);
  await expect(r1.locator(".it-sku")).toHaveText(P.sku);
  await expect(r1.locator(".sub")).toContainText("฿180/");
  await expect(r1.locator("a[data-item-edit]")).toHaveAttribute("href", `/admin/products/${P.id}`);
  // คลิกชื่อ = เปิดหน้าสินค้าในแท็บใหม่ (หน้าคำสั่งซื้อยังอยู่)
  const [tab] = await Promise.all([context.waitForEvent("page"), nm.click()]);
  await tab.waitForLoadState();
  expect(new URL(tab.url()).pathname).toBe(encodeURI(`/product/${P.slug}`).replace(/%25/g, "%"));
  await expect(tab.locator("h1")).toBeVisible();
  await tab.close();
  expect(page.url()).toContain(`open=${NO}`);

  const r2 = rows.nth(1);
  await expect(r2.locator("a")).toHaveCount(0);
  await expect(r2.locator("[data-item-gone]")).toHaveText("ลบสินค้าแล้ว");

  // มือถือ: แถวไม่ล้นจอ
  await page.setViewportSize({ width: 390, height: 844 });
  const over = await page.locator(".drawer-panel .items").evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test("ลูกค้า: /track และใบสั่งซื้อ /track/order ลิงก์ชื่อสินค้าไปหน้าร้าน · สินค้าที่ลบแล้วไม่มีลิงก์", async ({ page }) => {
  await page.goto(`/track?no=${NO}`);
  await page.fill("#phone", PHONE);
  await page.click(".track-form button[type=submit]");
  const links = page.locator("a.trk-pl[data-item-link]");
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute("href", `/product/${P.slug}`);
  await expect(page.getByText("สินค้าที่ถูกลบไปแล้ว", { exact: false })).toBeVisible();

  await page.goto(`/track/order/${NO}?t=${TOKEN}`);
  const a = page.locator(".os-items a.os-pl[data-item-link]");
  await expect(a).toHaveCount(1);
  await expect(a).toHaveAttribute("href", `/product/${P.slug}`);
  await expect(a).toHaveAttribute("target", "_blank");
  // ไม่ชี้ = สีเดียวกับข้อความในตาราง ไม่มีเส้นใต้
  await page.mouse.move(2, 2);
  const st = await a.evaluate((el) => ({ a: getComputedStyle(el).color, td: getComputedStyle(el.parentElement!).color, d: getComputedStyle(el).textDecorationLine }));
  expect(st.a).toBe(st.td);
  expect(st.d).toBe("none");
});
