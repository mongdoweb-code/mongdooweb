// หลังบ้าน SEO และการแชร์ลิงก์ (/admin/settings/seo): ตัวนับความยาว · ตัวอย่าง Google/การ์ดแชร์ · อัปโหลดรูป 1200×630 · รหัสยืนยันจากแท็ก meta
// → เมตาแท็กหน้าแรก (title/description/og:*/twitter) + ทุกหน้า (msvalidate.01) · กลับเป็นข้อความเดิม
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
let saved: unknown = null;
const img = path.join(os.tmpdir(), `seo-og-${Date.now().toString(36)}.png`);
test.beforeAll(async () => {
  saved = (await q<{ seo: unknown }>(`SELECT seo FROM "ShopSetting" WHERE id='shop'`))[0].seo;
  await q(`UPDATE "ShopSetting" SET seo='{}' WHERE id='shop'`);
  await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#1d6fb8" } }).png().toFile(img);
});
test.afterAll(async () => { await q(`UPDATE "ShopSetting" SET seo=$1 WHERE id='shop'`, [JSON.stringify(saved ?? {})]); });

test("ตั้งค่า SEO → เมตาแท็กหน้าร้าน + กลับเป็นค่าเดิม", async ({ page }) => {
  await login(page);
  await page.goto("/admin/settings?tab=front");
  await page.locator('a[href="/admin/settings/seo"]').first().click();
  await expect(page).toHaveURL(/\/admin\/settings\/seo$/);
  const ed = page.locator("[data-seo-editor]");
  await expect(ed.locator("[data-seo-save]")).toBeDisabled();
  await page.fill("#homeTitle", "สั้น");
  await expect(ed.locator('[data-seo-field="homeTitle"] ~ .seo-f-foot [data-seo-hint]')).toHaveAttribute("data-seo-hint", "short");
  await page.fill("#homeTitle", "ร้านทดสอบ SEO — ไฟ LED ใต้น้ำ สระว่ายน้ำ ราคาส่ง");
  await expect(ed.locator('[data-seo-field="homeTitle"] ~ .seo-f-foot [data-seo-hint]')).toHaveAttribute("data-seo-hint", "ok");
  await page.fill("#homeDesc", "คำอธิบายทดสอบสำหรับหน้าแรกของร้าน ไฟใต้น้ำ ไฟสระว่ายน้ำ กันน้ำ IP68 รับประกัน 1 ปี ส่งไวทั่วไทย");
  await expect(ed.locator("[data-seo-google] .seo-g-t")).toHaveText("ร้านทดสอบ SEO — ไฟ LED ใต้น้ำ สระว่ายน้ำ ราคาส่ง");
  // หัวข้อแชร์ว่าง = ใช้ของ Google
  await expect(ed.locator("[data-seo-card] b")).toHaveText("ร้านทดสอบ SEO — ไฟ LED ใต้น้ำ สระว่ายน้ำ ราคาส่ง");
  await page.fill("#shareTitle", "แชร์ทดสอบ: ไฟสระว่ายน้ำ");
  await expect(ed.locator("[data-seo-card] b")).toHaveText("แชร์ทดสอบ: ไฟสระว่ายน้ำ");
  await page.fill("#siteName", "ร้านทดสอบ");
  // รูปแชร์ → ตัด 1200×630
  await page.locator("#seoOgFile").setInputFiles(img);
  await expect(ed.locator("img[data-seo-og]")).toHaveAttribute("src", /^\/media\/seo\//);
  const ogSrc = await ed.locator("img[data-seo-og]").getAttribute("src");
  const meta = await sharp(Buffer.from(await (await page.request.get(ogSrc!)).body())).metadata();
  expect([meta.width, meta.height]).toEqual([1200, 630]);
  // รหัสยืนยัน: รหัสผิด = แจ้ง error / วางทั้งแท็ก = ดึงรหัสเอง
  await page.fill("#bingVerify", "รหัสผิด");
  await ed.locator("[data-seo-save]").click();
  await expect(page.locator(".srp.bad")).toBeVisible();
  await page.fill("#bingVerify", '<meta name="msvalidate.01" content="E2EBING1234567890" />');
  await ed.locator("[data-seo-save]").click();
  await expect(page.locator(".srp.ok")).toBeVisible();
  await expect(ed.locator("[data-seo-save]")).toBeDisabled();
  const row = (await q<{ seo: Record<string, string> }>(`SELECT seo FROM "ShopSetting" WHERE id='shop'`))[0].seo;
  expect(row).toMatchObject({ homeTitle: "ร้านทดสอบ SEO — ไฟ LED ใต้น้ำ สระว่ายน้ำ ราคาส่ง", siteName: "ร้านทดสอบ", bingVerify: "E2EBING1234567890" });

  // หน้าร้าน
  const shop = await page.context().newPage();
  await shop.goto("/");
  await expect(shop).toHaveTitle("ร้านทดสอบ SEO — ไฟ LED ใต้น้ำ สระว่ายน้ำ ราคาส่ง");
  const metaC = (sel: string) => shop.evaluate((s) => document.querySelector(s)?.getAttribute("content") ?? null, sel);
  expect(await metaC('meta[name="description"]')).toContain("คำอธิบายทดสอบสำหรับหน้าแรก");
  expect(await metaC('meta[property="og:title"]')).toBe("แชร์ทดสอบ: ไฟสระว่ายน้ำ");
  expect(await metaC('meta[property="og:site_name"]')).toBe("ร้านทดสอบ");
  expect(await metaC('meta[property="og:image"]')).toContain(ogSrc!);
  expect(await metaC('meta[name="msvalidate.01"]')).toBe("E2EBING1234567890");
  expect(await metaC('meta[name="google-site-verification"]')).toBeTruthy();
  // หน้าอื่นได้รหัสยืนยันด้วย
  await shop.goto("/products");
  expect(await metaC('meta[name="msvalidate.01"]')).toBe("E2EBING1234567890");

  // กลับเป็นข้อความเดิม → รูปที่อัปโหลดถูกลบ
  await ed.locator("[data-seo-reset]").click();
  await expect(page.locator(".srp.ok").last()).toBeVisible();
  await expect.poll(async () => JSON.stringify((await q<{ seo: unknown }>(`SELECT seo FROM "ShopSetting" WHERE id='shop'`))[0].seo)).toBe("{}");
  expect((await page.request.get(ogSrc!)).status()).toBe(404);
  await shop.goto("/");
  await expect(shop).toHaveTitle("มองดูเว็บ — ไฟ LED สระว่ายน้ำ น้ำพุ และภายนอกอาคาร");
  expect(await metaC('meta[name="msvalidate.01"]')).toBeNull();
  await shop.close();
});
