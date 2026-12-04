// ซื้อคู่กัน: ตั้งค่าทั้งร้าน → กล่องในฟอร์มสินค้า (ปักหมุด + ข้อความ + ใส่คู่กลับ) → หน้าสินค้า "ใส่ตะกร้าทั้งชุด" + บันทึกสถิติ
// → ตะกร้า/หน้าชำระเงินเตือนเมื่อโคมยังไม่มีหม้อแปลงแรงดันเดียวกัน (+ เพิ่ม) → ภาพรวมหลังบ้าน
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";
import { refreshStorefront } from "./storefront-fixtures";

async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: (process.env.DATABASE_URL ?? "").replace(/\?.*$/, "") });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const shopPairs = async () => (await q<{ p: Record<string, unknown> }>(`SELECT pairs p FROM "ShopSetting" WHERE id='shop'`))[0].p;
const pairsOf = async (id: string) => (await q<{ p: { mode: string; pins: { id: string; note: string }[] } | null }>(`SELECT pairs p FROM "Product" WHERE id=$1`, [id]))[0].p;

test("ซื้อคู่กัน: ปักหมุด + ใส่คู่กลับ → ใส่ตะกร้าทั้งชุด → เตือนหม้อแปลงในตะกร้า/หน้าชำระเงิน", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const TAG = Date.now().toString(36);
  const old = await shopPairs();
  // ฐานข้อมูลที่ seed ใหม่ (CI) มีแค่หมวดเริ่มต้น → ไม่มีหมวดไหนใช้หมวดไฟใต้น้ำแทน (ระบบจับหม้อแปลงจากชื่อ "หม้อแปลง" อยู่แล้ว)
  const cat = async (slug: string) =>
    (await q<{ id: string }>(`SELECT id FROM "Category" WHERE slug = ANY($1) ORDER BY (slug = $2) DESC LIMIT 1`, [[slug, "underwater-light"], slug]))[0].id;
  const [uw, psuCat, ctl] = await Promise.all([cat("underwater-light"), cat("power-supply"), cat("led-controller")]);
  const mk = async (key: string, name: string, catId: string, price: number, acc: boolean) => {
    const id = `e2epair${key}${TAG}`;
    await q(
      `INSERT INTO "Product" (id, sku, slug, name, description, "priceSatang", "isAccessory", "lightColor", "categoryId", "sortOrder", "updatedAt")
       VALUES ($1, $2, $3, $4, '<p>ทดสอบซื้อคู่กัน</p>', $5, $6, 'WHITE', $7, 99000, now())`,
      [id, `E2E-PAIR-${key.toUpperCase()}-${TAG}`, `e2e-pair-${key}-${TAG}`, name, price, acc, catId],
    );
    return { id, slug: `e2e-pair-${key}-${TAG}`, sku: `E2E-PAIR-${key.toUpperCase()}-${TAG}`, name };
  };
  const light = await mk("light", `ไฟใต้น้ำทดสอบคู่ 9W DC12V ${TAG}`, uw, 90000, false);
  const psu = await mk("psu", `หม้อแปลง DC12V ทดสอบคู่ ${TAG}`, psuCat, 100, true); // ถูกที่สุด → ระบบเลือกเป็นอันดับแรก
  const acc = await mk("acc", `ขั้วต่อสายทดสอบคู่ ${TAG}`, ctl, 5000, true);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);

    // 1) ตั้งค่าทั้งร้าน (บันทึกแล้วหน้าร้านอ่านข้อมูลใหม่ด้วย)
    await page.goto("/admin/products/pairs");
    const set = page.locator("#pairSettings" + V);
    await set.locator("#pTitle").fill(`ซื้อคู่กัน ${TAG}`);
    await set.locator('input[name="on"]').check();
    await set.locator('input[name="warn"]').check();
    await set.locator('input[name="src_psu"]').check();
    await set.locator('button[type=submit]').click();
    await expect(page.locator(".ok-box" + V)).toContainText("บันทึก");
    expect(await shopPairs()).toMatchObject({ title: `ซื้อคู่กัน ${TAG}`, on: true, warn: true });

    // 2) กล่องในฟอร์มสินค้า: หม้อแปลงแรงดันเดียวกันขึ้นในรายการอัตโนมัติ · ปักหมุดขั้วต่อ + ข้อความ + ใส่คู่กลับ
    await page.goto(`/admin/products/${light.id}`);
    const box = page.locator("[data-pairs-box]" + V);
    await expect(box.locator(`[data-pair-auto="${psu.id}"]`)).toBeVisible();
    await box.locator("[data-pair-search]").fill(acc.sku);
    await box.locator(`[data-pair-result="${acc.id}"]`).click();
    await expect(box.locator('[data-pair-mode="mix"] input')).toBeChecked(); // ปักหมุดแล้วเปลี่ยนเป็นโหมดผสมเอง
    await box.locator(`[data-pair-pin="${acc.id}"] .pr-note`).fill("ใช้ต่อสายโคมรุ่นนี้");
    await box.locator('input[name="pairBack"]').check();
    await expect(box.locator("[data-pair-preview]")).toContainText(acc.name);
    await page.locator('button[type=submit]:has-text("บันทึก")' + V).first().click();
    await expect.poll(() => pairsOf(light.id), { timeout: 20_000 }).toMatchObject({ mode: "mix", pins: [{ id: acc.id, note: "ใช้ต่อสายโคมรุ่นนี้" }] });
    expect(await pairsOf(acc.id)).toMatchObject({ mode: "mix", pins: [{ id: light.id }] }); // ใส่คู่กลับ

    // 3) หน้าสินค้า: ปักหมุดก่อน + หม้อแปลง · ติ๊กไว้ทั้งคู่ · ใส่ตะกร้าทั้งชุด
    await page.goto(`/product/${light.slug}`);
    const sec = page.locator("[data-pair-bundle]");
    await expect(sec.locator("h2")).toHaveText(`ซื้อคู่กัน ${TAG}`);
    const first = sec.locator("[data-pair-item]").first();
    await expect(first).toHaveAttribute("data-pair-item", acc.slug);
    await expect(first).toHaveAttribute("data-pair-source", "pin");
    await expect(first.locator(".pb-note")).toHaveText("ใช้ต่อสายโคมรุ่นนี้");
    const psuItem = sec.locator(`[data-pair-item="${psu.slug}"]`);
    await expect(psuItem).toHaveAttribute("data-pair-source", "psu");
    await expect(psuItem.locator(".pb-chk")).toBeChecked();
    await expect(first.locator(".pb-chk")).toBeChecked();
    // ไม่ติ๊กรายการอื่น (ถ้ามี) ให้ชุดมีแค่ 3 ชิ้น
    for (const el of await sec.locator("[data-pair-item] .pb-chk:checked").all()) {
      const id = await el.evaluate((e) => e.closest("[data-pair-item]")!.getAttribute("data-pair-item"));
      if (id !== acc.slug && id !== psu.slug) await el.uncheck();
    }
    await expect(sec.locator("[data-pair-total]")).toHaveText(/฿?\s*951/);
    await page.evaluate(() => localStorage.removeItem("mdw_cart"));
    await sec.locator("[data-pair-add-all]").click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("mdw_cart") || "{}"))).toEqual({ [light.slug]: 1, [acc.slug]: 1, [psu.slug]: 1 });
    await expect.poll(async () => Number((await q<{ n: string }>(`SELECT count(*) n FROM "PairEvent" WHERE product=$1 AND bundle`, [light.slug]))[0].n), { timeout: 10_000 }).toBe(2);

    // 4) ตะกร้า: มีแต่โคม → เตือนหม้อแปลง DC12V + ปุ่มเพิ่ม → เพิ่มแล้วเตือนหาย
    // ตั้งตะกร้าใหม่แล้วโหลดซ้ำ — ทำซ้ำจนตะกร้ามีแต่โคม (เครื่องช้า: งานใส่ตะกร้าก่อนหน้าอาจเขียนทับ)
    await expect(async () => {
      await page.evaluate((s) => localStorage.setItem("mdw_cart", JSON.stringify({ [s]: 1 })), light.slug);
      await page.reload();
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem("mdw_cart") || "{}"))).toEqual({ [light.slug]: 1 });
    }).toPass({ timeout: 20_000 });
    await page.locator("#cartBtn").click();
    const warn = page.locator("[data-pair-warn]");
    await expect(warn).toContainText("DC12V");
    await warn.locator("[data-up]").first().click();
    await expect(warn).toHaveCount(0);

    // 5) หน้าชำระเงิน: เตือนแบบเดียวกัน + เพิ่มได้ในขั้นแรก
    await page.evaluate((s) => localStorage.setItem("mdw_cart", JSON.stringify({ [s]: 1 })), light.slug);
    await page.goto("/checkout");
    const cw = page.locator("#pairWarn");
    await expect(cw).toBeVisible();
    await expect(cw).toContainText("DC12V");
    await cw.locator("[data-co-add]").first().click();
    await expect(cw).toBeHidden();

    // 6) ภาพรวมหลังบ้าน: โหมดผสม + นับการใส่ตะกร้า
    await page.goto(`/admin/products/pairs?q=${encodeURIComponent(light.sku)}`);
    const row = page.locator(`[data-pair-row="${light.slug}"]` + V);
    await expect(row.locator("[data-pair-mode-pill]")).toHaveAttribute("data-pair-mode-pill", "mix");
    await expect(row.locator("td").nth(3)).toHaveText("2");
  } finally {
    await q(`UPDATE "ShopSetting" SET pairs=$1 WHERE id='shop'`, [JSON.stringify(old)]);
    await q(`DELETE FROM "PairEvent" WHERE product = ANY($1)`, [[light.slug, acc.slug, psu.slug]]);
    for (const p of [light, psu, acc]) await q(`DELETE FROM "Product" WHERE id=$1`, [p.id]).catch(() => q(`UPDATE "Product" SET "isActive"=false WHERE id=$1`, [p.id]));
    await refreshStorefront(browser); // ล้างแคชหน้าร้านหลังคืนค่า
  }
});
