// เมนูหมวดสินค้า: เส้นไฟ LED + เหลี่ยมชี้ใต้ปุ่ม "หมวดสินค้า" (แบบ C) — เปิดแล้วเห็น เหลี่ยมอยู่กลางปุ่ม แสงวิ่ง 2 ทาง ปิดแล้วหาย · มือถือไม่แสดง · ลดการเคลื่อนไหว = นิ่ง
import { expect, test } from "@playwright/test";

const tipOffset = () => {
  const t = document.querySelector("[data-mega-led] .ml-tip")!.getBoundingClientRect();
  const b = document.querySelector("#megaBtn")!.getBoundingClientRect();
  return Math.abs(t.left + t.width / 2 - (b.left + b.width / 2));
};
const runs = () => document.getAnimations().filter((a) => ((a.effect as KeyframeEffect | null)?.target as Element | null)?.classList?.contains("ml-run")).length;

for (const width of [1440, 1280]) {
  test(`เส้นไฟ LED ใต้หัวเว็บเมื่อเปิดเมนูหมวดสินค้า (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/products");
    const led = page.locator("[data-mega-led]");
    await expect(led).toBeAttached();
    await expect(led).not.toHaveClass(/\bon\b/);
    await page.hover("#megaBtn");
    await expect(page.locator("#navMega")).toHaveClass(/open/);
    await expect(led).toHaveClass(/\bon\b/);
    await expect(led.locator(".ml-base")).toBeAttached();
    expect(await page.evaluate(tipOffset)).toBeLessThan(2);
    await expect.poll(() => page.evaluate(runs)).toBe(2);
    // เปลี่ยนขนาดจอ → เหลี่ยมตามปุ่ม
    await page.setViewportSize({ width: width - 60, height: 800 });
    await expect.poll(() => page.evaluate(tipOffset)).toBeLessThan(2);
    await page.mouse.move(5, 700);
    await expect(led).not.toHaveClass(/\bon\b/);
    await expect.poll(() => page.evaluate(runs)).toBe(0);
  });
}

test("ลดการเคลื่อนไหว: เส้นนิ่ง ไม่มีแสงวิ่ง · มือถือ: ไม่แสดง", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/products");
  await page.hover("#megaBtn");
  await expect(page.locator("[data-mega-led]")).toHaveClass(/\bon\b/);
  await page.waitForTimeout(300);
  expect(await page.evaluate(runs)).toBe(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator("[data-mega-led]")).toBeHidden();
});
