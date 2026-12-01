// หน้าคำสั่งซื้อ: สวิตช์ ซ่อน/แสดง กราฟยอดขาย 7 วัน และรายละเอียดใต้การ์ดยอดรวม — เปลี่ยนทันที + จำค่าเมื่อเปิดหน้าใหม่
import { expect, test } from "@playwright/test";
import { V, login } from "./helpers";

test("ซ่อน/แสดง กราฟยอดขาย + รายละเอียดยอดรวม (จำค่า)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto("/admin");
  const chart = page.locator(".chart-panel" + V);
  const stats = page.locator("[data-doc-sum] .dsum-stats" + V);
  const swChart = page.locator('[data-ov="chart"]' + V);
  const swSum = page.locator('[data-ov="sum"]' + V);
  await expect(chart).toBeVisible();
  await expect(stats).toBeVisible();
  await expect(swChart).toHaveAttribute("aria-checked", "true");
  await expect(async () => {
    await swChart.click();
    await expect(chart).toBeHidden({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await swSum.click();
  await expect(stats).toBeHidden();
  await expect(swChart).toContainText("ซ่อนกราฟยอดขาย 7 วัน");
  // เปิดหน้าใหม่: ยังซ่อนอยู่ (ไม่กระพริบ — server อ่านคุกกี้)
  await page.reload();
  await expect(page.locator("#page-orders")).toHaveAttribute("data-hide-chart", "");
  await expect(chart).toBeHidden();
  await expect(stats).toBeHidden();
  await expect(page.locator("[data-doc-sum] .dsum-amt" + V)).toBeVisible(); // ยอดรวมหลักยังแสดง
  // เปิดกลับ
  await page.locator('[data-ov="chart"]' + V).click();
  await page.locator('[data-ov="sum"]' + V).click();
  await expect(chart).toBeVisible();
  await expect(stats).toBeVisible();
  await page.reload();
  await expect(chart).toBeVisible();
});
