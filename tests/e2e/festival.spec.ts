// ไฮไลท์เทศกาล: เปิดเทศกาลจากหลังบ้าน (ตั้งวัน ข้อความ โค้ด ชิ้นส่วน) → หน้าร้านแสดงป้ายเมนู แถบนับถอยหลัง แบนเนอร์ ป้ายบนการ์ด ปุ่มลอย
// · ตรวจวันผิด/ตัวอย่างสด · ปิดแล้วหน้าร้านกลับเป็นเหมือนเดิม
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
/** เวลาไทย "YYYY-MM-DDTHH:mm" */
const bkk = (ms: number) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 16);

test("ไฮไลท์เทศกาล: ตั้งจากหลังบ้าน → หน้าร้านแสดงครบ แล้วปิด", async ({ page }) => {
  test.setTimeout(120_000);
  const old = (await q<{ f: unknown }>(`SELECT festivals f FROM "ShopSetting" WHERE id='shop'`))[0].f;
  const TAG = Date.now().toString(36).slice(-5).toUpperCase();
  const CODE = `E2EFEST${TAG}`;
  await q(`INSERT INTO "Coupon" (id, code, kind, value, "updatedAt") VALUES ($1, $2, 'PERCENT', 1000, now())`, [`e2efest${TAG.toLowerCase()}`, CODE]);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto("/admin/home/festivals");
    const ed = page.locator("[data-fest-editor]" + V);
    await ed.locator('[data-fest-row="anniv"] .fe-ev-b').click();
    // วันผิด → แจ้งเตือน ไม่บันทึก
    await expect(async () => {
      await ed.locator("#fe-title").fill(`ฉลองทดสอบ ${TAG}`);
      await expect(ed.locator("[data-fest-bar]")).toContainText("ยังไม่บันทึก", { timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await ed.locator('[data-fest-on="anniv"]').check();
    await ed.locator("#fe-start").fill(bkk(Date.now() + 86400e3));
    await ed.locator("#fe-end").fill(bkk(Date.now() - 86400e3));
    await ed.locator("[data-fest-save]").click();
    await expect(page.locator(".srp-back, [role=alert]").filter({ hasText: "วันสิ้นสุดต้องหลังวันเริ่ม" }).first()).toBeVisible();

    await ed.locator("#fe-start").fill(bkk(Date.now() - 3600e3));
    await ed.locator("#fe-end").fill(bkk(Date.now() + 3 * 86400e3));
    await ed.locator("#fe-big").fill("ลด 10%");
    await ed.locator("#fe-pill").fill(`ฉลอง ${TAG}`);
    await ed.locator("#fe-code").selectOption(CODE);
    await ed.getByRole("button", { name: "ทุกสินค้า" }).click();
    await ed.locator('[data-fest-part="float"]').click();
    await expect(ed.locator('[data-fest-part="float"]')).toHaveClass(/is-on/);
    await ed.locator('[data-fest-art="0:cake"]').click();
    // ตัวอย่างสดได้ฉบับร่างทันที (ยังไม่บันทึก)
    await expect(page.frameLocator("[data-fest-frame]").locator(".fe-hero .fe-h")).toHaveText(`ฉลองทดสอบ ${TAG}`, { timeout: 15_000 });
    await ed.locator("[data-fest-save]").click();
    await expect(ed.locator("[data-fest-bar]")).toContainText("บันทึกแล้ว", { timeout: 15_000 });
    await expect(ed.locator('[data-fest-row="anniv"]')).toHaveAttribute("data-state", "live");
    const saved = (await q<{ f: { list: { key: string; on: boolean; code: string }[] } }>(`SELECT festivals f FROM "ShopSetting" WHERE id='shop'`))[0].f;
    expect(saved.list.find((x) => x.key === "anniv")).toMatchObject({ on: true, code: CODE });

    // หน้าร้าน
    await page.addInitScript(() => localStorage.setItem("mdw_consent", JSON.stringify({ v: 1, necessary: true, analytics: false, marketing: false, at: new Date().toISOString() })));
    await page.goto("/");
    const hero = page.locator(".fe-hero");
    await expect(hero.locator(".fe-h")).toHaveText(`ฉลองทดสอบ ${TAG}`);
    await expect(hero.locator(".fe-big")).toHaveText("ลด 10%");
    await expect(hero.locator('[data-fcd="d"]')).toHaveText(/^[23]$/);
    await expect(hero.locator("img.fe-m1")).toHaveAttribute("src", "/img/fest/cake.svg");
    await expect(page.locator(".fe-strip")).toContainText(CODE);
    await expect(page.locator(".fe-float")).toBeVisible();
    await expect(page.locator(".fe-garland")).toHaveCount(1);
    await expect(page.locator("#prodGrid .prod-img[data-fest-badge]").first()).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

    // ป้ายบนเมนู → การ์ด → คัดลอกโค้ด (จำไว้ให้หน้าชำระเงิน)
    await page.locator("[data-fest-pill]").click();
    const card = page.locator("#fePillCard");
    await expect(card).toBeVisible();
    await expect(card).toContainText(CODE);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await card.locator("[data-fest-copy]").click();
    await expect(card.locator("[data-fest-copy]")).toHaveText(/คัดลอกแล้ว/);
    expect(await page.evaluate(() => localStorage.getItem("mdw_fest_coupon"))).toBe(CODE);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();

    // ปุ่มลอย → การ์ดโปรกลางจอ (Esc ปิด)
    await page.locator(".fe-float").click({ force: true }); // ปุ่มเด้งขึ้นลงตลอด (ไม่ "นิ่ง")
    const dlg = page.locator("[data-fest-modal] [role=dialog]");
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText(`ฉลองทดสอบ ${TAG}`);
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);

    // ปิดแถบบนสุด → จำไว้
    await page.locator("[data-fest-strip-x]").click();
    await page.goto("/products");
    await expect(page.locator(".fe-strip")).toHaveCount(0);
    await expect(page.locator("[data-fest-pill]")).toBeVisible();
    await expect(page.locator(".fe-hero")).toHaveCount(0); // แบนเนอร์เฉพาะหน้าแรก

    // มือถือ: ไม่ล้นจอ
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator(".fe-hero")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

    // ปิดเทศกาล → หน้าร้านกลับเหมือนเดิม
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/admin/home/festivals");
    await expect(async () => {
      await ed.locator('[data-fest-on="anniv"]').uncheck();
      await expect(ed.locator("[data-fest-bar]")).toContainText("ยังไม่บันทึก", { timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await ed.locator("[data-fest-save]").click();
    await expect(ed.locator("[data-fest-bar]")).toContainText("บันทึกแล้ว", { timeout: 15_000 });
    await page.goto("/");
    await expect(page.locator(".fe-hero, [data-fest-pill], .fe-strip")).toHaveCount(0);
  } finally {
    await q(`UPDATE "ShopSetting" SET festivals=$1 WHERE id='shop'`, [JSON.stringify(old ?? {})]);
    await q(`DELETE FROM "Coupon" WHERE code=$1`, [CODE]);
  }
});
