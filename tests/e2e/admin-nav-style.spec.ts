// เมนูซ้ายหลังบ้าน 3 แบบ (ตั้งค่าร้าน → รูปแบบเมนูด้านซ้าย): A กลุ่มพับ + ค้นหา + ย่อเหลือไอคอน · B แถบไอคอน + แผง
// · C ใช้บ่อย (ปักต่อคน) + หน้ารวม · คืนค่าเดิมหลังทดสอบ
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { ADMIN_USER, login } from "./helpers";

test.describe.configure({ mode: "serial" });
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
let origStyle = "classic", origPins: unknown = null;
test.beforeAll(async () => {
  [{ s: origStyle }] = await q<{ s: string }>(`SELECT "adminNavStyle" s FROM "ShopSetting" WHERE id='shop'`);
  [{ p: origPins }] = await q<{ p: unknown }>(`SELECT "navPins" p FROM "Admin" WHERE username=$1`, [ADMIN_USER]);
  await q(`UPDATE "Admin" SET "navPins" = NULL WHERE username=$1`, [ADMIN_USER]);
});
test.afterAll(async () => {
  await q(`UPDATE "ShopSetting" SET "adminNavStyle" = $1 WHERE id='shop'`, [origStyle]);
  await q(`UPDATE "Admin" SET "navPins" = $2::jsonb WHERE username=$1`, [ADMIN_USER, origPins == null ? null : JSON.stringify(origPins)]);
});

async function pickStyle(page: Page, style: string) {
  await page.goto("/admin/settings?tab=all");
  await page.locator(`[data-nav-opt=${style}]`).click();
  await page.locator("[data-nav-save]").click();
  await expect(page.locator(".shell")).toHaveAttribute("data-nav", style);
}

test("ตั้งค่าร้านเลือกแบบ A: กลุ่มพับ + ค้นหา + ย่อเหลือไอคอน", async ({ page, context }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await login(page);
  await expect(page.locator(".shell")).toHaveAttribute("data-nav", origStyle);
  await pickStyle(page, "accordion");
  const side = page.locator("#side");
  // หน้าตั้งค่าร้าน → กลุ่ม "ตั้งค่า & ระบบ" กางอยู่ และเมนูตั้งค่าร้านไฮไลต์
  await expect(side.locator('[data-nav-group=settings] .nv-grp')).toHaveAttribute("aria-expanded", "true");
  await expect(side.locator('a.nav-i.on')).toHaveAttribute("href", "/admin/settings");
  await expect(side.locator('[data-nav-group=docs] .nv-items')).toBeHidden();
  await side.locator('[data-nav-group=docs] .nv-grp').click();
  await side.locator('a[href="/admin/docs/RECEIPT"]').click();
  await expect(page).toHaveURL(/\/admin\/docs\/RECEIPT/);
  await expect(side.locator('a.nav-i.on')).toHaveAttribute("href", "/admin/docs/RECEIPT");
  // ค้นหา
  await side.locator("[data-nav-search]").fill("คูปอง");
  await expect(side.locator("[data-nav-results] .nav-i")).toHaveCount(1);
  await side.locator("[data-nav-search]").press("Enter");
  await expect(page).toHaveURL(/\/admin\/coupons/);
  // ย่อเหลือไอคอน: ความกว้าง 72px + เมนูย่อยเด้งออกเมื่อชี้ · จำในคุกกี้
  await side.locator("[data-nav-mini-btn]").click();
  await expect(page.locator(".shell")).toHaveAttribute("data-nav-mini", "");
  expect(Math.round((await side.boundingBox())!.width)).toBe(72);
  await side.locator('[data-nav-group=products] .nv-grp').hover();
  await expect(side.locator("[data-nav-fly]")).toBeVisible();
  await side.locator('[data-nav-fly] a[href="/admin/specs"]').click();
  await expect(page).toHaveURL(/\/admin\/specs/);
  await page.reload();
  await expect(page.locator(".shell")).toHaveAttribute("data-nav-mini", "");
  await page.screenshot({ path: "test-results/nav-a-mini.png" });
  await side.locator("[data-nav-mini-btn]").click();
  await expect(page.locator(".shell")).not.toHaveAttribute("data-nav-mini", "");
  expect((await context.cookies()).find((c) => c.name === "mdw_admin_nav")?.value).toBe("m0p1");
  await page.screenshot({ path: "test-results/nav-a.png" });
});

test("แบบ B: แถบไอคอน + แผงเมนูย่อย + ซ่อนแผง", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await login(page);
  await pickStyle(page, "rail");
  const side = page.locator("#side");
  await expect(side.locator("[data-rail-panel]")).toHaveAttribute("data-rail-panel", "settings");
  await side.locator("[data-rail=stock]").click();
  await expect(side.locator("[data-rail-panel]")).toHaveAttribute("data-rail-panel", "stock");
  await expect(side.locator(".rv-panel .nv-sub")).toHaveText(["สต็อก", "จัดซื้อ"]);
  await side.locator('.rv-panel a[href="/admin/stock"]').click();
  await expect(page).toHaveURL(/\/admin\/stock$/);
  await page.screenshot({ path: "test-results/nav-b.png" });
  await side.locator("[data-rail-hide]").click();
  await expect(page.locator(".shell")).toHaveAttribute("data-nav-nopanel", "");
  expect(Math.round((await side.boundingBox())!.width)).toBe(80);
  await page.reload();
  await expect(side.locator("[data-rail-panel]")).toHaveCount(0);
  await side.locator("[data-rail=docs]").click();
  await expect(side.locator("[data-rail-panel]")).toHaveAttribute("data-rail-panel", "docs");
  // ภาพรวม = ลิงก์ตรง
  await side.locator('.rv-rail a[href="/admin/dashboard"]').click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
});

test("แบบ C: ใช้บ่อย (ปัก/เอาออก บันทึกต่อคน) + หน้ารวม", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await login(page);
  await pickStyle(page, "pinned");
  const side = page.locator("#side");
  const pins = side.locator("[data-nav-pins] a.nav-i");
  await expect(pins).toHaveCount(5);
  await side.locator('[data-nav-group=reports] .nv-grp').click();
  await side.locator('[data-nav-group=reports] [data-pin=daily]').click();
  await expect(pins).toHaveCount(6);
  await side.locator('[data-nav-pins] [data-pin=stock]').click();
  await expect(pins).toHaveCount(5);
  await expect.poll(async () => (await q<{ p: string[] }>(`SELECT "navPins" p FROM "Admin" WHERE username=$1`, [ADMIN_USER]))[0].p).toEqual(["orders", "products", "quotes", "receipts", "daily"]);
  await page.reload();
  await expect(pins).toHaveCount(5);
  await expect(side.locator('[data-nav-pins] a[href="/admin/reports/daily"]')).toBeVisible();
  // หน้ารวม
  await side.locator("[data-nav-hub=front]").click();
  await expect(page).toHaveURL(/\/admin\/hub\/front/);
  await expect(page.locator("#page-hub h1")).toHaveText("หน้าร้าน & เนื้อหา");
  await expect(page.locator("[data-hub-card]")).toHaveCount(15);
  await expect(side.locator("[data-nav-hub=front]")).toHaveClass(/\bon\b/);
  await page.screenshot({ path: "test-results/nav-c-hub.png" });
  await page.locator('[data-hub-card=home-footer]').click();
  await expect(page).toHaveURL(/\/admin\/home\/footer/);
  await expect(side.locator("[data-nav-hub=front]")).toHaveClass(/\bon\b/);
  await page.goto("/admin/hub/nope");
  await expect(page.locator("#page-hub")).toHaveCount(0);
});

test("มือถือ: เมนูเปิดจากปุ่ม ☰ ได้ทุกแบบ", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await login(page);
  for (const style of ["accordion", "rail", "pinned"]) {
    await q(`UPDATE "ShopSetting" SET "adminNavStyle" = $1 WHERE id='shop'`, [style]);
    await page.goto("/admin/dashboard");
    await expect(page.locator("#side")).not.toBeInViewport();
    await page.locator("#sideBtn").click();
    await expect(page.locator("#side")).toBeInViewport();
    await expect(page.locator('#side a[href="/admin/dashboard"]').first()).toBeVisible();
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(w).toBeLessThanOrEqual(390);
  }
});
