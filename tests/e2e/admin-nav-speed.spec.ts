// หลังร้านเร็วขึ้น (2026-12-23): ลิงก์ไม่ prefetch (AdminLink) · กดเมนูแล้วแถบโหลด NavProgress ขึ้นทันทีจนหน้าใหม่มา
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("กดเมนู = 1 คำขอ ไม่ยิง prefetch หน้าอื่น + แถบโหลดขึ้นระหว่างรอ", async ({ page }) => {
  await login(page);
  await page.goto("/admin/dashboard");
  await page.waitForLoadState("networkidle");
  const prefetch: string[] = [];
  page.on("request", (r) => { if (r.headers()["next-router-prefetch"]) prefetch.push(r.url()); });
  // หน่วงคำตอบของหน้าที่กด 1.5 วิ เพื่อเห็นแถบโหลด
  await page.route(/\/admin\/customers\?_rsc=/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await page.locator('.side a[href="/admin/customers"]').first().click();
  await expect(page.locator("[data-nav-progress]")).toHaveAttribute("data-nav-progress", "on");
  await page.waitForURL(/\/admin\/customers$/);
  await expect(page.locator("[data-nav-progress]")).toHaveAttribute("data-nav-progress", "off");
  await page.waitForLoadState("networkidle");
  expect(prefetch).toEqual([]);
});
