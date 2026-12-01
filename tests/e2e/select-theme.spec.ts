// ช่องเลือก (<select>) ในหลังบ้านเปิดเป็นรายการตามธีม: เมาส์/แป้นพิมพ์ · ค้นหาเมื่อมีตัวเลือกมาก · เลือกแล้วฟอร์มส่งเอง (AutoSelect)
// · ช่องที่ React ควบคุม (onChange) ได้ค่าใหม่ · Esc ปิด · ไม่มีรายการของเบราว์เซอร์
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

test("ช่องเลือกหมวดในหน้าสินค้า + ช่องเลือกในตัวแก้ไข (React)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  const cats = await q<{ id: string; nameTh: string }>(`SELECT id, "nameTh" FROM "Category" WHERE "isActive" ORDER BY "sortOrder" DESC LIMIT 1`);
  await page.goto("/admin/products");
  const sel = page.locator("select#cat" + V);
  await sel.click();
  const pop = page.locator("[data-select-pop]");
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-sx-opt][aria-selected="true"]')).toHaveText(/ทุกหมวด/);
  const optCount = await sel.locator("option").count();
  if (optCount >= 9) {
    await expect(pop.locator("[data-sx-search]")).toBeFocused();
    await pop.locator("[data-sx-search]").fill(cats[0].nameTh.slice(0, 6));
    await expect(pop.locator("[data-sx-opt]").first()).toContainText(cats[0].nameTh.slice(0, 6));
    await page.keyboard.press("Enter");
  } else {
    await pop.locator(`[data-sx-opt]:has-text("${cats[0].nameTh}")`).first().click();
  }
  // AutoSelect ส่งฟอร์มเอง → URL มี cat=
  await expect(page).toHaveURL(/[?&]cat=/);
  await expect(pop).toHaveCount(0);

  // แป้นพิมพ์: Enter เปิด · ลูกศรเลื่อน · Esc ปิดโดยไม่เปลี่ยนค่า
  const before = await page.locator("select#cat" + V).inputValue();
  await page.locator("select#cat" + V).focus();
  await page.keyboard.press("Enter");
  await expect(pop).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(pop).toHaveCount(0);
  expect(await page.locator("select#cat" + V).inputValue()).toBe(before);
  await expect(page.locator("select#cat" + V)).toBeFocused();

  // คลิกนอกรายการ = ปิด
  await page.locator("select#cat" + V).click();
  await expect(pop).toBeVisible();
  await page.mouse.click(5, 990);
  await expect(pop).toHaveCount(0);

  // ช่องที่ React ควบคุม: ตัวแก้ไขหน้ารับประกัน (ไอคอนการ์ด) → เปลี่ยนค่า + ขึ้น "ยังไม่ได้บันทึก"
  await page.goto("/admin/pages?p=warranty");
  const icon = page.locator('[data-warranty-layout] select[aria-label="การ์ด 1 ไอคอน"]' + V);
  const old = await icon.inputValue();
  await icon.click();
  const next = pop.locator(`[data-sx-opt]:not([data-value="${old}"])`).first();
  const val = await next.getAttribute("data-value");
  await next.click();
  await expect(icon).toHaveValue(val!);
  await expect(page.locator(".wl-unsaved" + V)).toBeVisible();
});
