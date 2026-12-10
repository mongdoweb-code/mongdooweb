// กล่อง "ช่องทางชำระเงิน" 3 แบบ (A กะทัดรัด · B บัญชีวางคู่กัน · C มินิมอล) — เลือกใน ตั้งค่าร้าน → เอกสารขาย
// มีผลกับหน้าพิมพ์ใบแจ้งหนี้/ใบเสนอราคา · โลโก้ธนาคารจริง (svg.bk-logo) ทั้งเอกสาร หน้าชำระเงิน และหน้าใบสั่งซื้อลูกค้า
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login, V } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const IV = `e2e-pbs-${TAG}`;
const CUST = `e2e-pbs-c-${TAG}`;
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
let before = "A";
test.beforeAll(async () => {
  before = (await q<{ s: string }>(`SELECT "payBoxStyle" s FROM "ShopSetting" WHERE id='shop'`))[0].s;
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบรูปแบบกล่องชำระ', '0833333337', now())`, [CUST, `P${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "docNo", "issueDate", "dueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
     VALUES ($1, 'INVOICE', 'ISSUED', $3, now(), now() + interval '7 days', $2, '{"name":"ลูกค้าทดสอบรูปแบบกล่องชำระ"}', 1055000, 1055000, now())`,
    [IV, CUST, `IVE2E-${TAG}`],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-PB1','ไฟทดสอบรูปแบบกล่อง','ชิ้น',1000,1055000)`, [`${IV}-1`, IV]);
});
test.afterAll(async () => {
  await q(`UPDATE "ShopSetting" SET "payBoxStyle"=$1 WHERE id='shop'`, [before]);
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [IV]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

async function printedBox(page: Page) {
  await page.goto(`/admin/print/doc/${IV}`);
  const box = page.locator(":is(.pv-sheets, .pp-sheets) .sheet .sh-ivpay").first();
  await expect(box).toBeVisible();
  return box;
}

test("ตั้งค่าร้าน: เลือกแบบ B แล้วใบแจ้งหนี้พิมพ์แบบ B พร้อมโลโก้ธนาคารจริง", async ({ page }) => {
  const banks = (await q<{ b: { bank: string }[] }>(`SELECT "bankAccounts" b FROM "ShopSetting" WHERE id='shop'`))[0].b ?? [];
  await login(page);
  await page.goto("/admin/settings?tab=all");
  const field = page.locator("#payBoxStyle" + V);
  await field.scrollIntoViewIfNeeded();
  await expect(field.locator("[data-pay-style-opt]")).toHaveCount(3);
  // ตัวอย่างแต่ละแบบใช้ HTML เอกสารจริง
  for (const k of ["A", "B", "C"]) await expect(field.locator(`[data-pay-style-opt="${k}"] .sh-ivpay.pb-${k}`)).toHaveCount(1);
  if (banks.length) await expect(field.locator('[data-pay-style-opt="A"] svg.bk-logo')).toHaveCount(banks.length);
  await field.locator('[data-pay-style-opt="B"]').click();
  await expect(field.locator('[data-pay-style-opt="B"]')).toHaveClass(/\bon\b/);
  await page.locator("button[type=submit]:has-text('บันทึกการตั้งค่า')" + V).first().click();
  await expect.poll(async () => (await q<{ s: string }>(`SELECT "payBoxStyle" s FROM "ShopSetting" WHERE id='shop'`))[0].s).toBe("B");

  const box = await printedBox(page);
  await expect(box).toHaveAttribute("data-pay-style", "B");
  if (banks.length) {
    await expect(box.locator(".bk-list li svg.bk-logo")).toHaveCount(banks.length);
    // แบบ B: บัญชีวางคู่กัน (2 คอลัมน์)
    if (banks.length >= 2) {
      const [a, b] = await box.locator(".bk-list li").evaluateAll((els) => els.slice(0, 2).map((e) => e.getBoundingClientRect().top));
      expect(Math.abs(a - b)).toBeLessThan(2);
    }
  }
});

test("แบบ A/B/C: กล่องเตี้ยกว่าแบบเดิม (≤ 32 มม.) และแบบ C ไม่มีกรอบ", async ({ page }) => {
  await login(page);
  for (const st of ["A", "B", "C"]) {
    await q(`UPDATE "ShopSetting" SET "payBoxStyle"=$1 WHERE id='shop'`, [st]);
    const box = await printedBox(page);
    await expect(box).toHaveAttribute("data-pay-style", st);
    const mm = await box.evaluate((e) => e.getBoundingClientRect().height / (96 / 25.4) / (e.closest(".sheet")!.getBoundingClientRect().width / e.closest<HTMLElement>(".sheet")!.offsetWidth));
    expect(mm, `ความสูงกล่องแบบ ${st}`).toBeLessThan(32);
    if (st === "C") expect(await box.evaluate((e) => getComputedStyle(e).borderLeftStyle)).toBe("none");
  }
});

test("หน้าชำระเงินใช้โลโก้ธนาคารจริง", async ({ page }) => {
  const banks = (await q<{ b: { bank: string }[] }>(`SELECT "bankAccounts" b FROM "ShopSetting" WHERE id='shop'`))[0].b ?? [];
  test.skip(!banks.length, "ร้านยังไม่มีบัญชีธนาคาร");
  const html = await (await page.request.get("/checkout")).text();
  expect(html).toContain("bk-logo");
});
