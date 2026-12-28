// คำอธิบายหมวด: พิมพ์ในตัวแก้ไขข้อความ (ตัวหนา) + สวิตช์แสดงบนหน้าหมวด → หน้าหมวดแสดงกล่องคำอธิบาย (อ่านต่อ/ย่อ)
// สวิตช์ "คำอธิบาย" ในรายการหมวดซ่อน/แสดงได้ทันที · HTML อันตรายถูกตัด · meta description ใช้ข้อความล้วน
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CAT = `e2e-catdesc-${TAG}`;
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const row = async () => (await q<{ description: string | null; descOn: boolean }>(`SELECT description, "descOn" FROM "Category" WHERE id=$1`, [CAT]))[0];

test.beforeAll(async () => {
  await q(`INSERT INTO "Category"(id, slug, "nameTh", "nameEn", icon, "sortOrder", "showOnHome") VALUES ($1,$1,$2,'E2E Desc','deco',99997,false)`, [CAT, `หมวดคำอธิบาย ${TAG}`]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "Category" WHERE id=$1`, [CAT]);
});

test("พิมพ์คำอธิบาย + ตัวหนา → บันทึก → หน้าหมวดแสดง · สวิตช์ในรายการซ่อนได้", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/categories`);
  await expect(page.locator(`tr[data-id="${CAT}"] [data-desc-add]`)).toBeVisible();
  await page.goto(`/admin/categories?edit=${CAT}`);
  const ed = page.getByRole("textbox", { name: "คำอธิบายหมวด" });
  await ed.click();
  await page.keyboard.type("จำหน่ายโคมไฟคุณภาพสูง ");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("รับประกัน 1 ปี");
  await page.keyboard.press("Control+b");
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(`บรรทัดที่ ${i + 2} รายละเอียดเพิ่มเติมของหมวดนี้`);
  }
  await expect(page.locator("[data-desc-on]")).toBeChecked();
  await page.getByRole("button", { name: "บันทึกหมวด" }).click();
  await expect.poll(async () => (await row()).description ?? "").toContain("<b>รับประกัน 1 ปี</b>");

  // หน้าร้าน: กล่องคำอธิบาย ยาว → ย่อไว้ + อ่านต่อ
  await page.goto(`/category/${CAT}`);
  const box = page.locator("[data-cat-intro]");
  await expect(box).toBeVisible();
  await expect(box.locator("b")).toHaveText("รับประกัน 1 ปี");
  const more = box.locator("[data-cat-intro-more]");
  await expect(more).toHaveText(/อ่านต่อ/);
  const h1 = (await box.boundingBox())!.height;
  await more.click();
  await expect(more).toHaveText(/ย่อข้อความ/);
  await expect(more).toHaveAttribute("aria-expanded", "true");
  expect((await box.boundingBox())!.height).toBeGreaterThan(h1 + 40);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /^จำหน่ายโคมไฟคุณภาพสูง รับประกัน 1 ปี/);

  // รายการหมวด: สวิตช์ "คำอธิบาย" → ซ่อน
  await page.goto(`/admin/categories`);
  const sw = page.locator(`tr[data-id="${CAT}"] button[aria-label="คำอธิบาย หมวดคำอธิบาย ${TAG}"]` + V);
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await sw.click();
  await expect.poll(async () => (await row()).descOn).toBe(false);
  await expect(async () => {
    await page.goto(`/category/${CAT}`);
    await expect(page.locator("h1")).toContainText(`หมวดคำอธิบาย ${TAG}`);
    await expect(page.locator("[data-cat-intro]")).toHaveCount(0, { timeout: 1500 });
  }).toPass({ timeout: 15000 });
});

test("HTML อันตรายถูกตัด และข้อความว่าง = ไม่มีคำอธิบาย", async ({ page }) => {
  await login(page);
  await q(`UPDATE "Category" SET "descOn"=true WHERE id=$1`, [CAT]);
  await page.goto(`/admin/categories?edit=${CAT}`);
  // โหมด HTML ของตัวแก้ไข
  await page.locator("#catDesc button[aria-label='แก้เป็นโค้ด HTML']").click();
  await page.getByRole("textbox", { name: "คำอธิบายหมวด (HTML)" }).fill('<p>สั้น ๆ<script>alert(1)</script><img src="x" onerror="alert(1)"></p>');
  await page.getByRole("button", { name: "บันทึกหมวด" }).click();
  await expect.poll(async () => (await row()).description ?? "").toContain("สั้น ๆ");
  const d = (await row()).description!;
  expect(d).not.toContain("script");
  expect(d).not.toContain("onerror");
  // DB เปลี่ยนก่อนล้างหน้าเก่าเล็กน้อย → เปิดใหม่ได้จนหน้าอัปเดต (ถ้าหน้าเก่าค้างจริงต้องไม่ผ่าน)
  await expect(async () => {
    await page.goto(`/category/${CAT}`);
    await expect(page.locator("[data-cat-intro]")).toContainText("สั้น ๆ", { timeout: 1500 });
  }).toPass({ timeout: 15000 });
  await expect(page.locator("[data-cat-intro-more]")).toHaveCount(0);

  await page.goto(`/admin/categories?edit=${CAT}`);
  await page.locator("#catDesc button[aria-label='แก้เป็นโค้ด HTML']").click();
  await page.getByRole("textbox", { name: "คำอธิบายหมวด (HTML)" }).fill("<p><br></p>");
  await page.getByRole("button", { name: "บันทึกหมวด" }).click();
  await expect.poll(async () => (await row()).description).toBeNull();
});
