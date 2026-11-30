// ท้ายเว็บ: แก้จากหลังบ้าน → หน้าร้านเปลี่ยนตาม (ข้อความ · ลิงก์ช่วยเหลือ เปลี่ยนชื่อ/ซ่อน/เพิ่มเอง · หมวดเลือกเอง · แถบล่าง · ซ่อนนโยบายย่อแต่ยังมีปุ่มคุกกี้) · ลิงก์ผิดแจ้งเตือน · คืนค่าเดิม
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

test("ตั้งค่าท้ายเว็บ → หน้าร้านแสดงตามที่ตั้ง แล้วคืนค่าเดิม", async ({ page }) => {
  const [{ f: old }] = await q<{ f: unknown }>(`SELECT footer f FROM "ShopSetting" WHERE id='shop'`);
  const TAG = Date.now().toString(36).slice(-5);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto("/admin/home/footer");
    const ed = page.locator("[data-footer-editor]" + V);
    await expect(async () => {
      await ed.locator("#ftAbout").fill(`ร้านไฟ LED ทดสอบท้ายเว็บ ${TAG}`);
      await expect(ed.locator(".ft-unsaved")).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    // ลิงก์ช่วยเหลือ: เปลี่ยนชื่อ "ติดต่อเรา" · ซ่อน "แจ้งชำระเงิน" · เพิ่มลิงก์เอง (ลิงก์ผิดก่อน → แจ้งเตือน)
    await ed.locator('[data-help="contact"] input').first().fill(`คุยกับเรา ${TAG}`);
    await ed.locator('[data-help="track"] [role="switch"]').click();
    await ed.locator("[data-ft-addlink]").click();
    const custom = ed.locator('[data-help="c1"]');
    await custom.locator("input").first().fill("Shopee ร้านเรา");
    await custom.locator(".ft-href").fill("javascript:alert(1)");
    await ed.locator("[data-ft-save]").click();
    await expect(ed.getByRole("alert")).toContainText("ลิงก์");
    await custom.locator(".ft-href").fill("https://shopee.co.th/mongdoweb-test");
    // หมวด: เลือกเอง 2 หมวดแรกของรายการเพิ่ม
    await ed.locator('[data-ft-cats="pick"]').click();
    const picked = ed.locator(".ft-pick .ft-list li");
    while ((await picked.count()) > 2) await picked.last().locator(".ft-x").click();
    // แถบล่าง + นโยบายย่อ
    await ed.locator("#ftCopy").fill(`© {year} ทดสอบลิขสิทธิ์ ${TAG}`);
    await ed.locator('section:has-text("6 · นโยบาย") [role="switch"]').first().click();
    // ตัวอย่างสดเปลี่ยนตาม
    const pv = ed.locator("[data-ft-preview]");
    await expect(pv).toContainText(`คุยกับเรา ${TAG}`);
    await expect(pv).toContainText("Shopee ร้านเรา");
    await expect(pv).not.toContainText("แจ้งชำระเงิน / ติดตามพัสดุ");
    await ed.locator("[data-ft-save]").click();
    await expect.poll(async () => (await q<{ f: { about?: string } }>(`SELECT footer f FROM "ShopSetting" WHERE id='shop'`))[0].f.about, { timeout: 20_000 }).toContain(TAG);
    const [{ f: saved }] = await q<{ f: { cats: { mode: string; pick: string[] } } }>(`SELECT footer f FROM "ShopSetting" WHERE id='shop'`);
    expect(saved.cats.mode).toBe("pick");
    expect(saved.cats.pick).toHaveLength(2);

    // หน้าร้าน
    const foot = page.locator("footer.footer");
    await expect.poll(async () => { await page.goto("/products"); return foot.locator(".about").innerText(); }, { timeout: 20_000 }).toContain(TAG);
    await expect(foot.locator(`a:has-text("คุยกับเรา ${TAG}")`)).toHaveAttribute("href", "/contact");
    await expect(foot.locator('a[href="/track"]')).toHaveCount(0);
    const shopee = foot.locator('a[href="https://shopee.co.th/mongdoweb-test"]');
    await expect(shopee).toHaveAttribute("target", "_blank");
    await expect(foot.locator("#footerCats li")).toHaveCount(2);
    await expect(foot.locator("#footerCats a").first()).toHaveAttribute("href", new RegExp(`/category/${saved.cats.pick[0]}$`));
    await expect(foot.locator(".footer-bottom")).toContainText(`ทดสอบลิขสิทธิ์ ${TAG}`);
    await expect(foot.locator(".footer-bottom")).toContainText(String(new Date().getFullYear()));
    await expect(foot.locator(".privacy h2")).toHaveCount(0);
    await expect(foot.locator("#openConsent")).toBeVisible();

    // คืนค่าเดิม
    await page.goto("/admin/home/footer");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "คืนค่าเดิมทั้งหมด" }).click();
    await expect.poll(async () => (await q<{ f: object }>(`SELECT footer f FROM "ShopSetting" WHERE id='shop'`))[0].f, { timeout: 20_000 }).toEqual({});
    await expect.poll(async () => { await page.goto("/products"); return foot.locator(".privacy h2").count(); }, { timeout: 20_000 }).toBe(1);
    await expect(foot.locator('a[href="/track"]')).toHaveCount(1);
  } finally {
    await q(`UPDATE "ShopSetting" SET footer=$1::jsonb WHERE id='shop'`, [JSON.stringify(old ?? {})]);
  }
});
