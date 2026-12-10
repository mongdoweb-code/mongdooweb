// โน้ตภายในร้าน = กระดาษโน้ตเหลือง (แบบ A, 2026-12-10): เพิ่ม/แก้ในหน้าเอกสาร · ป้าย 📝 ในรายการ · ไม่พิมพ์บนเอกสาร · ลบได้
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const QT = `e2e-inote-${TAG}`;
const QT_NO = `QTE2EN-${TAG}`;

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
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "validUntil", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
     VALUES ($1, 'QUOTATION', 'ISSUED', $2, now(), now() + interval '30 days', '{"name":"ลูกค้าทดสอบโน้ต"}', 10000, 10000, now())`,
    [QT, QT_NO],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'สินค้าทดสอบโน้ต','ชิ้น',1000,10000)`, [`${QT}-1`, QT]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [QT]);
});
const noteOf = async () => (await q<{ n: string | null }>(`SELECT "internalNote" n FROM "SalesDocument" WHERE id=$1`, [QT]))[0].n;

test("เพิ่ม → แสดงเด่นบนสุด → ป้ายในรายการ → ไม่พิมพ์ → แก้ → ลบ", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(`/admin/docs/QUOTATION/${QT}`);
  await page.locator("[data-inote-add]").click();
  await page.locator("[data-inote-input]").fill("ลูกค้าขอส่งก่อน 10 โมง\nโทรยืนยันก่อนส่ง");
  await page.locator("[data-inote-save]").click();
  const note = page.locator("[data-inote]");
  await expect(note.locator("[data-inote-text]")).toContainText("ลูกค้าขอส่งก่อน 10 โมง");
  expect(await noteOf()).toBe("ลูกค้าขอส่งก่อน 10 โมง\nโทรยืนยันก่อนส่ง");
  // อยู่บนสุดของแถบขวา (ก่อนการ์ดยอดเงิน) และเป็นสีเหลือง
  expect(await page.locator(".dv-side > :first-child").getAttribute("data-inote")).not.toBeNull();
  const bg = await note.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(255, 244, 184)");
  // ประวัติเอกสาร
  await expect(page.locator("body")).toContainText("โน้ตภายในร้าน: ลูกค้าขอส่งก่อน 10 โมง");

  // รายการ: ป้าย 📝
  await page.goto(`/admin/docs/QUOTATION?q=${encodeURIComponent(QT_NO)}`);
  await expect(page.locator(`tr:has-text("${QT_NO}") [data-dl-note]`).first()).toContainText("ลูกค้าขอส่งก่อน 10 โมง");

  // พิมพ์: ไม่มีโน้ต
  await page.goto(`/admin/print/doc/${QT}`);
  await expect(page.locator(".sheet").first()).toBeVisible();
  await expect(page.locator(".sheet").first()).not.toContainText("ลูกค้าขอส่งก่อน 10 โมง");

  // แก้ (Esc ยกเลิกไม่เปลี่ยน) แล้วลบ
  await page.goto(`/admin/docs/QUOTATION/${QT}`);
  await page.locator("[data-inote-edit]").click();
  await page.locator("[data-inote-input]").fill("ข้อความที่ไม่บันทึก");
  await page.locator("[data-inote-input]").press("Escape");
  await expect(page.locator("[data-inote-text]")).toContainText("ลูกค้าขอส่งก่อน 10 โมง");
  await page.locator("[data-inote-edit]").click();
  await page.locator("[data-inote-input]").fill("");
  await expect(page.locator("[data-inote-save]")).toHaveText("ลบโน้ต");
  await page.locator("[data-inote-save]").click();
  await expect(page.locator("[data-inote-add]")).toBeVisible();
  await expect.poll(noteOf).toBeNull();
});
