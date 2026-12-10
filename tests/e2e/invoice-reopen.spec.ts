// ใบแจ้งหนี้: "ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม" (กฎ ก — แก้ได้แม้รับชำระบางส่วนแล้ว, เจ้าของร้านเลือก 2026-12-10)
// ชำระครบ = แก้ไม่ได้ · เปิดแก้ → กำลังแก้ไข + รับชำระไม่ได้ → ยอดใหม่ต้อง ≥ ที่รับแล้ว → ออกใหม่เลขเดิม (ครั้งที่ 1) ใบเสร็จเดิมไม่เปลี่ยน
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-ivre-c-${TAG}`;
const IV = `e2e-ivre-iv-${TAG}`;
const IV2 = `e2e-ivre-iv2-${TAG}`;
const RC = `e2e-ivre-rc-${TAG}`;
const PAY = `e2e-ivre-p-${TAG}`;
const IV_NO = `IVE2ER-${TAG}`;
const IV2_NO = `IVE2EP-${TAG}`;
const RC_NO = `RCE2ER-${TAG}`;
const V = ":visible";

async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const ivInsert = (id: string, no: string, status: string, paid: number) =>
  q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "dueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "paidSatang", "updatedAt")
     VALUES ($1, 'INVOICE', $2, $3, now(), now() + interval '7 days', $4, '{"name":"ลูกค้าทดสอบแก้ใบแจ้งหนี้"}', 100000, 100000, $5, now())`,
    [id, status, no, CUST, paid],
  );
test.beforeAll(async () => {
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบแก้ใบแจ้งหนี้', '0833333338', now())`, [CUST, `V${TAG.slice(-7)}`]);
  // ใบแจ้งหนี้ 1,000 บาท รับชำระงวดแรก 400 แล้ว (ใบเสร็จ RC)
  await ivInsert(IV, IV_NO, "PARTIAL", 40000);
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-IVR','ไฟทดสอบแก้ใบแจ้งหนี้','ชิ้น',1000,100000)`, [`${IV}-1`, IV]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "sourceId", "updatedAt")
     VALUES ($1, 'RECEIPT', 'ISSUED', $2, now(), $3, '{"name":"ลูกค้าทดสอบแก้ใบแจ้งหนี้"}', 40000, 40000, $4, now())`,
    [RC, RC_NO, CUST, IV],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'ชำระงวดที่ 1','งวด',1000,40000)`, [`${RC}-1`, RC]);
  await q(`INSERT INTO "DocPayment"(id, "invoiceId", "receiptId", "paidAt", "amountSatang", method) VALUES ($1,$2,$3,now(),40000,'โอนเงิน')`, [PAY, IV, RC]);
  // ใบแจ้งหนี้ที่ชำระครบแล้ว
  await ivInsert(IV2, IV2_NO, "PAID", 100000);
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'สินค้าชำระครบ','ชิ้น',1000,100000)`, [`${IV2}-1`, IV2]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id = ANY($1)`, [[RC, IV, IV2]]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

const priceInput = (page: Page) => page.locator(".de-line" + V).first().locator(".ln-nums input").nth(2);
const ivRow = async () => (await q<{ status: string; editingAt: Date | null; revision: number; grandSatang: number; paidSatang: number; docNo: string }>(`SELECT status, "editingAt", revision, "grandSatang", "paidSatang", "docNo" FROM "SalesDocument" WHERE id=$1`, [IV]))[0];

test("ชำระครบแล้ว: ตัวเลือกแก้เลขเดิมถูกปิดพร้อมเหตุผล + หน้าแก้ไขแจ้งในหน้า", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/docs/INVOICE/${IV2}`);
  await page.locator("[data-void-open]").click();
  const edit = page.locator("[data-void-mode=edit]");
  await expect(edit).toContainText("ชำระครบแล้ว");
  await expect(edit.locator("input")).toBeDisabled();
  await page.goto(`/admin/docs/INVOICE/${IV2}/edit`);
  await expect(page.locator("[data-edit-block]")).toContainText("ชำระครบแล้ว");
});

test("เปิดแก้ → กำลังแก้ไข (รับชำระไม่ได้) → ยอดต่ำกว่าที่รับแล้วไม่ผ่าน → ออกใหม่เลขเดิม", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  await page.locator("[data-void-open]").click();
  await expect(page.locator("[data-void-mode=edit] input")).toBeChecked();
  await page.locator("[data-void-chip]", { hasText: "วันครบกำหนดผิด" }).click();
  await page.locator("[data-void-submit]").click();
  await page.waitForURL(/\/edit\?reopened=1/);
  await expect(page.locator("[data-reissue]")).toContainText("ออกใบแจ้งหนี้อีกครั้ง");
  await expect(page.locator("[data-reopen-min]")).toBeVisible();
  let r = await ivRow();
  expect(r.status).toBe("PARTIAL");
  expect(r.editingAt).not.toBeNull();

  // หน้าเอกสาร: แถบกำลังแก้ไข + ปิดฟอร์มรับชำระ + แท็บกำลังแก้ไข
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  await expect(page.locator("[data-rc-editing]")).toContainText("วันครบกำหนดผิด");
  await expect(page.locator(".dv-title .ds-editing")).toHaveText("กำลังแก้ไข");
  await expect(page.locator("[data-pay-locked]")).toBeVisible();
  await page.goto(`/admin/docs/INVOICE?tab=editing&q=${encodeURIComponent(TAG)}`);
  await expect(page.locator(`.doc-tbl tr:has-text("${IV_NO}")${V}`)).toHaveCount(1);
  await page.goto(`/admin/docs/INVOICE?tab=partial&q=${encodeURIComponent(TAG)}`);
  await expect(page.locator(`.doc-tbl tr:has-text("${IV_NO}")${V}`)).toHaveCount(0);

  // ยอดใหม่ 300 < รับแล้ว 400 → ไม่ผ่าน
  await page.goto(`/admin/docs/INVOICE/${IV}/edit`);
  await priceInput(page).fill("300");
  await page.locator("[data-reissue]").click();
  await expect(page.locator(".login-err, [role=alert]").filter({ hasText: "ไม่น้อยกว่ายอดที่รับชำระแล้ว" }).first()).toBeVisible();
  expect((await ivRow()).grandSatang).toBe(100000);

  await priceInput(page).fill("1500");
  await page.locator("[data-reissue]").click();
  await page.waitForURL(/edited=1/);
  r = await ivRow();
  expect(r).toMatchObject({ docNo: IV_NO, status: "PARTIAL", revision: 1, grandSatang: 150000, paidSatang: 40000, editingAt: null });
  // ใบเสร็จเดิมไม่เปลี่ยน
  const rc = (await q<{ grandSatang: number; status: string }>(`SELECT "grandSatang", status FROM "SalesDocument" WHERE id=$1`, [RC]))[0];
  expect(rc).toEqual({ grandSatang: 40000, status: "ISSUED" });
  // ฟอร์มรับชำระกลับมา + พิมพ์ "ครั้งที่ 1" + ดูฉบับก่อนแก้ไข
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  await expect(page.locator("[data-pay-locked]")).toHaveCount(0);
  await page.goto(`/admin/print/doc/${IV}`);
  await expect(page.locator(".sheet .sh-rev").first()).toHaveText("ครั้งที่ 1");
  await page.goto(`/admin/docs/INVOICE/${IV}`);
  const href = await page.locator("[data-old-copy]").first().getAttribute("href");
  await page.goto(href!);
  await expect(page.locator(".sheet .sh-mark.old").first()).toBeVisible();
  await expect(page.locator(".sheet").last()).toContainText("1,000.00");
});
