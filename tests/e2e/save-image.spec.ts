// ปุ่ม "บันทึกไฟล์ภาพ" ถัดจาก "พิมพ์ / บันทึก PDF": หน้าละ 1 ไฟล์ PNG (ชื่อ = เลขที่เอกสาร) · JPG จากเมนู ▾ · บันทึกประวัติในเอกสาร
// ใบปะหน้า A6 = ใบละไฟล์
import { expect, test, type Download } from "@playwright/test";
import fs from "node:fs";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-simg-c-${TAG}`;
const QT = `e2e-simg-qt-${TAG}`;
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
/** ขนาดรูปจากไฟล์ PNG (IHDR) หรือ JPG (SOF) */
function imgSize(buf: Buffer) {
  if (buf.subarray(1, 4).toString() === "PNG") return { type: "png", w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  expect(buf[0]).toBe(0xff);
  expect(buf[1]).toBe(0xd8);
  let i = 2;
  while (i < buf.length) {
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc2) return { type: "jpg", h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("not an image");
}
const read = async (d: Download) => fs.readFileSync((await d.path())!);

test.beforeAll(async () => {
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบบันทึกรูป', '0833333337', now())`, [CUST, `S${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "issueDate", "validUntil", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
     VALUES ($1, 'QUOTATION', 'DRAFT', now(), now() + interval '30 days', $2, '{"name":"ลูกค้าทดสอบบันทึกรูป","address":{"line":"1 ถนนทดสอบ","subdistrict":"","district":"เมือง","province":"นนทบุรี","zip":"11000"},"phone":"0833333337"}', 50000, 50000, now())`,
    [QT, CUST],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-S1','ไฟทดสอบบันทึกรูป','ชิ้น',1000,50000)`, [`${QT}-1`, QT]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [QT]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

test("หน้าพิมพ์เอกสาร: ปุ่มบันทึกไฟล์ภาพอยู่หลังปุ่มพิมพ์ · PNG ขนาด A4 · JPG · ประวัติ", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/print/doc/${QT}`);
  const bar = page.locator(".pp-bar");
  await expect(bar.locator(".pp-hint").first()).toContainText("หน้า A4");
  // ลำดับปุ่ม: พิมพ์ / บันทึก PDF → บันทึกไฟล์ภาพ
  const order = await bar.evaluate((el) => [...el.querySelectorAll("button")].map((b) => b.textContent?.trim() || b.getAttribute("aria-label")));
  const iPrint = order.findIndex((t) => t?.includes("พิมพ์ / บันทึก PDF"));
  expect(order[iPrint + 1]).toContain("บันทึกไฟล์ภาพ");

  const btn = page.locator("[data-save-image-btn]");
  await expect(btn).toBeEnabled();
  const [dl] = await Promise.all([page.waitForEvent("download"), btn.click()]);
  expect(dl.suggestedFilename()).toMatch(/^DRAFT-QUOTATION\.png$/);
  const png = imgSize(await read(dl));
  expect(png.type).toBe("png");
  expect(png.w).toBeGreaterThanOrEqual(1500); // ≥ 2× ของ 210 มม. (~794 px)
  expect(png.h / png.w).toBeGreaterThan(1.38);
  expect(png.h / png.w).toBeLessThan(1.45); // สัดส่วน A4 = 1.414
  await expect(page.locator("[data-save-image-msg]")).toContainText("บันทึก");

  // ต้นฉบับ + สำเนา = 2 หน้า → 2 ไฟล์ ต่อท้ายเลขหน้า
  await bar.locator(".chk-row input").check();
  await expect(bar.locator(".pp-hint").first()).toContainText("2 หน้า");
  const names: string[] = [];
  page.on("download", (d) => names.push(d.suggestedFilename()));
  await btn.click();
  await expect.poll(() => names.length).toBe(2);
  expect(names).toEqual(["DRAFT-QUOTATION-p1.png", "DRAFT-QUOTATION-p2.png"]);
  await bar.locator(".chk-row input").uncheck();

  // JPG จากเมนู ▾
  await page.locator("[data-save-image-more]").click();
  await expect(page.locator(".si-menu [data-si=png]")).toBeVisible();
  const [jd] = await Promise.all([page.waitForEvent("download"), page.locator(".si-menu [data-si=jpg]").click()]);
  expect(jd.suggestedFilename()).toBe("DRAFT-QUOTATION.jpg");
  expect(imgSize(await read(jd)).type).toBe("jpg");
  await expect(page.locator(".si-menu")).toHaveCount(0);

  // ประวัติเอกสาร
  await expect.poll(async () => (await q<{ note: string }>(`SELECT note FROM "SalesDocumentEvent" WHERE "documentId"=$1 AND type='PRINTED' ORDER BY "createdAt"`, [QT])).map((r) => r.note)).toEqual(expect.arrayContaining(["บันทึกไฟล์ภาพ PNG", "บันทึกไฟล์ภาพ JPG"]));

  // ปุ่มไม่ถูกพิมพ์ออก
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("[data-save-image]")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
});

test("ใบปะหน้า A6: ใบละไฟล์", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/print/labels?doc=${QT}&size=A6&boxes=2`);
  await expect(page.locator(".pp-sheets .label")).toHaveCount(2);
  const names: string[] = [];
  page.on("download", (d) => names.push(d.suggestedFilename()));
  await page.locator("[data-save-image-btn]").click();
  await expect.poll(() => names.length).toBe(2);
  expect(names[0]).toMatch(/^label.*-p1\.png$/);
});
