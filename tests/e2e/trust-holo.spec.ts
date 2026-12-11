// หน้าแรก ส่วนความน่าเชื่อถือ: แถบพื้นเข้ม · โลโก้แถวเดียวเลื่อนอัตโนมัติ (การ์ดขาวกรอบรุ้งเส้นเดียว + ชื่อตัวบาง) · "ดูทั้งหมด" → /clients
import { expect, test } from "@playwright/test";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import sharp from "sharp";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try { return (await c.query(sql, args)).rows as T[]; } finally { await c.end(); }
}
let saved: { trust: unknown; homeSections: unknown } | null = null;
const TAG = Date.now().toString(36).slice(-5);
const files = ["#1d4a7a", "#a01818", "#0e6b5c"].map((c, i) => path.join(os.tmpdir(), `Holo Hotel ${i + 1} ${TAG}.png`));

test.beforeAll(async () => {
  saved = (await q<{ trust: unknown; homeSections: unknown }>(`SELECT trust, "homeSections" FROM "ShopSetting" WHERE id='shop'`))[0];
  await q(`UPDATE "ShopSetting" SET trust='{}', "homeSections"='[]' WHERE id='shop'`);
  await Promise.all(files.map((f, i) => sharp({ create: { width: 480, height: 200, channels: 3, background: ["#1d4a7a", "#a01818", "#0e6b5c"][i] } }).png().toFile(f)));
});
test.afterAll(async () => {
  if (saved) await q(`UPDATE "ShopSetting" SET trust=$1, "homeSections"=$2 WHERE id='shop'`, [JSON.stringify(saved.trust ?? {}), JSON.stringify(saved.homeSections ?? [])]);
});

test("แถวโลโก้เลื่อนอัตโนมัติ + ชื่อตัวบาง + ดูทั้งหมด → หน้าลูกค้าของเรา", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home#trust");
  await page.locator("#newLogos").setInputFiles(files);
  await page.locator("#trustForm button[type=submit]").click();
  await expect(page.locator(".ok-box")).toContainText("บันทึกส่วนความน่าเชื่อถือแล้ว");
  await page.locator('input[name="logoHref0"]').fill("https://example.com/holo");
  await page.locator("#trustForm button[type=submit]").click();
  await expect(page.locator(".ok-box")).toBeVisible();

  const shop = await page.context().newPage();
  await shop.setViewportSize({ width: 1440, height: 900 });
  await shop.goto("/");
  const sec = shop.locator("section.l10-trust.l10-holo");
  await sec.scrollIntoViewIfNeeded();
  const items = sec.locator(".hl-track > .hl-item");
  // 3 โลโก้ → ต่อซ้ำให้ครบ 8 แล้วต่อชุดที่ 2 = 16 · ตัวจริงที่โปรแกรมอ่านหน้าจอเห็นมีแค่ 3
  await expect(items).toHaveCount(16);
  await expect(sec.locator(".hl-track > .hl-item:not([aria-hidden])")).toHaveCount(3);
  await expect(items.nth(0).locator(".hl-nm")).toHaveText(`Holo Hotel 1 ${TAG}`);
  await expect(items.nth(0).locator(`img[alt="Holo Hotel 1 ${TAG}"]`)).toBeVisible();
  expect(await items.nth(0).locator(".hl-nm").evaluate((e) => getComputedStyle(e).fontWeight)).toBe("300");
  expect(await items.nth(1).locator(".hl-box").evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(110);
  // เลื่อนเองจริง
  const x0 = await items.nth(0).evaluate((e) => e.getBoundingClientRect().left);
  await shop.waitForTimeout(700);
  expect(await items.nth(0).evaluate((e) => e.getBoundingClientRect().left)).toBeLessThan(x0);
  await expect(items.nth(0).locator("a")).toHaveAttribute("href", "https://example.com/holo");
  await expect(items.nth(3).locator("a")).toHaveAttribute("tabindex", "-1");
  const bg = () => sec.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg()).toBe("rgb(17, 18, 20)");
  await shop.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  expect(await bg()).toBe("rgb(17, 18, 20)");
  // ไม่ล้นจอมือถือ
  await shop.setViewportSize({ width: 390, height: 900 });
  expect(await shop.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  // ดูทั้งหมด → /clients
  await shop.setViewportSize({ width: 1440, height: 900 });
  await sec.locator('.link-more[href="/clients"]').click();
  await expect(shop).toHaveURL(/\/clients$/);
  await expect(shop.locator(".cl-grid > .cl-item")).toHaveCount(3);
  await expect(shop.locator(".cl-item .cl-nm").nth(2)).toHaveText(`Holo Hotel 3 ${TAG}`);
  await expect(shop.locator(`.cl-item img[alt="Holo Hotel 2 ${TAG}"]`)).toBeVisible();
  await shop.close();
});

test("ลดการเคลื่อนไหว: ไม่เลื่อนเอง ซ่อนชุดซ้ำ", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const p = await ctx.newPage();
  await p.goto("/");
  const sec = p.locator("section.l10-holo");
  await sec.scrollIntoViewIfNeeded();
  await expect(sec.locator(".hl-item[aria-hidden]").first()).toBeHidden();
  expect(await sec.locator(".hl-track").evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
  await ctx.close();
});
