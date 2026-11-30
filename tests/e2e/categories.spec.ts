// หมวดสินค้าทั้งหมด: หน้า /categories · เมนู "หมวดสินค้า" คลิก = ไปหน้านี้ (ชี้เมาส์ยังเปิดเมนูเลื่อนลง) · ลิงก์ "หมวดสินค้าทั้งหมด" ในหมวดหมู่ยอดนิยม
import { expect, test } from "@playwright/test";

test("หน้าหมวดสินค้าทั้งหมด + ลิงก์จากเมนูและหน้าแรก", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/categories");
  await expect(page.locator("h1")).toHaveText("หมวดสินค้าทั้งหมด");
  const cards = page.locator(".acat-card");
  expect(await cards.count()).toBeGreaterThan(0);
  const href = await cards.first().getAttribute("href");
  expect(href).toMatch(/^\/category\//);
  expect((await request.get(href!)).status()).toBe(200);
  await expect(cards.first()).toContainText("รายการ");

  // เมนู "หมวดสินค้า": ชี้ = เปิดเมนูเลื่อนลง · คลิก = ไปหน้าหมวดสินค้าทั้งหมด (ชื่อเมนูเดิม)
  await page.goto("/products");
  const trigger = page.locator("#megaBtn");
  await expect(trigger).toHaveAttribute("href", "/categories");
  await expect(trigger.locator(".t")).toHaveText("หมวดสินค้า");
  await trigger.hover();
  await expect(page.locator("#navMega")).toHaveClass(/open/);
  await expect(page.locator('#megaPanel a[href="/categories"]')).toBeVisible();
  await trigger.click();
  await expect(page).toHaveURL(/\/categories$/);

  // หน้าแรก: ส่วนหมวดหมู่ยอดนิยม → "หมวดสินค้าทั้งหมด"
  await page.goto("/");
  const more = page.locator('[data-home="popular"] a.link-more');
  if (await more.count()) {
    await expect(more).toHaveText("หมวดสินค้าทั้งหมด");
    await expect(more).toHaveAttribute("href", "/categories");
  }
});

test("จอสัมผัส: แตะ หมวดสินค้า ครั้งแรก = เปิดเมนู · แตะซ้ำ = ไปหน้าหมวดสินค้าทั้งหมด", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto("/products");
  await page.locator("#megaBtn").tap();
  await expect(page.locator("#navMega")).toHaveClass(/open/);
  await expect(page).toHaveURL(/\/products/);
  await page.locator("#megaBtn").tap();
  await expect(page).toHaveURL(/\/categories$/);
  await ctx.close();
});
