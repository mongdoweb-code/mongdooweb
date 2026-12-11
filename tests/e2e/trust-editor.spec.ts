// หลังบ้าน /admin/home #trust — ดีไซน์ใหม่: การ์ดตัวเลข (เตือนกรอกไม่ครบ + ตัวอย่างสด) · สวิตช์คะแนนรีวิว · ไม่บันทึกอะไรลง DB
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("ส่วนความน่าเชื่อถือ: เตือนกรอกไม่ครบ · ตัวอย่างสด · สวิตช์คะแนนรีวิว · จัดวางไม่ล้นจอมือถือ", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home#trust");
  const box = page.locator("#trust");
  await expect(box.locator("#trustForm")).toBeVisible();

  const card = box.locator('[data-trust-stat="5"]');
  await card.locator("input[name=statValue5]").fill("99+");
  await expect(card).toHaveClass(/is-half/);
  await expect(card.locator(".tr-warn")).toHaveText("ใส่คำอธิบายด้วย");
  await card.locator("input[name=statLabel5]").fill("ลูกค้าองค์กรทดสอบ");
  await expect(card).not.toHaveClass(/is-half/);
  await expect(card).toHaveClass(/is-on/);
  await expect(box.locator(".tr-pv")).toContainText("99+");
  await expect(box.locator(".tr-pv")).toContainText("ลูกค้าองค์กรทดสอบ");

  // สวิตช์: คลิกที่การ์ดทั้งใบสลับ checkbox จริง (name=showRating)
  const sw = box.locator("input[name=showRating]");
  const before = await sw.isChecked();
  await box.locator("[data-trust-rating]").click();
  expect(await sw.isChecked()).toBe(!before);

  // มือถือ: ไม่มีอะไรล้นแนวนอน
  await page.setViewportSize({ width: 390, height: 900 });
  const over = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});
