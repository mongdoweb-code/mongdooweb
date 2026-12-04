// การ์ด "แจ้งเมื่อมีของ" (สินค้าหมด) + ป๊อปอัป QR แอดไลน์ + ปุ่มบนการ์ดสินค้า
// - การ์ดเด่น: กระดิ่ง, จำนวนคนที่รอ, ปุ่มใหญ่ → เลือกช่องทาง LINE/โทร/อีเมล → บันทึก → จำไว้ในเครื่อง (กลับมาเห็น "ฝากไว้แล้ว")
// - การ์ดสินค้าที่หมด: ปุ่ม "แจ้งเมื่อมีของ" → หน้าสินค้า #restock เปิดฟอร์มให้ทันที
// - คอมพิวเตอร์: ปุ่ม LINE เปิดป๊อปอัป QR (ลิงก์เดิมยังอยู่) · มือถือ: ไม่เปิดป๊อปอัป
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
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
const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: false });
};

test("แจ้งเมื่อมีของ: การ์ดเด่น · เลือกช่องทาง · จำในเครื่อง · ปุ่มบนการ์ดสินค้า · ป๊อปอัป QR แอดไลน์", async ({ browser }) => {
  test.setTimeout(150_000);
  const TAG = Date.now().toString(36);
  const [cat] = await q<{ id: string; slug: string }>(`SELECT id, slug FROM "Category" WHERE slug='underwater-light'`);
  const id = `e2erestock${TAG}`;
  const slug = `e2e-restock-${TAG}`;
  const name = `โคมไฟทดสอบแจ้งของเข้า ${TAG}`;
  await q(
    `INSERT INTO "Product" (id, sku, slug, name, description, "priceSatang", "trackStock", stock, "inStock", "lightColor", "categoryId", "sortOrder", "updatedAt")
     VALUES ($1, $2, $3, $4, '<p>ทดสอบ</p>', 250000, true, 0, false, 'WHITE', $5, 99000, now())`,
    [id, `E2E-RS-${TAG}`, slug, name, cat.id],
  );
  // ลูกค้าคนอื่นรออยู่แล้ว 2 คน
  await q(`INSERT INTO "StockAlert" (id, "productId", phone) VALUES ($1, $2, '0811111111'), ($3, $2, '0822222222')`, [`sa1${TAG}`, id, `sa2${TAG}`]);
  await refreshStorefront(browser);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  try {
    await page.goto(`/product/${slug}`);
    const card = page.locator("[data-restock]");
    await expect(card.locator(".sa-title")).toContainText("แจ้งคุณทันทีที่ของเข้า");
    await expect(card.locator("[data-sa-waiting]")).toContainText("2 คน");
    await expect(page.locator(".pdp-stock.out")).toBeVisible();
    await shot(page, "restock-closed");

    // ป๊อปอัป QR แอดไลน์ (คอมพิวเตอร์)
    const line = card.locator("a.sa-line");
    await expect(line).toHaveAttribute("href", /^https:\/\/line\.me\/R\/oaMessage\//);
    await line.click();
    const dlg = page.locator("dialog[data-line-qr][open]");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".lq-qr svg")).toBeVisible();
    await expect(dlg.locator(".lq-prod")).toContainText(`E2E-RS-${TAG}`);
    await expect(dlg.locator("[data-line-open]")).toHaveAttribute("href", /oaMessage/);
    await shot(page, "line-qr-popup");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[data-line-qr][open]")).toHaveCount(0);

    // เปิดฟอร์ม → ไม่กรอก = เตือน → LINE ID + เบอร์ (คนละแท็บ) → บันทึก
    await card.locator("button.l10-sa-btn").click();
    const form = card.locator("form.l10-sa-form");
    await expect(form.locator('[data-sa-ch="lineId"]')).toHaveAttribute("aria-pressed", "true");
    await shot(page, "restock-open");
    await page.waitForTimeout(1600); // กันบอท: ส่งเร็วกว่า 1.5 วิ ถูกเมิน
    await form.locator("button[type=submit]").click();
    await expect(form.locator(".l2-err")).toContainText("อย่างน้อย 1 ช่อง");
    await form.locator("input[name=lineId]").fill("@restocktester");
    await form.locator('[data-sa-ch="phone"]').click();
    await form.locator("input[name=phone]").fill("089-999-0000");
    await expect(form.locator('[data-sa-ch="lineId"] .sa-dot')).toBeVisible();
    await form.locator("button[type=submit]").click();
    await expect(card.locator(".l10-sa-ok")).toContainText("ทาง LINE / ทางโทรศัพท์");
    await shot(page, "restock-done");
    const rows = await q<{ phone: string; lineId: string }>(`SELECT phone, "lineId" FROM "StockAlert" WHERE "productId"=$1 AND "lineId" IS NOT NULL`, [id]);
    expect(rows).toEqual([{ phone: "0899990000", lineId: "@restocktester" }]);

    // กลับมาอีกครั้ง → "ฝากไว้แล้ว" + จำนวนคนรอ 3 · เปลี่ยนช่องทาง = ค่าเดิมกรอกไว้ให้
    await page.reload();
    await expect(card.locator(".sa-already")).toContainText("ฝากแจ้งเตือนสินค้านี้ไว้แล้ว");
    await expect(card.locator("[data-sa-waiting]")).toContainText("3 คน");
    await card.locator(".sa-already .sa-link").click();
    await expect(form.locator("input[name=lineId]")).toHaveValue("@restocktester");

    // การ์ดสินค้าที่หมดในหน้าหมวด → ปุ่ม "แจ้งเมื่อมีของ" → #restock เปิดฟอร์มทันที (เครื่องใหม่ ไม่เคยฝาก)
    const fresh = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const p2 = await fresh.newPage();
    await p2.goto(`/category/${cat.slug}?per=36&sort=new`);
    const notify = p2.locator(`.prod-card:has-text("${name}") a[data-notify]`);
    await expect(notify).toHaveAttribute("href", `/product/${slug}#restock`);
    await expect(notify).toContainText("แจ้งเมื่อมีของ");
    await notify.click();
    await expect(p2.locator("form.l10-sa-form")).toBeVisible();
    await expect(p2.locator("form.l10-sa-form input[name=lineId]")).toBeFocused();
    await fresh.close();

    // มือถือ: ปุ่ม LINE ไม่เปิดป๊อปอัป (เปิดแอป LINE ตามลิงก์)
    const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const pm = await mob.newPage();
    await pm.goto(`/product/${slug}`);
    await shot(pm, "restock-mobile");
    const [popup] = await Promise.all([pm.waitForEvent("popup", { timeout: 5000 }).catch(() => null), pm.locator("a.sa-line").click()]);
    await expect(pm.locator("dialog[data-line-qr][open]")).toHaveCount(0);
    await popup?.close();
    await mob.close();

    // โหมดกลางคืน
    await ctx.addCookies([{ name: "mdw_theme", value: "dark", url: page.url() }]);
    await page.reload();
    await shot(page, "restock-dark");
  } finally {
    await ctx.close();
    await q(`DELETE FROM "StockAlert" WHERE "productId"=$1`, [id]);
    await q(`DELETE FROM "Product" WHERE id=$1`, [id]);
    await refreshStorefront(browser);
  }
});
