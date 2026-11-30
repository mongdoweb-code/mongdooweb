// รีวิวหน้าร้าน (ค่าเริ่มต้น = ปิด): ปิด → หน้าสินค้าไม่มีส่วนรีวิว · ไม่มีเรียงตามคะแนน · API ไม่รับรีวิว · เปิดจากหลังบ้าน → กลับมาแสดง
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

test("ปิด/เปิดรีวิวหน้าร้านจากหลังบ้าน", async ({ page, request }) => {
  const [{ v: old }] = await q<{ v: boolean }>(`SELECT "reviewsOn" v FROM "ShopSetting" WHERE id='shop'`);
  const [prod] = await q<{ slug: string }>(`SELECT p.slug FROM "Product" p JOIN "Category" c ON c.id = p."categoryId" WHERE p."isActive" AND NOT p."isService" AND c."isActive" AND p."variantGroupId" IS NULL ORDER BY p."sortOrder" LIMIT 1`);
  try {
    await login(page);
    const flip = async (want: boolean) => {
      await page.goto("/admin/reviews");
      const box = page.locator("[data-reviews-onoff]" + V);
      const isOn = (await box.getAttribute("class"))?.includes(" on");
      if (!!isOn !== want) {
        await box.locator("button[type=submit]").click();
        await expect(page).toHaveURL(new RegExp(`done=reviews-${want ? "on" : "off"}`));
      }
      await expect(box).toContainText(want ? "เปิดอยู่" : "ปิดอยู่");
    };
    await flip(false);
    const pdp = `/product/${encodeURIComponent(prod.slug)}`;
    await expect.poll(async () => { await page.goto(pdp); return page.locator("#reviews").count(); }, { timeout: 20_000 }).toBe(0);
    await expect(page.getByText("รีวิวจากผู้ซื้อจริง")).toHaveCount(0);
    await page.goto("/products");
    await page.locator(".stb-sel").first().click();
    await expect(page.locator(".stb-menu a", { hasText: "คะแนนรีวิว" })).toHaveCount(0);
    const res = await request.post("/api/reviews", { multipart: { product: prod.slug, orderNo: "MDW-000000-0000", phone: "0800000000", rating: "5", body: "ทดสอบรีวิวขณะปิด" } });
    expect(res.status()).toBe(403);

    await flip(true);
    await expect.poll(async () => { await page.goto(pdp); return page.locator("#reviews").count(); }, { timeout: 20_000 }).toBe(1);
    await expect(page.locator("#reviews")).toContainText("รีวิวจากผู้ซื้อจริง");
  } finally {
    await q(`UPDATE "ShopSetting" SET "reviewsOn"=$1 WHERE id='shop'`, [old]);
  }
});
