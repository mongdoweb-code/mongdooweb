// ตัวกรองสินค้าแบบ "โชว์รูมแสงไฟ" (แบบ C): แท็บ, คีย์บอร์ด, ช่วงราคาพิมพ์เอง, จำแท็บ, ปุ่มดูสินค้า, มือถือ, โหมดกลางคืน
import { expect, test } from "@playwright/test";
import { filterTab, openFilters, trackErrors } from "./helpers";

test("ห้องตัวกรอง: แท็บสลับแผง + คีย์บอร์ด + จำแท็บหลังกดตัวกรอง", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/products");
  await openFilters(page);
  const tabs = page.locator('[role="tablist"] [role="tab"]');
  expect(await tabs.count()).toBeGreaterThanOrEqual(3);
  // แสดงทีละแผง
  await expect(page.locator(".lf-pane[data-cur]")).toHaveCount(1);
  await expect(page.locator('[data-lf-tab="use"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#lfp-use")).toBeVisible();
  await expect(page.locator("#lfp-price")).toBeHidden();
  // ลูกศรลง = แท็บถัดไป (โฟกัสตาม)
  await page.locator('[data-lf-tab="use"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-lf-tab="color"]')).toBeFocused();
  await expect(page.locator('[data-lf-tab="color"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#lfp-color")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.locator('[data-lf-tab="stock"]')).toHaveAttribute("aria-selected", "true");
  // กดตัวกรองในแท็บสีแสง → หน้าโหลดใหม่ ยังอยู่แท็บสีแสง + มีจุดนับบนแท็บ
  await filterTab(page, "color");
  await page.locator("#lfp-color a.chip:has-text('RGB')").first().click();
  await page.waitForURL(/color=rgb/);
  await expect(page.locator('[data-lf-tab="color"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('[data-lf-tab="color"] .lf-dot')).toContainText("1");
  await expect(page.locator("#lfp-color a.chip[aria-current='true']")).toContainText("RGB");
  expect(errors).toEqual([]);
});

test("ช่วงราคาพิมพ์เอง (?pmin=&pmax=) + กราฟ + ล้าง", async ({ page }) => {
  await page.goto("/products?price=0-500");
  await filterTab(page, "price");
  await expect(page.locator(".lf-hist .lf-bars i").first()).toBeAttached();
  const form = page.locator("[data-price-range]");
  await form.locator('input[name="pmin"]').fill("200");
  await form.locator('input[name="pmax"]').fill("1500");
  await form.locator('button[type="submit"]').click();
  await page.waitForURL(/pmin=200/);
  // ช่วงสำเร็จรูปถูกแทนที่ด้วยช่วงที่พิมพ์เอง
  expect(page.url()).not.toContain("price=");
  await expect(page.locator(".lst-active .chip-x")).toContainText("ราคา: ฿200 – ฿1,500");
  const prices = await page.locator(".prod-price").evaluateAll((els) => els.map((e) => Number((e.childNodes[0]?.textContent ?? "").replace(/[^\d.]/g, ""))));
  for (const p of prices) expect(p >= 200 && p <= 1500).toBe(true);
  await expect(page.locator('[data-lf-tab="price"] .lf-dot')).toContainText("1");
  // กดช่วงสำเร็จรูป = ล้างช่วงที่พิมพ์เอง
  await filterTab(page, "price");
  await page.locator("#lfp-price a.chip:has-text('฿500 – 1,000')").click();
  await page.waitForURL(/price=500-1000/);
  expect(page.url()).not.toContain("pmin=");
  // ล้างทั้งหมดในห้อง
  await openFilters(page);
  await page.click(".lf-clear");
  await page.waitForURL((u) => u.pathname === "/products" && !u.search.includes("price"));
});

test("ปุ่ม ดูสินค้า n รายการ ปิดห้องและพาไปที่รายการ", async ({ page }) => {
  await page.goto("/products?stock=in");
  await expect(page.locator(".lst-toggle")).toHaveAttribute("aria-expanded", "true");
  const n = (await page.locator(".lst-count b").textContent())!.trim();
  await expect(page.locator("[data-lf-go]")).toContainText(`ดูสินค้า ${n} รายการ`);
  await page.click("[data-lf-go]");
  await expect(page.locator(".lst-panel")).toBeHidden();
  await expect(page.locator(".lst-toggle")).toHaveAttribute("aria-expanded", "false");
});

test("มือถือ: แท็บแถวบนเลื่อนได้ ไม่มีเลื่อนแนวนอนทั้งหน้า · การ์ด 2 คอลัมน์", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/products");
  await openFilters(page);
  const strip = page.locator(".lf-tabs");
  expect(await strip.evaluate((el) => getComputedStyle(el).flexDirection)).toBe("row");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const tiles = page.locator("#lfp-use a.lf-tile");
  const [a, b] = await Promise.all([tiles.nth(0).boundingBox(), tiles.nth(1).boundingBox()]);
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
  // แท็บสุดท้ายถูกเลื่อนมาให้เห็นเมื่อเลือก
  const last = page.locator('[role="tab"]').last();
  await last.click();
  const box = await last.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(392);
});

test("โหมดกลางคืน: ห้องยังเป็นสีเข้ม การ์ดที่เลือกเป็นสีส้ม", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" }); // ค่าเริ่มต้น = ตามระบบ
  await page.goto("/products?use=garden");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openFilters(page);
  const tile = page.locator("#lfp-use a.chip[aria-current='true']");
  await expect(tile).toBeVisible();
  const border = await tile.evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(border).toBe("rgb(242, 107, 56)");
  const color = await page.locator(".lf-h").first().evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe("rgb(255, 255, 255)");
});
