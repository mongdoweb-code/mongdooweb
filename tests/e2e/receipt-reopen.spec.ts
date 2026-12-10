// ใบเสร็จ: "ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม" (เจ้าของร้านเลือกแบบ A 2026-12-10)
// เปิดแก้ → สถานะ "กำลังแก้ไข" + ลายน้ำ → แก้ยอด → ออกใหม่เลขเดิม (ฉบับแก้ไขครั้งที่ 1) → ใบแจ้งหนี้ปรับยอดรับชำระ → ดูฉบับก่อนแก้ไข
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-rcre-c-${TAG}`;
const IV = `e2e-rcre-iv-${TAG}`;
const RC = `e2e-rcre-rc-${TAG}`;
const RC2 = `e2e-rcre-rc2-${TAG}`;
const PAY = `e2e-rcre-p-${TAG}`;
const IV_NO = `IVE2E-${TAG}`;
const RC_NO = `RCE2E-${TAG}`;
const RC2_NO = `RCE2EV-${TAG}`;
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
test.beforeAll(async () => {
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบแก้ใบเสร็จ', '0833333337', now())`, [CUST, `R${TAG.slice(-7)}`]);
  // ใบแจ้งหนี้ 1,000 บาท รับชำระงวดแรก 400 → ใบเสร็จ RC (ยอด 400)
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "dueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "paidSatang", "updatedAt")
     VALUES ($1, 'INVOICE', 'PARTIAL', $2, now(), now() + interval '7 days', $3, '{"name":"ลูกค้าทดสอบแก้ใบเสร็จ"}', 100000, 100000, 40000, now())`,
    [IV, IV_NO, CUST],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-RR','ไฟทดสอบแก้ใบเสร็จ','ชิ้น',1000,100000)`, [`${IV}-1`, IV]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "sourceId", "updatedAt")
     VALUES ($1, 'RECEIPT', 'ISSUED', $2, now(), $3, '{"name":"ลูกค้าทดสอบแก้ใบเสร็จ"}', 40000, 40000, $4, now())`,
    [RC, RC_NO, CUST, IV],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,NULL,'ชำระงวดที่ 1','งวด',1000,40000)`, [`${RC}-1`, RC]);
  await q(`INSERT INTO "DocPayment"(id, "invoiceId", "receiptId", "paidAt", "amountSatang", method) VALUES ($1,$2,$3,now(),40000,'โอนเงิน')`, [PAY, IV, RC]);
  // ใบเสร็จมี VAT = ใบกำกับภาษี → ใช้เลขเดิมไม่ได้
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "vatMode", "vatRateBp", "updatedAt")
     VALUES ($1, 'RECEIPT', 'ISSUED', $2, now(), $3, '{"name":"ลูกค้าทดสอบแก้ใบเสร็จ"}', 10700, 10700, 'INCLUSIVE', 700, now())`,
    [RC2, RC2_NO, CUST],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'สินค้า VAT','ชิ้น',1000,10700)`, [`${RC2}-1`, RC2]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id = ANY($1)`, [[RC, RC2, IV]]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

const priceInput = (page: Page) => page.locator(".de-line" + V).first().locator(".ln-nums input").nth(2);
const rcRow = async () => (await q<{ status: string; editingAt: Date | null; editReason: string | null; revision: number; grandSatang: number; docNo: string }>(`SELECT status, "editingAt", "editReason", revision, "grandSatang", "docNo" FROM "SalesDocument" WHERE id=$1`, [RC]))[0];

test("ใบกำกับภาษี (VAT): ตัวเลือกแก้เลขเดิมถูกปิดพร้อมเหตุผล", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/docs/RECEIPT/${RC2}`);
  await page.locator("[data-void-open]").click();
  const edit = page.locator("[data-void-mode=edit]");
  await expect(edit).toContainText("ใบกำกับภาษี");
  await expect(edit.locator("input")).toBeDisabled();
  await expect(page.locator("[data-void-mode=void] input")).toBeChecked();
});

test("ยกเลิกเพื่อแก้ไข → กำลังแก้ไข → ยกเลิกการแก้ไข คงฉบับเดิม", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/docs/RECEIPT/${RC}`);
  await page.locator("[data-void-open]").click();
  await expect(page.locator("[data-void-mode=edit] input")).toBeChecked();
  await page.locator("[data-void-chip]", { hasText: "ชื่อ/ที่อยู่ลูกค้าผิด" }).click();
  await expect(page.locator("#vReason")).toHaveValue("ชื่อ/ที่อยู่ลูกค้าผิด");
  await page.locator("[data-void-submit]").click();
  await page.waitForURL(/\/edit\?reopened=1/);
  await expect(page.locator("[data-reissue]")).toContainText(RC_NO);
  let r = await rcRow();
  expect(r.status).toBe("ISSUED");
  expect(r.editingAt).not.toBeNull();
  // หน้าเอกสาร: แถบกำลังแก้ไข + สถานะ + ลายน้ำ
  await page.goto(`/admin/docs/RECEIPT/${RC}`);
  await expect(page.locator("[data-rc-editing]")).toContainText("ชื่อ/ที่อยู่ลูกค้าผิด");
  await expect(page.locator(".dv-title .ds-editing")).toHaveText("กำลังแก้ไข");
  await expect(page.locator(":is(.pv-sheets, .pp-sheets) .sh-mark.edit").first()).toBeVisible();
  // รายการ: แท็บกำลังแก้ไข
  await page.goto(`/admin/docs/RECEIPT?tab=editing&q=${encodeURIComponent(TAG)}`);
  await expect(page.locator(`.doc-tbl tr:has-text("${RC_NO}")${V}`)).toHaveCount(1);
  // ลูกค้าไม่เห็นลายน้ำภายใน — ไม่ทดสอบลิงก์ token ที่นี่ · ยกเลิกการแก้ไข
  await page.goto(`/admin/docs/RECEIPT/${RC}`);
  await page.locator("[data-rc-editing] button", { hasText: "ยกเลิกการแก้ไข" }).click();
  await page.locator(".dlg-card button", { hasText: "คงฉบับเดิม" }).click();
  await expect(page.locator("[data-rc-editing]")).toHaveCount(0);
  r = await rcRow();
  expect(r.editingAt).toBeNull();
  expect(r.revision).toBe(0);
});

test("แก้ยอด → ออกใหม่เลขที่เดิม: ครั้งที่ 1 + ใบแจ้งหนี้ปรับยอด + ดูฉบับก่อนแก้ไข", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(`/admin/docs/RECEIPT/${RC}`);
  // แก้เลขเดิมโดยไม่เปิดแก้ก่อน → ถูกส่งกลับพร้อมคำแนะนำ
  await page.goto(`/admin/docs/RECEIPT/${RC}/edit`);
  await expect(page.locator("[data-edit-block]")).toContainText("ยกเลิกเพื่อแก้ไข");
  await page.locator("main a.btn", { hasText: "ไปหน้าใบเสร็จ" }).click();
  await page.locator("[data-void-open]").click();
  await page.locator("#vReason").fill("รายการ/ราคาผิด");
  await page.locator("[data-void-submit]").click();
  await page.waitForURL(/\/edit\?reopened=1/);
  // ยอดเกินยอดค้างของใบแจ้งหนี้ (รับได้สูงสุด 1,000) → ไม่ผ่าน
  await priceInput(page).fill("1200");
  await page.locator("[data-reissue]").click();
  await expect(page.locator(".login-err, [role=alert]").filter({ hasText: "เกินยอดค้าง" }).first()).toBeVisible();
  expect((await rcRow()).grandSatang).toBe(40000);
  await priceInput(page).fill("500");
  await page.locator("[data-reissue]").click();
  await page.waitForURL(/edited=1/);
  const r = await rcRow();
  expect(r).toMatchObject({ docNo: RC_NO, status: "ISSUED", revision: 1, grandSatang: 50000, editingAt: null });
  const iv = (await q<{ paidSatang: number; status: string }>(`SELECT "paidSatang", status FROM "SalesDocument" WHERE id=$1`, [IV]))[0];
  expect(iv).toEqual({ paidSatang: 50000, status: "PARTIAL" });
  expect((await q<{ a: number }>(`SELECT "amountSatang" a FROM "DocPayment" WHERE id=$1`, [PAY]))[0].a).toBe(50000);
  // ฉบับแก้ไขครั้งที่ 1 พิมพ์บนเอกสาร
  await page.goto(`/admin/print/doc/${RC}`);
  await expect(page.locator(".sheet .sh-rev").first()).toHaveText("ครั้งที่ 1");
  // ประวัติ: ลิงก์ฉบับก่อนแก้ไข → ยอดเดิม 400 + ลายน้ำ
  await page.goto(`/admin/docs/RECEIPT/${RC}`);
  const href = await page.locator("[data-old-copy]").first().getAttribute("href");
  expect(href).toContain("?ev=");
  await page.goto(href!);
  await expect(page.locator(".sheet .sh-mark.old").first()).toBeVisible();
  await expect(page.locator(".sheet").last()).toContainText("400.00");
  await expect(page.locator(".sheet .sh-rev")).toHaveCount(0);
});
