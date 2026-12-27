// หน้าแรก: แถบตัวเลขใต้สไลด์ (หมวดสินค้า · IP68 · 50,000 ชม. · DC12V) ถูกเอาออกตามที่เจ้าของร้านขอ (2026-12-27)
import { expect, test } from "@playwright/test";

test("ใต้สไลด์หน้าแรกไม่มีแถบตัวเลข และสไลด์ยังทำงาน", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("section.hero")).toBeVisible();
  await expect(page.locator("section.hero")).not.toContainText("ชม. อายุหลอด");
  await expect(page.locator(".hero-stats-band")).toHaveCount(0);
  await expect(page.locator("#sNext")).toBeVisible();
});
