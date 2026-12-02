// สินค้าอยู่ได้หลายหมวด: เลือกหมวดเพิ่มเติมในหน้าแก้ไขสินค้า → หน้าหมวดนั้นมีสินค้า · รายการหลังบ้านกรองหมวดเจอ
// · ตั้งหมวดเพิ่มเติมเป็นหมวดหลัก (สลับ) · แก้หลายรายการ: เอาออก/เพิ่มเข้า · คืนค่าเดิม
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";

async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const extras = async (id: string) => (await q<{ A: string }>(`SELECT "A" FROM "_ProductExtraCategory" WHERE "B"=$1 ORDER BY "A"`, [id])).map((r) => r.A);

test("เลือกหมวดเพิ่มเติม → แสดงในหลายหมวด", async ({ page }) => {
  // สินค้าทดสอบ (เปิดขาย) + หมวดอื่นที่เปิดอยู่
  const [p] = await q<{ id: string; slug: string; sku: string; categoryId: string }>(
    `SELECT p.id, p.slug, p.sku, p."categoryId" FROM "Product" p JOIN "Category" c ON c.id=p."categoryId" WHERE p."isActive" AND NOT p."isService" AND c."isActive" AND p.sku LIKE 'E2E-%' ORDER BY p."sortOrder" DESC LIMIT 1`,
  );
  const [other] = await q<{ id: string; slug: string; nameTh: string }>(`SELECT id, slug, "nameTh" FROM "Category" WHERE "isActive" AND id<>$1 ORDER BY "sortOrder" DESC LIMIT 1`, [p.categoryId]);
  const before = await extras(p.id);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto(`/admin/products/${p.id}`);
    const box = page.locator("[data-extra-cats]" + V);
    await box.locator("[data-xc-add]").click();
    await box.locator("[data-xc-q]").fill(other.nameTh.slice(0, 4));
    await box.locator(`[data-xc-opt="${other.id}"]`).check();
    await expect(box.locator(`[data-xc-chip="${other.id}"]`)).toBeVisible();
    await page.locator('button[type=submit]:has-text("บันทึก")' + V).first().click();
    await expect.poll(() => extras(p.id), { timeout: 20_000 }).toContain(other.id);

    // หน้าหมวดเพิ่มเติมมีสินค้านี้
    await expect.poll(async () => { await page.goto(`/category/${other.slug}?per=36`); return page.locator(`a[href="/product/${encodeURIComponent(p.slug)}"], a[href="/product/${p.slug}"]`).count(); }, { timeout: 20_000 }).toBeGreaterThan(0);
    // หลังบ้าน: กรองหมวดนั้นเจอ + แสดง "+ หมวด"
    await page.goto(`/admin/products?cat=${other.id}&q=${encodeURIComponent(p.sku)}`);
    await expect(page.locator("[data-xcats]" + V).first()).toContainText(other.nameTh);

    // แก้หลายรายการ: เอาออกจากหมวดเพิ่มเติม
    await page.locator(`input[name="ids"][value="${p.id}"]` + V).check();
    await page.locator("#bulkOp" + V).selectOption("removeCat");
    await page.locator('#bulkForm select[name="categoryId"]' + V).selectOption(other.id);
    await page.locator('#bulkForm button[type=submit]' + V).click();
    await expect.poll(() => extras(p.id), { timeout: 20_000 }).not.toContain(other.id);
    // เพิ่มกลับ
    await page.goto(`/admin/products?q=${encodeURIComponent(p.sku)}`);
    await page.locator(`input[name="ids"][value="${p.id}"]` + V).check();
    await page.locator("#bulkOp" + V).selectOption("addCat");
    await page.locator('#bulkForm select[name="categoryId"]' + V).selectOption(other.id);
    await page.locator('#bulkForm button[type=submit]' + V).click();
    await expect.poll(() => extras(p.id), { timeout: 20_000 }).toContain(other.id);

    // สลับเป็นหมวดหลัก (ยังไม่บันทึก) → หมวดหลักในช่องเปลี่ยน + หมวดเดิมกลายเป็นหมวดเพิ่มเติม
    await page.goto(`/admin/products/${p.id}`);
    await box.locator(`[data-xc-chip="${other.id}"] .xc-up`).click();
    await expect(page.locator("#categoryId" + V)).toHaveValue(other.id);
    await expect(box.locator(`[data-xc-chip="${p.categoryId}"]`)).toBeVisible();
  } finally {
    await q(`DELETE FROM "_ProductExtraCategory" WHERE "B"=$1`, [p.id]);
    for (const c of before) await q(`INSERT INTO "_ProductExtraCategory" ("A","B") VALUES ($1,$2)`, [c, p.id]);
  }
});
