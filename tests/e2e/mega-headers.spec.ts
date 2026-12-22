// เมนูหมวดสินค้า: แก้หัวคอลัมน์ (กลุ่มหมวด) + ข้อความแถบล่างจากหลังบ้าน → เมนูหน้าร้าน ลิ้นชักมือถือ หน้า /categories และช่องกลุ่มของหมวดหลังบ้านเปลี่ยนตาม · ช่องว่างแจ้งเตือน · คืนค่าเดิม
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
const cfg = async () => (await q<{ m: Record<string, unknown> }>(`SELECT "megaPromo" m FROM "ShopSetting" WHERE id='shop'`))[0].m;

test("แก้หัวคอลัมน์ + แถบล่างของเมนูหมวดสินค้า", async ({ page }) => {
  const old = await cfg();
  const TAG = Date.now().toString(36).slice(-4);
  const WATER = `งานสระและน้ำพุ ${TAG}`;
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto("/admin/home/mega");
    const ed = page.locator("[data-mega-editor]" + V);
    // ช่องว่าง = แจ้งเตือน
    await expect(async () => {
      await ed.locator('[data-mg-group="outdoor"]').fill(" ");
      await expect(ed.locator(".mg-unsaved")).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await ed.locator("[data-mg-save]").click();
    await expect(ed.getByRole("alert")).toContainText("หัวคอลัมน์");
    await ed.locator('[data-mg-group="outdoor"]').fill("สวนและภายนอก");
    await ed.locator('[data-mg-group="water"]').fill(WATER);
    await expect(ed.locator(".mg-cols-pv")).toContainText(WATER);
    await ed.locator("[data-mg-foot-text]").fill(`มี {n} หมวด · ส่งฟรี ${TAG}`);
    await ed.locator("[data-mg-foot-link]").fill("ดูทุกหมวด");
    await expect(ed.locator(".mg-foot-pv")).toContainText(/มี \d+ หมวด/);
    await ed.locator("[data-mg-save]").click();
    await expect.poll(async () => JSON.stringify(await cfg()), { timeout: 20_000 }).toContain(WATER);

    // หน้าร้าน: เมนู + แถบล่าง
    await page.goto("/");
    await page.locator("#megaBtn").hover();
    const mega = page.locator("#megaPanel");
    await expect(mega.locator(".mega-gh").first()).toHaveText(WATER);
    await expect(mega.locator("[data-mega-foot]")).toHaveText(new RegExp(`^มี \\d+ หมวด · ส่งฟรี ${TAG}$`));
    await expect(mega.locator("[data-mega-all]")).toHaveText("ดูทุกหมวด →");
    // หน้าหมวดสินค้าทั้งหมด
    await page.goto("/categories");
    await expect(page.locator("#gh-water")).toHaveText(WATER);
    // หลังบ้าน: ช่องกลุ่มของหมวดใช้ชื่อใหม่
    await page.goto("/admin/categories?edit=new");
    await expect(page.locator('#group option[value="WATER"]')).toHaveText(WATER);
    // มือถือ: ลิ้นชัก
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/");
    await expect(page.locator("#drawerCats .acc-btn").first()).toContainText(WATER);
  } finally {
    await q(`UPDATE "ShopSetting" SET "megaPromo" = $1 WHERE id='shop'`, [JSON.stringify(old ?? {})]);
  }
});
