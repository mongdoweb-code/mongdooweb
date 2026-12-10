// ใบเสนอราคา: "ยกเลิกเพื่อแก้ไข · ใช้เลขที่เดิม" (ทำเหมือนใบเสร็จ/ใบแจ้งหนี้ 2026-12-10)
// มีเอกสารต่อเนื่อง = แก้ไม่ได้ · ตอบรับแล้ว → เปิดแก้ → ระหว่างแก้ซ่อนปุ่มตอบรับ/แปลง → ออกใหม่เลขเดิม (ครั้งที่ 1) กลับเป็นรอตอบรับ
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const QT = `e2e-qtre-${TAG}`;
const QT2 = `e2e-qtre2-${TAG}`;
const IV = `e2e-qtre-iv-${TAG}`;
const CUST = `e2e-qtre-c-${TAG}`;
const QT_NO = `QTE2ER-${TAG}`;
const QT2_NO = `QTE2EL-${TAG}`;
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
const qtInsert = (id: string, no: string, status: string) =>
  q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "validUntil", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "acceptedAt", "acceptedBy", "updatedAt")
     VALUES ($1, 'QUOTATION', $2, $3, now(), now() + interval '30 days', $6, '{"name":"ลูกค้าทดสอบแก้ใบเสนอราคา"}', 100000, 100000, $4, $5, now())`,
    [id, status, no, status === "ACCEPTED" ? new Date() : null, status === "ACCEPTED" ? "คุณทดสอบ" : null, CUST],
  );
test.beforeAll(async () => {
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบแก้ใบเสนอราคา', '0833333339', now())`, [CUST, `Q${TAG.slice(-7)}`]);
  await qtInsert(QT, QT_NO, "ACCEPTED");
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-QTR','ไฟทดสอบแก้ใบเสนอราคา','ชิ้น',1000,100000)`, [`${QT}-1`, QT]);
  // ใบเสนอราคาที่แปลงเป็นใบแจ้งหนี้แล้ว (ฉบับร่าง)
  await qtInsert(QT2, QT2_NO, "ACCEPTED");
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'สินค้าแปลงแล้ว','ชิ้น',1000,100000)`, [`${QT2}-1`, QT2]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "customerSnapshot", "subtotalSatang", "grandSatang", "sourceId", "updatedAt") VALUES ($1, 'INVOICE', 'DRAFT', '{"name":"ลูกค้าทดสอบแก้ใบเสนอราคา"}', 100000, 100000, $2, now())`,
    [IV, QT2],
  );
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id = ANY($1)`, [[IV, QT, QT2]]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

const priceInput = (page: Page) => page.locator(".de-line" + V).first().locator(".ln-nums input").nth(2);
const qtRow = async () => (await q<{ status: string; editingAt: Date | null; revision: number; grandSatang: number; acceptedAt: Date | null }>(`SELECT status, "editingAt", revision, "grandSatang", "acceptedAt" FROM "SalesDocument" WHERE id=$1`, [QT]))[0];

test("มีเอกสารต่อเนื่อง: ตัวเลือกแก้เลขเดิมถูกปิดพร้อมเหตุผล", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/docs/QUOTATION/${QT2}`);
  await page.locator("[data-void-open]").click();
  const edit = page.locator("[data-void-mode=edit]");
  await expect(edit).toContainText("เอกสารที่สร้างต่อ");
  await expect(edit.locator("input")).toBeDisabled();
});

test("ตอบรับแล้ว → ยกเลิกเพื่อแก้ไข → ระหว่างแก้ซ่อนปุ่ม → ออกใหม่เลขเดิม กลับเป็นรอตอบรับ", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(`/admin/docs/QUOTATION/${QT}`);
  await page.locator("[data-void-open]").click();
  await expect(page.locator("[data-void-mode=edit] input")).toBeChecked();
  await page.locator("[data-void-chip]", { hasText: "ลูกค้าขอปรับรายการ/จำนวน" }).click();
  await page.locator("[data-void-submit]").click();
  await page.waitForURL(/\/edit\?reopened=1/);
  await expect(page.locator("[data-reissue]")).toContainText("ออกใบเสนอราคาอีกครั้ง");
  let r = await qtRow();
  expect(r.status).toBe("ACCEPTED");
  expect(r.editingAt).not.toBeNull();

  // หน้าเอกสาร: แถบกำลังแก้ไข + ไม่มีปุ่มแปลง/ตอบรับ/มัดจำ + แท็บ
  await page.goto(`/admin/docs/QUOTATION/${QT}`);
  await expect(page.locator("[data-rc-editing]")).toContainText("ลูกค้าขอปรับรายการ/จำนวน");
  await expect(page.locator(".dv-title .ds-editing")).toHaveText("กำลังแก้ไข");
  await expect(page.locator(".dv-acts button", { hasText: "แปลงเป็นใบแจ้งหนี้" })).toHaveCount(0);
  await expect(page.locator("#depositSec details")).toHaveCount(0);
  await page.goto(`/admin/docs/QUOTATION?tab=editing&q=${encodeURIComponent(TAG)}`);
  await expect(page.locator(`.doc-tbl tr:has-text("${QT_NO}")${V}`)).toHaveCount(1);
  await page.goto(`/admin/docs/QUOTATION?tab=accepted&q=${encodeURIComponent(TAG)}`);
  await expect(page.locator(`.doc-tbl tr:has-text("${QT_NO}")${V}`)).toHaveCount(0);

  // แก้ราคา → ออกใหม่
  await page.goto(`/admin/docs/QUOTATION/${QT}/edit`);
  await priceInput(page).fill("1200");
  await page.locator("[data-reissue]").click();
  await page.waitForURL(/edited=1/);
  r = await qtRow();
  expect(r).toMatchObject({ status: "ISSUED", revision: 1, grandSatang: 120000, editingAt: null, acceptedAt: null });
  await expect(page.locator(".dv-title .dst")).toHaveText("รอตอบรับ");
  await expect(page.locator(".dv-acts button", { hasText: "แปลงเป็นใบแจ้งหนี้" })).toHaveCount(1);
  await page.goto(`/admin/print/doc/${QT}`);
  await expect(page.locator(".sheet .sh-rev").first()).toHaveText("ครั้งที่ 1");
  await page.goto(`/admin/docs/QUOTATION/${QT}`);
  const href = await page.locator("[data-old-copy]").first().getAttribute("href");
  await page.goto(href!);
  await expect(page.locator(".sheet .sh-mark.old").first()).toBeVisible();
  await expect(page.locator(".sheet").last()).toContainText("1,000.00");
});
