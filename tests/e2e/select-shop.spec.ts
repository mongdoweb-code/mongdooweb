// ช่องเลือกหน้าร้าน + หน้าชำระเงิน เปิดเป็นรายการตามธีมร้าน: จังหวัด (77 รายการ → ค้นหา) แล้ว checkout.js ตรวจช่องตามปกติ
// · ช่องที่ React ควบคุม (คำนวณหม้อแปลง) · ธีมกลางคืน · มือถือ (สัมผัส) ใช้ตัวเลือกของเครื่อง
import { expect, test, type Page } from "@playwright/test";
import { buyableProduct } from "./helpers";

async function seedCart(page: Page, cart: Record<string, number>) {
  await page.goto("/privacy");
  await page.evaluate((c) => {
    localStorage.setItem("mdw_cart", JSON.stringify(c));
    localStorage.setItem("mdw_consent", JSON.stringify({ v: 1, necessary: true, analytics: false, marketing: false }));
  }, cart);
}

test("จังหวัดในหน้าชำระเงิน: ค้นหาแล้วเลือก", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const p = await buyableProduct(page);
  await seedCart(page, { [p.id]: 1 });
  await page.goto("/checkout");
  const prov = page.locator("select#prov");
  await prov.scrollIntoViewIfNeeded();
  await prov.click();
  const pop = page.locator("[data-select-pop].sx-shop");
  await expect(pop).toBeVisible();
  await expect(pop.locator("[data-sx-search]")).toBeFocused();
  await page.keyboard.type("เชียงใหม่");
  await expect(pop.locator("[data-sx-opt]")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(pop).toHaveCount(0);
  await expect(prov).toHaveValue("เชียงใหม่");
  // checkout.js ฟัง change ของช่องจังหวัด → ตรวจช่องแล้วผ่าน (ไม่มีกรอบแดง)
  await expect(page.locator(".field:has(#prov)")).not.toHaveClass(/\berr\b/);
});

test("คำนวณหม้อแปลง (React) + ธีมกลางคืน", async ({ page, context }) => {
  await context.addCookies([{ name: "mdw_theme", value: "dark", url: "http://localhost:3000" }]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/tools/psu-calculator");
  const volt = page.locator('select[name="volt"]');
  const before = await volt.inputValue();
  await volt.click();
  const pop = page.locator("[data-select-pop].sx-shop");
  await expect(pop).toBeVisible();
  // ธีมกลางคืน: พื้นรายการมืด
  const bg = await pop.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe("rgb(255, 255, 255)");
  const next = pop.locator(`[data-sx-opt]:not([data-value="${before}"])`).first();
  const val = await next.getAttribute("data-value");
  await next.click();
  await expect(volt).toHaveValue(val!);
});

test("มือถือใช้ตัวเลือกของเครื่อง", async ({ browser }) => {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto("/tools/psu-calculator");
  await page.locator('select[name="volt"]').tap();
  await expect(page.locator("[data-select-pop]")).toHaveCount(0);
  await ctx.close();
});
