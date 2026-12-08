// รูปสินค้าหน้ารายการ: พิมพ์เฉพาะใบเสนอราคา · ใบแจ้งหนี้ (และเอกสารบัญชีอื่น) เป็นตัวอักษรล้วนตามมาตรฐานสากล
// ทั้งหน้าพิมพ์ และตัวแก้ไข (ไม่มีช่องเลือกรูป)
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-noimg-c-${TAG}`;
const QT = `e2e-noimg-qt-${TAG}`;
const IV = `e2e-noimg-iv-${TAG}`;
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
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบไม่มีรูป', '0833333336', now())`, [CUST, `N${TAG.slice(-7)}`]);
  for (const [id, type, extra] of [[QT, "QUOTATION", `"validUntil"`], [IV, "INVOICE", `"dueDate"`]] as const) {
    await q(
      `INSERT INTO "SalesDocument"(id, type, status, "issueDate", ${extra}, "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
       VALUES ($1, '${type}', 'DRAFT', now(), now() + interval '30 days', $2, '{"name":"ลูกค้าทดสอบไม่มีรูป"}', 58000, 58000, now())`,
      [id, CUST],
    );
    await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-N1','ไฟทดสอบไม่มีรูป','ชิ้น',1000,50000)`, [`${id}-1`, id]);
    await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,2,'Shipping','ค่าส่งสินค้า','กล่อง',1000,8000)`, [`${id}-2`, id]);
  }
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id = ANY($1)`, [[QT, IV]]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

test("ใบเสนอราคามีรูป · ใบแจ้งหนี้ไม่มีรูปทั้งหน้าพิมพ์และตัวแก้ไข", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/print/doc/${QT}`);
  await expect(page.locator(".pp-sheets .sh-tbl .it-img img").first()).toBeVisible();

  await page.goto(`/admin/print/doc/${IV}`);
  await expect(page.locator(".pp-sheets .sh-tbl tbody tr").first()).toContainText("ไฟทดสอบไม่มีรูป");
  await expect(page.locator(".sh-tbl .it-img")).toHaveCount(0);

  await page.goto(`/admin/docs/INVOICE/${IV}/edit`);
  await expect(page.locator(".de-lines.no-img .de-line")).toHaveCount(2);
  await expect(page.locator(".de-line .ln-img-btn")).toHaveCount(0);
  await expect(page.locator(".de-pv .sh-tbl .it-img")).toHaveCount(0);

  await page.goto(`/admin/docs/QUOTATION/${QT}/edit`);
  await expect(page.locator(".de-line .ln-img-btn")).toHaveCount(2);
});
