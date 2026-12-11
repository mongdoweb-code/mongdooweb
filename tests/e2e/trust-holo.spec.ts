// หน้าแรก ส่วนความน่าเชื่อถือ แบบ B "Prism Glass": การ์ดกระจกขอบรุ้ง · โลโก้ใหญ่บนแผ่นขาว · ชื่อองค์กรใต้โลโก้ · พื้นเข้มทั้งสองธีม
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

test("การ์ดโลโก้ Prism Glass: ชื่อใต้โลโก้ · โลโก้ใหญ่ · พื้นเข้ม · ลิงก์โฟกัสได้", async ({ page }) => {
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
  const cards = sec.locator(".l10-logos .hl-card");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0).locator(".hl-nm")).toHaveText(`Holo Hotel 1 ${TAG}`);
  await expect(cards.nth(0).locator(`img[alt="Holo Hotel 1 ${TAG}"]`)).toBeVisible();
  expect(await cards.nth(1).locator(".hl-plate").evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(110);
  expect(await cards.nth(1).locator("img").evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThan(60);
  // 5 ใบต่อแถวบนจอคอม: ใบแรกกว้างราว 1/5 ของแถว
  const [cw, gw] = await sec.locator(".l10-logos").evaluate((g) => [g.firstElementChild!.getBoundingClientRect().width, g.getBoundingClientRect().width]);
  expect(cw / gw).toBeLessThan(0.22);
  const bg = () => sec.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg()).toBe("rgb(17, 18, 20)");
  await shop.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  expect(await bg()).toBe("rgb(17, 18, 20)");
  await expect(cards.nth(0).locator("a")).toHaveAttribute("href", "https://example.com/holo");
  // มือถือ 2 ใบต่อแถว
  await shop.setViewportSize({ width: 390, height: 900 });
  const [cw2, gw2] = await sec.locator(".l10-logos").evaluate((g) => [g.firstElementChild!.getBoundingClientRect().width, g.getBoundingClientRect().width]);
  expect(cw2 / gw2).toBeGreaterThan(0.4);
  expect(await sec.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await shop.close();
});
