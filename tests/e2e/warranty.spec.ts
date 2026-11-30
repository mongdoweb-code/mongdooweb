// หน้ารับประกันแบบ A: การ์ดสรุป · การ์ดหัวข้อมีสี/ไอคอน · ขั้นตอนเป็นช่อง · แถบติดต่อ · แก้รูปแบบจากหลังบ้านแล้วหน้าร้านเปลี่ยนตาม
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";

async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}

test("หน้ารับประกันแบบ A + แก้การ์ดสรุป/สีหัวข้อ/ปุ่มจากหลังบ้าน", async ({ page }) => {
  const [{ w: old }] = await q<{ w: unknown }>(`SELECT "warrantyLayout" w FROM "ShopSetting" WHERE id='shop'`);
  try {
    await page.setViewportSize({ width: 1366, height: 1000 });
    await page.goto("/warranty");
    await expect(page.locator(".wa-sum li")).toHaveCount(4);
    await expect(page.locator(".wa-sum li").first()).toContainText("1 ปี");
    const cards = page.locator(".wa-card");
    expect(await cards.count()).toBeGreaterThanOrEqual(4);
    await expect(page.locator('.wa-card[data-tone="no"] li').first()).toBeVisible();
    await expect(page.locator('.wa-card[data-tone="steps"] ol li')).toHaveCount(4);
    // ขั้นตอนเรียงเป็นช่องแนวนอน (บนเดียวกัน)
    const tops = await page.locator('.wa-card[data-tone="steps"] ol li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await expect(page.locator(".wa-cta a[href='/claim']")).toBeVisible();
    await expect(page.locator(".wa-cta [data-line]")).toBeVisible();

    // หลังบ้าน: เปลี่ยนการ์ดแรก · ตั้งสีหัวข้อแรกเป็นแดง · ซ่อนปุ่มแจ้งเคลมออนไลน์
    await login(page);
    await page.goto("/admin/pages?p=warranty");
    const ed = page.locator("[data-warranty-layout]" + V);
    await expect(async () => {
      await ed.locator('[data-wl-card="0"] input').first().fill("2 ปี");
      await expect(ed.locator(".wl-unsaved")).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    const firstSec = ed.locator("[data-wl-section]").first();
    const title = (await firstSec.getAttribute("data-wl-section"))!;
    await firstSec.locator("select").first().selectOption("no");
    await ed.locator('input[aria-label="ข้อความปุ่ม 2"]').fill("ลิงก์ผิด");
    await ed.locator('input[aria-label="ลิงก์ปุ่ม 2"]').fill("javascript:alert(1)");
    await ed.locator("[data-wl-save]").click();
    await expect(ed.getByRole("alert")).toContainText("ลิงก์");
    await ed.locator('input[aria-label="ลิงก์ปุ่ม 2"]').fill("/claim");
    await ed.locator('input[aria-label="แสดงปุ่ม ลิงก์ผิด"]').uncheck();
    await ed.locator("[data-wl-save]").click();
    await expect.poll(async () => JSON.stringify((await q<{ w: unknown }>(`SELECT "warrantyLayout" w FROM "ShopSetting" WHERE id='shop'`))[0].w), { timeout: 20_000 }).toContain("2 ปี");

    await expect.poll(async () => { await page.goto("/warranty"); return page.locator(".wa-sum li").first().innerText(); }, { timeout: 20_000 }).toContain("2 ปี");
    await expect(page.locator(".wa-card").first()).toHaveAttribute("data-tone", "no");
    await expect(page.locator(".wa-card h2").first()).toContainText(title);
    await expect(page.locator(".wa-cta a[href='/claim']")).toHaveCount(0);
  } finally {
    await q(`UPDATE "ShopSetting" SET "warrantyLayout"=$1::jsonb WHERE id='shop'`, [JSON.stringify(old ?? {})]);
  }
});
