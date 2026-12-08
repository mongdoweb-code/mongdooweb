// ใบแจ้งหนี้: กล่องตั้งค่า "ข้อมูลการชำระเงินบนเอกสาร" ในหน้าเอกสาร — แสดง/ซ่อน เงื่อนไขการชำระเงิน และกล่องช่องทางชำระเงิน (QR + บัญชี) แยกกัน
// ค่าเริ่มต้น = แสดงทั้งคู่ · มีผลกับหน้าพิมพ์และลิงก์ลูกค้า
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const IV = `e2e-ivbox-${TAG}`;
const CUST = `e2e-ivbox-c-${TAG}`;
const TERMS = "*โอนเงินก่อนส่งสินค้า ทดสอบ";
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
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบกล่องชำระ', '0833333336', now())`, [CUST, `B${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "issueDate", "dueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "paymentTerms", "updatedAt")
     VALUES ($1, 'INVOICE', 'DRAFT', now(), now() + interval '7 days', $2, '{"name":"ลูกค้าทดสอบกล่องชำระ"}', 59000, 59000, $3, now())`,
    [IV, CUST, TERMS],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-B1','ไฟทดสอบกล่องชำระ','ชิ้น',1000,59000)`, [`${IV}-1`, IV]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [IV]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

async function printed(page: Page) {
  await page.goto(`/admin/print/doc/${IV}`);
  const sheet = page.locator(".sheet").last();
  await expect(sheet).toBeVisible();
  return { terms: await sheet.getByText(TERMS).count(), pay: await page.locator(".sheet .sh-ivpay").count() };
}
async function setBoxes(page: Page, terms: "show" | "hide", pay: "show" | "hide") {
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  const f = page.locator("#ivBoxForm");
  await f.locator(`input[name=showTerms][value=${terms}]`).check();
  await f.locator(`input[name=showPayBox][value=${pay}]`).check();
  await f.locator("[data-iv-box-save]").click();
  await expect.poll(async () => (await q<{ t: boolean; p: boolean }>(`SELECT "showTerms" t, "showPayBox" p FROM "SalesDocument" WHERE id=$1`, [IV]))[0]).toEqual({ t: terms === "show", p: pay === "show" });
}

test("ค่าเริ่มต้นแสดงทั้งคู่ · ซ่อน/แสดงแยกกันได้ และหน้าพิมพ์ตาม", async ({ page }) => {
  await login(page);
  expect(await printed(page)).toEqual({ terms: 1, pay: 1 });
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  await expect(page.locator("#ivBoxForm input[name=showTerms][value=show]")).toBeChecked();
  await expect(page.locator("#ivBoxForm input[name=showPayBox][value=show]")).toBeChecked();

  await setBoxes(page, "show", "hide");
  expect(await printed(page)).toEqual({ terms: 1, pay: 0 });
  await setBoxes(page, "hide", "show");
  expect(await printed(page)).toEqual({ terms: 0, pay: 1 });
  await setBoxes(page, "hide", "hide");
  expect(await printed(page)).toEqual({ terms: 0, pay: 0 });
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  await expect(page.locator("#ivBoxForm input[name=showTerms][value=hide]")).toBeChecked();
  await setBoxes(page, "show", "show");
  expect(await printed(page)).toEqual({ terms: 1, pay: 1 });
});
