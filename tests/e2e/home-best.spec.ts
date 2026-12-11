// หน้าแรก "สินค้าขายดี": แสดงไม่เกิน 12 รายการ (3 แถว × 4) · JSON-LD ตรงกับที่แสดง · "ดูทั้งหมด" ไปหน้าสินค้าเรียงตามขายดี
import { expect, test } from "@playwright/test";

test("สินค้าขายดีหน้าแรก ≤ 12 รายการ + ลิงก์ดูทั้งหมด", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("#prodGrid > .prod-card");
  await expect(cards.first()).toBeAttached();
  const n = await cards.count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(12);
  await expect(page.locator("#products .link-more")).toHaveAttribute("href", "/products?sort=best");
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  const list = ld.map((t) => { try { return JSON.parse(t); } catch { return null; } }).find((j) => j && j["@type"] === "ItemList");
  if (list) expect(list.itemListElement.length).toBe(n);
});
