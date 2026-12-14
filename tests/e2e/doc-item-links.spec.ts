// คลิกรหัส/ชื่อสินค้าในเอกสาร (แบบ A ลิงก์ในตัว): หน้าดูเอกสาร → หน้าสินค้าบนเว็บ (แท็บใหม่) · Ctrl+คลิก = แก้ไขสินค้า
// ค่าส่ง/พิมพ์รายการเอง = ไม่มีลิงก์ · หน้าพิมพ์ไม่มีลิงก์ · ลูกค้า (/track/doc) เห็นเฉพาะลิงก์หน้าร้าน · ไม่เปลี่ยนหน้าตาตอนไม่ชี้
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-lnk-c-${TAG}`, QT = `e2e-lnk-qt-${TAG}`;
const TOKEN = (`lnk${TAG}`.padEnd(43, "x")).slice(0, 43);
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
    WHERE p."isActive" AND NOT p."isService" AND c."isActive" ORDER BY p."createdAt" LIMIT 1`);
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบลิงก์', '0833333337', now())`, [CUST, `L${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "validUntil", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "publicToken", "updatedAt")
     VALUES ($1, 'QUOTATION', 'ISSUED', $3, now(), now() + interval '30 days', $2, '{"name":"ลูกค้าทดสอบลิงก์"}', 63000, 63000, $4, now())`,
    [QT, CUST, `QTE2E${TAG.slice(-6)}`, TOKEN],
  );
  const item = (n: number, pid: string | null, sku: string, name: string) =>
    q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", "productId", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,$3,$4,$5,$6,'ชิ้น',1000,25000)`, [`${QT}-${n}`, QT, n, pid, sku, name]);
  await item(1, P.id, P.sku, P.name);
  await item(2, null, "MANUAL-1", "รายการพิมพ์เอง");
  await item(3, null, "Shipping", "ค่าส่งสินค้า");
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [QT]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

test("หน้าดูเอกสาร: รหัส + ชื่อเป็นลิงก์ (แท็บใหม่) · ชี้แถวแล้วเห็น · Ctrl+คลิก = แก้ไขสินค้า · รายการอื่นไม่มีลิงก์", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto(`/admin/docs/QUOTATION/${QT}`);
  const rows = page.locator(".pv-sheets .sh-tbl tbody tr");
  await expect(rows).toHaveCount(3);
  const r1 = rows.nth(0);
  await expect(r1).toHaveClass(/ln-row/);
  const sku = r1.locator("a.ln-a.ln-sku"), nm = r1.locator("a.ln-a.ln-nm");
  await expect(sku).toHaveText(P.sku);
  for (const a of [sku, nm]) {
    await expect(a).toHaveAttribute("href", `/product/${P.slug}`);
    await expect(a).toHaveAttribute("target", "_blank");
    await expect(a).toHaveAttribute("data-edit", `/admin/products/${P.id}`);
  }
  // ไม่ชี้ = ตัวอักษรปกติ (สีเดียวกับข้อความ ไม่มีเส้นใต้ ไม่มี ↗)
  await page.mouse.move(5, 5);
  const plain = await nm.evaluate((el) => ({ c: getComputedStyle(el).color, d: getComputedStyle(el).textDecorationLine, v: getComputedStyle(el.querySelector(".ln-ext")!).visibility }));
  expect(plain).toEqual({ c: "rgb(22, 22, 22)", d: "none", v: "hidden" });
  await nm.hover();
  await expect(nm).toHaveCSS("color", "rgb(194, 65, 12)");
  await expect(nm.locator(".ln-ext")).toBeVisible();
  // รายการพิมพ์เอง + ค่าส่ง = ไม่มีลิงก์
  await expect(rows.nth(1).locator("a")).toHaveCount(0);
  await expect(rows.nth(2).locator("a")).toHaveCount(0);

  // คลิกปกติ = หน้าสินค้าบนเว็บในแท็บใหม่
  const [shop] = await Promise.all([context.waitForEvent("page"), nm.click()]);
  await shop.waitForLoadState();
  expect(decodeURIComponent(new URL(shop.url()).pathname)).toBe(`/product/${P.slug}`);
  await shop.close();
  // Ctrl+คลิก = หน้าแก้ไขสินค้า
  const [edit] = await Promise.all([context.waitForEvent("page"), sku.click({ modifiers: ["Control"] })]);
  await edit.waitForLoadState();
  expect(new URL(edit.url()).pathname).toBe(`/admin/products/${P.id}`);
  await edit.close();
});

test("หน้าพิมพ์ไม่มีลิงก์ · ตัวอย่างในตัวแก้ไขมีลิงก์ · ลูกค้าเห็นเฉพาะลิงก์หน้าร้าน", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/print/doc/${QT}`);
  await expect(page.locator(".pp-sheets .sh-tbl tbody tr").first()).toContainText(P.name.slice(0, 10));
  await expect(page.locator(".pp-sheets a.ln-a")).toHaveCount(0);

  await page.goto(`/admin/docs/QUOTATION/${QT}/edit`);
  await expect(page.locator(".de-pv .sh-tbl a.ln-nm").first()).toHaveAttribute("href", `/product/${P.slug}`);

  await page.goto(`/track/doc/${QT}?t=${TOKEN}`);
  const a = page.locator(".sh-tbl a.ln-nm").first();
  await expect(a).toHaveAttribute("href", `/product/${P.slug}`);
  await expect(a).not.toHaveAttribute("data-edit", /./);
  await expect(page.locator(".sh-tbl a.ln-a")).toHaveCount(2);
});
