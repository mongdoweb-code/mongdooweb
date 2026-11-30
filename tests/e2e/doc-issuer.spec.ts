// ผู้ออกเอกสาร: ตั้งในนามบุคคลในตัวแก้ไข → ตัวอย่าง A4 + หน้าเอกสารใช้ชื่อนั้น (ไม่มีโลโก้) · บันทึกไว้ในรายชื่อ ·
// แปลงใบเสนอราคา → ใบแจ้งหนี้ ใช้ผู้ออกเดิม · เอกสารใหม่เลือกจากรายชื่อ/กลับเป็นข้อมูลร้านได้
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-iss-c-${TAG}`;
const QT = `e2e-iss-qt-${TAG}`;
const NAME = `นายทดสอบ ผู้ออก${TAG.slice(-4)}`;
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
/** เลข 13 หลักที่ผ่านการตรวจหลักสุดท้าย */
const validId = (head12: string) => {
  const s = [...head12].reduce((a, d, i) => a + Number(d) * (13 - i), 0);
  return head12 + String((11 - (s % 11)) % 10);
};
let oldIssuers: unknown = [];
test.beforeAll(async () => {
  oldIssuers = (await q<{ d: unknown }>(`SELECT "docIssuers" d FROM "ShopSetting" WHERE id='shop'`))[0].d;
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบผู้ออก', '0833333334', now())`, [CUST, `I${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "issueDate", "validUntil", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
     VALUES ($1, 'QUOTATION', 'DRAFT', now(), now() + interval '30 days', $2, '{"name":"ลูกค้าทดสอบผู้ออก"}', 50000, 50000, now())`,
    [QT, CUST],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-I1','ไฟทดสอบผู้ออก','ชิ้น',1000,50000)`, [`${QT}-1`, QT]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id=$1 OR "sourceId"=$1`, [QT]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
  await q(`UPDATE "ShopSetting" SET "docIssuers"=$1::jsonb WHERE id='shop'`, [JSON.stringify(oldIssuers ?? [])]);
});

test("ตั้งผู้ออกเป็นบุคคล → ตัวอย่าง/หน้าเอกสารใช้ชื่อนี้ · บันทึกในรายชื่อ · แปลงเป็นใบแจ้งหนี้ใช้ผู้ออกเดิม", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto(`/admin/docs/QUOTATION/${QT}/edit`);
  const box = page.locator("[data-issuer-box]" + V);
  const shopName = (await page.locator(".sheet .sh-shoptx b" + V).first().innerText()).trim();
  await expect(async () => {
    await box.locator('[data-issuer-mode="custom"]').check();
    await expect(box.locator("[data-issuer-form]")).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await box.locator('[data-issuer-field="name"]').fill(NAME);
  await box.locator('[data-issuer-field="address"]').fill("99 หมู่ 1 ต.ทดสอบ อ.เมือง จ.นนทบุรี 11000");
  await box.locator('[data-issuer-field="phone"]').fill("081-234-5678");
  // เลขผิด → เตือนทันที · เลขถูก → หายเตือน
  await box.locator('[data-issuer-field="taxId"]').fill("1234567890123");
  await expect(box.getByRole("alert")).toContainText("ไม่ถูกต้อง");
  const id = validId("110170020703");
  await box.locator('[data-issuer-field="taxId"]').fill(id);
  await expect(box.getByRole("alert")).toHaveCount(0);
  // ตัวอย่าง A4: ชื่อผู้ออก · ไม่มีโลโก้ (ค่าเริ่มต้นของ "กำหนดเอง")
  const sheet = page.locator(".sheet" + V).first();
  await expect(sheet.locator(".sh-shoptx b")).toHaveText(NAME);
  await expect(sheet.locator(".sh-logo")).toHaveCount(0);
  await expect(sheet).toContainText(id.replace(/^(\d)(\d{4})(\d{5})(\d{2})(\d)$/, "$1-$2-$3-$4-$5"));
  await box.locator("[data-issuer-save]").check();
  await page.getByRole("button", { name: "บันทึกฉบับร่าง" }).click();
  await expect(page).toHaveURL(/saved=1/);
  const [row] = await q<{ i: { name: string; taxId: string; logo: boolean } }>(`SELECT issuer i FROM "SalesDocument" WHERE id=$1`, [QT]);
  expect(row.i).toMatchObject({ name: NAME, taxId: id, logo: false });
  const [st] = await q<{ d: { name: string }[] }>(`SELECT "docIssuers" d FROM "ShopSetting" WHERE id='shop'`);
  expect(st.d.some((x) => x.name === NAME)).toBe(true);
  await expect(page.locator(".sheet .sh-shoptx b" + V).first()).toHaveText(NAME);

  // ออกเลขที่ (จำลอง) → แปลงเป็นใบแจ้งหนี้: ผู้ออกเดิม
  await q(`UPDATE "SalesDocument" SET status='ISSUED', "docNo"=$2 WHERE id=$1`, [QT, `QTI${TAG.slice(-6)}`]);
  await page.reload();
  await page.getByRole("button", { name: "แปลงเป็นใบแจ้งหนี้" }).first().click();
  await expect(page).toHaveURL(/\/admin\/docs\/INVOICE\//);
  const [iv] = await q<{ i: { name: string } | null }>(`SELECT issuer i FROM "SalesDocument" WHERE "sourceId"=$1 AND type='INVOICE'`, [QT]);
  expect(iv.i?.name).toBe(NAME);
  await expect(page.locator(".sheet .sh-shoptx b" + V).first()).toHaveText(NAME);

  // ใบเสร็จใหม่: รายชื่อที่บันทึกไว้ให้เลือก · เลือกแล้วหัวเอกสารเปลี่ยน · กลับเป็นข้อมูลร้านได้
  await page.goto("/admin/docs/RECEIPT/new/edit");
  const box2 = page.locator("[data-issuer-box]" + V);
  const savedOpt = box2.locator(".iss-opt", { hasText: NAME }).locator("input");
  await expect(async () => {
    await savedOpt.check();
    await expect(page.locator(".sheet .sh-shoptx b" + V).first()).toHaveText(NAME, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await box2.locator('[data-issuer-mode="shop"]').check();
  await expect(page.locator(".sheet .sh-shoptx b" + V).first()).toHaveText(shopName);
});
