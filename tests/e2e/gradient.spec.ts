// สีไล่ระดับ: ตั้งค่าร้าน → สีไล่ระดับ → หัวข้อ/ปุ่มหน้าร้านไล่สีจริง · กลางวันปรับสีให้อ่านได้ · กลางคืนใช้สีจริง · ปิด = หน้าตาเดิม
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}

test("ตั้งสีไล่ระดับหัวข้อ + ปุ่ม → หน้าร้านแสดงตามที่ตั้ง แล้วปิดกลับเป็นแบบเดิม", async ({ page, context }) => {
  const [{ g: old }] = await q<{ g: unknown }>(`SELECT gradient g FROM "ShopSetting" WHERE id='shop'`);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto("/admin/settings/gradient");
    await expect(async () => {
      await page.locator('[data-grad="text-on"]').check();
      await expect(page.locator('[data-grad="text-hero"]')).toBeEnabled({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await page.locator('[data-grad="text-eyebrow"]').check();
    await page.locator('[data-grad="button-on"]').check();
    // ชุดสี "ออโรรา" ให้ทั้งหัวข้อและปุ่ม (ปุ่มเลือกชุดแรกของแต่ละกล่อง)
    await page.locator('section:has(#grText) [data-grad-preset="aurora"]').click();
    await page.locator('section:has(#grBtn) [data-grad-preset="cyber"]').click();
    // ตัวอย่างสด: หัวข้อไล่สี + สลับกลางคืน
    const pvTitle = page.locator("[data-grad-preview] .pv-sec .sec-title");
    await expect.poll(() => pvTitle.evaluate((e) => getComputedStyle(e).backgroundImage)).toContain("linear-gradient");
    await expect(page.locator("[data-grad-readable]")).toContainText("ปรับสี");
    await page.locator('[data-grad-pv="dark"]').click();
    await expect(page.locator("[data-grad-preview]")).toHaveAttribute("data-pv", "dark");
    await page.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect.poll(async () => (await q<{ g: { text?: { on?: boolean; stops?: string[] }; button?: { on?: boolean } } }>(`SELECT gradient g FROM "ShopSetting" WHERE id='shop'`))[0].g, { timeout: 20_000 })
      .toMatchObject({ text: { on: true, stops: ["#5B7CFA", "#22D3EE", "#5EF2C2"], eyebrow: true }, button: { on: true } });

    // หน้าร้าน (กลางวัน): หัวข้อไล่สีด้วยสีที่ปรับให้อ่านได้ (ไม่ใช่ #5EF2C2 ตรงๆ) · ปุ่มใส่ตะกร้าไล่สี ตัวอักษรดำ
    const title = page.locator("#categories .sec-title");
    await expect.poll(async () => { await page.goto("/"); return title.evaluate((e) => getComputedStyle(e).backgroundImage); }, { timeout: 20_000 }).toContain("linear-gradient");
    const day = await title.evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundImage, fill: s.getPropertyValue("-webkit-text-fill-color"), w: e.getBoundingClientRect().width, pw: e.closest(".container")!.getBoundingClientRect().width }; });
    expect(day.fill).toBe("rgba(0, 0, 0, 0)");
    expect(day.bg).not.toContain("rgb(94, 242, 194)");
    expect(day.w).toBeLessThan(day.pw); // กว้างเท่าข้อความ สีไล่ครบแถบ
    expect(await page.locator(".finder .sec-title").evaluate((e) => getComputedStyle(e).backgroundImage)).toContain("rgb(94, 242, 194)"); // พื้นเข้ม = สีจริง
    expect(await page.locator("#categories .eyebrow").evaluate((e) => getComputedStyle(e).backgroundImage)).toContain("linear-gradient");
    await page.goto("/products");
    const btn = page.locator(".prod-card .add-btn:not(.add-more)").first();
    const b = await btn.evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundImage, c: s.color }; });
    expect(b.bg).toContain("linear-gradient");
    expect(b.c).toBe("rgb(17, 17, 17)");

    // กลางคืน: สีจริง
    await context.addCookies([{ name: "mdw_theme", value: "dark", url: page.url() }]);
    await page.goto("/");
    expect(await page.locator("#categories .sec-title").evaluate((e) => getComputedStyle(e).backgroundImage)).toContain("rgb(94, 242, 194)");

    // ปิดทั้งสองส่วน → หน้าตาเดิม (ไม่มี style ของ gradient)
    await page.goto("/admin/settings/gradient");
    await expect(async () => {
      await page.locator('[data-grad="text-on"]').uncheck();
      await page.locator('[data-grad="button-on"]').uncheck();
      await expect(page.getByRole("button", { name: "บันทึก", exact: true })).toBeEnabled({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await page.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect.poll(async () => (await q<{ g: unknown }>(`SELECT gradient g FROM "ShopSetting" WHERE id='shop'`))[0].g, { timeout: 20_000 }).toEqual({});
    await expect.poll(async () => { await page.goto("/"); return page.locator("style[data-gradient]").count(); }, { timeout: 20_000 }).toBe(0);
  } finally {
    await q(`UPDATE "ShopSetting" SET gradient=$1::jsonb WHERE id='shop'`, [JSON.stringify(old ?? {})]);
  }
});
