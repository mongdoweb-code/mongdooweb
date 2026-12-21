// หน้าต่าง "เลือกสินค้า" (แบบ B): หมวดเป็นชิปเรียงต่อกันขึ้นบรรทัดใหม่เอง ไม่มีแถบเลื่อนซ้ายขวา ไม่มีหัวข้อกลุ่ม
// + กรองหมวด / เฉพาะที่มีสต็อก / เรียงชื่อ-ราคา / แถบสินค้าที่เลือก · มือถือ: 2 แถวแรก + "ดูหมวดทั้งหมด"
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const N = 14;
const cat = (i: number) => `e2e-ppc-${TAG}-${i}`;
const NAME = (i: number) => `หมวดทดสอบชิปยาวพอสมควร ${i} ${TAG}`;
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
  for (let i = 0; i < N; i++) {
    await q(`INSERT INTO "Category"(id, slug, "nameTh", "nameEn", icon, "sortOrder", "showOnHome") VALUES ($1,$1,$2,'E2E PPC','deco',99990,false)`, [cat(i), NAME(i)]);
    // หมวด 0 มี 2 ชิ้น (ชิ้นหนึ่งสต็อก 0) เพื่อทดสอบการเรียงและกรองสต็อก
    const n = i === 0 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      await q(
        `INSERT INTO "Product" (id, sku, slug, name, "priceSatang", "inStock", "trackStock", stock, images, "categoryId", "sortOrder", "updatedAt")
         VALUES ($1,$2,$1,$3,$4,true,true,$5,'{}',$6,99990,now())`,
        [`${cat(i)}-p${k}`, `PPC-${TAG}-${i}-${k}`, `${k ? "ก" : "ข"}สินค้าชิป ${i}-${k} ${TAG}`, k ? 50000 : 90000, k ? 0 : 5, cat(i)],
      );
    }
  }
});
test.afterAll(async () => {
  await q(`DELETE FROM "Product" WHERE id LIKE $1`, [`e2e-ppc-${TAG}-%`]);
  await q(`DELETE FROM "Category" WHERE id LIKE $1`, [`e2e-ppc-${TAG}-%`]);
});

test("คอมพิวเตอร์: ชิปหมวดขึ้นบรรทัดใหม่ ไม่มีแถบเลื่อน · กรอง/เรียง/สต็อก/แถบที่เลือก", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  await page.goto("/admin/docs/QUOTATION/new/edit");
  await page.getByRole("button", { name: "+ เลือกสินค้า", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "เลือกสินค้า" });
  const cats = dlg.locator("#pp-cats");
  await expect(cats.locator(`[data-pp-cat="${NAME(N - 1)}"]`)).toBeVisible();
  // ทุกชิปอยู่ในกรอบ (ขึ้นบรรทัดใหม่ ไม่ล้นแนวนอน) และไม่มีหัวข้อกลุ่ม
  const m = await cats.evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, rows: new Set([...el.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().top))).size, other: [...el.children].filter((c) => c.tagName !== "BUTTON").length }));
  expect(m.over).toBeLessThanOrEqual(0);
  expect(m.rows).toBeGreaterThan(1);
  expect(m.other).toBe(0);
  await expect(dlg.locator("[data-pp-more]")).toBeHidden();

  // หมวด 0 (2 ชิ้น) มาก่อนหมวดที่มี 1 ชิ้น
  const c0 = cats.locator(`[data-pp-cat="${NAME(0)}"]`);
  await expect(c0.locator("span")).toHaveText("2");
  await c0.click();
  await expect(c0).toHaveAttribute("aria-pressed", "true");
  await expect(dlg.locator(".pp-row")).toHaveCount(2);
  // เรียงตามชื่อ: "ก…" มาก่อน "ข…" · ราคา: 500 ก่อน 900
  await dlg.locator('[data-pp-sort="name"]').click();
  await expect(dlg.locator(".pp-row").first()).toContainText(`กสินค้าชิป 0-1`);
  await dlg.locator('[data-pp-sort="price"]').click();
  await expect(dlg.locator(".pp-row").first()).toContainText("฿500.00");
  // เฉพาะที่มีสต็อก: ชิ้นสต็อก 0 หายไป และจำนวนในชิปลดลง
  await dlg.locator("[data-pp-instock]").check();
  await expect(dlg.locator(".pp-row")).toHaveCount(1);
  await expect(c0.locator("span")).toHaveText("1");
  // เลือก → แถบสินค้าที่เลือก + เอาออกได้
  await dlg.locator(".pp-row").first().getByRole("checkbox").check();
  await expect(dlg.locator("[data-pp-tray] .pp-chip")).toHaveCount(1);
  await expect(dlg.getByRole("button", { name: "เพิ่ม 1 รายการ" })).toBeEnabled();
  await dlg.locator("[data-pp-tray] .pp-chip button").click();
  await expect(dlg.locator("[data-pp-tray]")).toHaveCount(0);
  // คลิกหมวดเดิมอีกครั้ง = กลับเป็นทุกหมวด
  await c0.click();
  await expect(cats.locator('[data-pp-cat=""]')).toHaveAttribute("aria-pressed", "true");
});

test("มือถือ: ชิปหมวด 2 แถวแรก + ดูหมวดทั้งหมด · ไม่ล้นจอ", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/admin/docs/QUOTATION/new/edit");
  await page.getByRole("button", { name: "+ เลือกสินค้า", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "เลือกสินค้า" });
  const cats = dlg.locator("#pp-cats");
  const more = dlg.locator("[data-pp-more]");
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  const h1 = (await cats.boundingBox())!.height;
  expect(h1).toBeLessThanOrEqual(84);
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => (await cats.boundingBox())!.height).toBeGreaterThan(h1 + 20);
  await cats.locator(`[data-pp-cat="${NAME(N - 1)}"]`).click();
  await expect(dlg.locator(".pp-row")).toHaveCount(1);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "false");
});
