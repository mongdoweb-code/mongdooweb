// สำนักงานใหญ่/สาขา พิมพ์ต่อท้ายชื่อลูกค้าในทุกเอกสาร (หน้าพิมพ์ + หัวหน้าเอกสาร)
// ลูกค้าที่เคยพิมพ์ "สาขา 00001" ไว้ในที่อยู่ → ย้ายมาหลังชื่อ และไม่ซ้ำในที่อยู่
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-br-c-${TAG}`;
const QT = `e2e-br-qt-${TAG}`;
const IV = `e2e-br-iv-${TAG}`;
const NAME = "บริษัท ทดสอบสาขา จำกัด";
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
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'COMPANY', $3, '0833333337', now())`, [CUST, `B${TAG.slice(-7)}`, NAME]);
  const snapOld = { name: NAME, kind: "PERSON", address: { line: "สาขา 00001 เลขที่ 111/1 หมู่ 3", sub: "กมลา", dist: "กะทู้", prov: "ภูเก็ต", zip: "83150" } };
  const snapCo = { name: NAME, kind: "COMPANY", branch: "สาขาที่ 00002", address: { line: "เลขที่ 9", sub: "กมลา", dist: "กะทู้", prov: "ภูเก็ต", zip: "83150" } };
  for (const [id, type, extra, snap] of [[QT, "QUOTATION", `"validUntil"`, snapOld], [IV, "INVOICE", `"dueDate"`, snapCo]] as const) {
    await q(
      `INSERT INTO "SalesDocument"(id, type, status, "issueDate", ${extra}, "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
       VALUES ($1, '${type}', 'DRAFT', now(), now() + interval '30 days', $2, $3, 50000, 50000, now())`,
      [id, CUST, JSON.stringify(snap)],
    );
    await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-B1','ไฟทดสอบสาขา','ชิ้น',1000,50000)`, [`${id}-1`, id]);
  }
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id = ANY($1)`, [[QT, IV]]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

test("สาขาต่อท้ายชื่อลูกค้า · ย้ายออกจากที่อยู่ · หัวหน้าเอกสาร", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/print/doc/${QT}`);
  const cust = page.locator(".pp-sheets .sheet .sh-cust").first();
  await expect(cust.locator(".cust-name")).toHaveText(`${NAME} (สาขาที่ 00001)`);
  await expect(cust).toContainText("ที่อยู่ เลขที่ 111/1 หมู่ 3 ต.กมลา อ.กะทู้ จ.ภูเก็ต 83150");
  await expect(cust).not.toContainText("สาขา 00001");

  await page.goto(`/admin/print/doc/${IV}`);
  const cust2 = page.locator(".pp-sheets .sheet .sh-cust").first();
  await expect(cust2.locator(".cust-name .cust-br")).toHaveText("(สาขาที่ 00002)");
  await expect(cust2.getByText("สาขาที่ 00002")).toHaveCount(1);

  await page.goto(`/admin/docs/INVOICE/${IV}`);
  await expect(page.locator(".page-head p").nth(1)).toContainText(`${NAME} (สาขาที่ 00002)`);
});
