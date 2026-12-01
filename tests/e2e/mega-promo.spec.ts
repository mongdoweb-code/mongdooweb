// เมนูหมวดสินค้า (Mega menu): ตั้งกล่องตัวช่วยเลือกไฟ + เลือกสินค้าแนะนำเองจากหลังบ้าน → หน้าร้านเปลี่ยนตาม · ลิงก์ผิดแจ้งเตือน · ซ่อนทั้งหมด · คืนค่าเดิม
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

test("ตั้งกล่องแนะนำในเมนูหมวดสินค้า → หน้าร้านแสดงตามที่ตั้ง แล้วคืนค่าเดิม", async ({ page }) => {
  const old = await cfg();
  const TAG = Date.now().toString(36).slice(-5);
  // สินค้าที่สั่งซื้อได้ (มีราคา มีของ) และไม่ใช่สินค้าขายดี — ให้เห็นว่าเลือกเองได้จริง
  const [prod] = await q<{ slug: string; sku: string; name: string }>(
    `SELECT p.slug, p.sku, p.name FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
     WHERE p."isActive" AND NOT p."isService" AND c."isActive" AND p."priceSatang" > 0 AND (NOT p."trackStock" OR p.stock > 0) AND p.sku <> ''
     ORDER BY p."isBestSeller" ASC, p."sortOrder" DESC LIMIT 1`,
  );
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto("/admin/home/mega");
    const ed = page.locator("[data-mega-editor]" + V);
    await expect(async () => {
      await ed.locator("#mgTitle").fill(`เลือกไฟไม่ถูก? ${TAG}`);
      await expect(ed.locator(".mg-unsaved")).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await ed.locator("#mgEyebrow").fill("ผู้ช่วยส่วนตัว");
    await ed.locator("#mgCta").fill("ขอใบเสนอราคา");
    await ed.locator("#mgHref").fill("javascript:alert(1)");
    await ed.locator(".mg-sw-orange").click();
    await ed.locator("[data-mg-save]").click();
    await expect(ed.getByRole("alert")).toContainText("ลิงก์");
    await ed.getByRole("button", { name: "ขอใบเสนอราคา" }).click(); // ปุ่มลิงก์ด่วน → /quote
    await expect(ed.locator("#mgHref")).toHaveValue("/quote");

    // สินค้าแนะนำ: เลือกเอง (ค้นหาด้วย SKU) + หัวข้อ/ปุ่มใหม่
    await ed.locator('[data-mg-mode="pick"]').check();
    await ed.locator("[data-mg-search]").fill(prod.sku);
    await ed.locator(`[data-mg-hit="${prod.slug}"]`).click();
    await expect(ed.locator(`[data-mg-picked="${prod.slug}"]`)).toBeVisible();
    await ed.getByRole("button", { name: "โปรเดือนนี้" }).click();
    await ed.locator("#mgBtn").fill("ซื้อเลย");
    const pv = ed.locator("[data-mega-preview]");
    await expect(pv.locator(".mp-finder.mp-f-orange")).toContainText(`เลือกไฟไม่ถูก? ${TAG}`);
    await expect(pv.locator(".mp-best")).toContainText(prod.name);
    await expect(pv.locator(".mp-best")).toContainText("โปรเดือนนี้");
    await ed.locator("[data-mg-save]").click();
    await expect.poll(async () => JSON.stringify(await cfg()), { timeout: 20_000 }).toContain(TAG);
    const saved = (await cfg()) as { best: { mode: string; pick: string }; finder: { href: string; style: string } };
    expect([saved.best.mode, saved.best.pick, saved.finder.href, saved.finder.style]).toEqual(["pick", prod.slug, "/quote", "orange"]);

    // หน้าร้าน: ชี้ "หมวดสินค้า" แล้วดูกล่อง
    const openMega = async () => { await page.goto("/products"); await page.locator("#megaBtn").hover(); await expect(page.locator("#navMega")).toHaveClass(/open/); };
    const promo = page.locator("#megaPanel .mega-promo");
    await expect.poll(async () => { await openMega(); return promo.locator(".mp-finder b").innerText(); }, { timeout: 20_000 }).toContain(TAG);
    await expect(promo.locator(".mp-finder")).toHaveClass(/mp-f-orange/);
    await expect(promo.locator(".mp-finder small")).toHaveText("ผู้ช่วยส่วนตัว");
    await expect(promo.locator(".mp-finder a")).toHaveAttribute("href", "/quote");
    const best = promo.locator(".mp-best");
    await expect(best).toHaveAttribute("data-mega-best", prod.slug);
    await expect(best.locator("small")).toHaveText("โปรเดือนนี้");
    await expect(best.locator("b a")).toHaveAttribute("href", `/product/${encodeURIComponent(prod.slug)}`);
    await expect(best.locator("button[data-add]")).toHaveText("ซื้อเลย");

    // ซ่อนทั้ง 2 กล่อง → รายการหมวดเต็มความกว้าง
    await page.goto("/admin/home/mega");
    await ed.locator("[data-mg-finder-show]").uncheck();
    await ed.locator("[data-mg-best-show]").uncheck();
    await expect(ed.locator("[data-mega-preview]")).toContainText("ซ่อนทั้ง 2 กล่อง");
    await ed.locator("[data-mg-save]").click();
    await expect.poll(async () => JSON.stringify(await cfg()), { timeout: 20_000 }).toContain('"show":false');
    await expect.poll(async () => { await openMega(); return page.locator("#megaPanel .mega-in.no-promo").count(); }, { timeout: 20_000 }).toBe(1);
    await expect(promo).toHaveCount(0);

    // คืนค่าเดิม
    await page.goto("/admin/home/mega");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "คืนค่าเดิม" }).click();
    await expect.poll(async () => cfg(), { timeout: 20_000 }).toEqual({});
    await expect.poll(async () => { await openMega(); return promo.locator(".mp-finder a").getAttribute("href"); }, { timeout: 20_000 }).toBe("/#finder");
    await expect(promo.locator(".mp-finder b")).toHaveText("ไม่แน่ใจว่าควรใช้รุ่นไหน?");
  } finally {
    await q(`UPDATE "ShopSetting" SET "megaPromo"=$1::jsonb WHERE id='shop'`, [JSON.stringify(old ?? {})]);
  }
});
