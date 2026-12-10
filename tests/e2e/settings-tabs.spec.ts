// หน้าตั้งค่าร้านแบบแท็บหมวด (แบบ A): แท็บซ่อน/แสดงกล่อง, ?tab= และ #hash, ค้นหา, ตัวนับช่องที่แก้ไข,
// ช่องที่ผิดอยู่แท็บอื่น → สลับแท็บให้, แถบบันทึกติดล่างจอ
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

const V = " >> visible=true";

async function q<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = new pg.Client({ connectionString: (process.env.DATABASE_URL ?? "").replace(/\?.*$/, "") });
  await db.connect();
  try {
    return (await db.query(sql, params)).rows as T[];
  } finally {
    await db.end();
  }
}

test("ตั้งค่าร้าน: แท็บหมวด + ค้นหา + #hash + แถบบันทึก", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto("/admin/settings");

  // ค่าเริ่มต้น = แท็บร้านค้า: เห็นข้อมูลร้าน ไม่เห็นเอกสารขาย
  await expect(page.locator('[data-set-tab-btn="shop"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#legalName")).toBeVisible();
  await expect(page.locator("#taxId")).toBeHidden();
  await expect(page.locator("#codBox")).toBeHidden();
  const shopH = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(shopH).toBeLessThan(2000);

  // เปลี่ยนแท็บ → URL จำแท็บไว้
  await page.click('[data-set-tab-btn="docs"]');
  await expect(page).toHaveURL(/\?tab=docs$/);
  await expect(page.locator("#taxId")).toBeVisible();
  await expect(page.locator("#docTagline")).toBeVisible();
  await expect(page.locator("#legalName")).toBeHidden();
  // กล่องเรียงแบบ masonry 2 คอลัมน์: ภาษี/โลโก้ กับ เลขที่เอกสาร อยู่คนละคอลัมน์ แถวเดียวกัน
  const a = (await page.locator("#docTax").boundingBox())!;
  const b = (await page.locator("#docNumbers").boundingBox())!;
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  expect(b.x).toBeGreaterThan(a.x + a.width);

  await page.click('[data-set-tab-btn="pay"]');
  await expect(page.locator("#codBox")).toBeVisible();
  await expect(page.locator("#promptpayId")).toBeVisible();
  await page.click('[data-set-tab-btn="ship"]');
  await expect(page.locator("#weightBox")).toBeVisible();
  await expect(page.locator('a.set-link[href="/admin/settings/carriers"]')).toBeVisible();
  await page.click('[data-set-tab-btn="admin"]');
  await expect(page.locator("#navStyle")).toBeVisible();
  await page.click('[data-set-tab-btn="email"]');
  await expect(page.locator("#emailTest")).toBeVisible();

  // ?tab= ตอนเปิดหน้า
  await page.goto("/admin/settings?tab=notify");
  await expect(page.locator("#autoCancelDays")).toBeVisible();
  await expect(page.locator("#legalName")).toBeHidden();

  // #hash → เปิดแท็บของกล่องนั้น
  await page.goto("/admin/settings#watermark");
  await expect(page.locator("#watermark")).toBeVisible();
  await expect(page.locator('[data-set-tab-btn="front"]')).toHaveAttribute("aria-selected", "true");
  await page.goto("/admin/settings#signerName");
  await expect(page.locator("#signerName")).toBeVisible();

  // ค้นหา: ข้ามแท็บ
  await page.fill("[data-set-search]", "COD");
  await expect(page.locator("#codBox")).toBeVisible();
  await expect(page.locator("#legalName")).toBeHidden();
  await expect(page.locator(".set-cap")).toContainText("พบ");
  await page.fill("[data-set-search]", "ไม่มีคำนี้แน่นอน-xyz");
  await expect(page.locator(".set-cap")).toContainText("ไม่พบ");
  await page.fill("[data-set-search]", "");

  // แก้ไขช่อง → ตัวนับ + จุดบนแท็บ
  await page.goto("/admin/settings?tab=shop");
  const bar = page.locator("[data-set-bar]");
  await expect(bar.locator("[data-set-dirty]")).toHaveAttribute("data-set-dirty", "0");
  const hours = (await q<{ h: string | null }>(`SELECT "businessHours" h FROM "ShopSetting" WHERE id='shop'`))[0].h;
  await page.fill("#businessHours", `${hours ?? ""} `.trim() + " ");
  await expect(bar.locator("[data-set-dirty]")).toHaveAttribute("data-set-dirty", "1");
  await expect(page.locator('[data-set-tab-btn="shop"] .set-dot')).toHaveCount(1);
  await expect(bar.locator("[data-set-reset]")).toBeVisible();

  // ช่องบังคับว่างในแท็บอื่น → กดบันทึกจากแท็บเอกสาร → สลับกลับมาแท็บร้านค้าให้ ไม่บันทึก
  await page.fill("#legalName", "");
  await page.click('[data-set-tab-btn="docs"]');
  await expect(page.locator("#legalName")).toBeHidden();
  await bar.locator("button[type=submit]").click();
  await expect(page.locator("#legalName")).toBeVisible();
  await expect(page.locator(".set-page")).toHaveAttribute("data-tab", "shop");

  // บันทึกจริง (ค่าเดิม) จากแถบล่าง → สำเร็จ ตัวนับกลับเป็น 0
  await page.goto("/admin/settings?tab=docs");
  await page.fill("#quoteValidDays", (await page.inputValue("#quoteValidDays")) || "30");
  await expect(bar.locator("[data-set-dirty]")).toHaveAttribute("data-set-dirty", "1");
  await bar.locator("button[type=submit]").click();
  await expect(page.locator(".login-info[role=status]" + V).first()).toContainText("บันทึกการตั้งค่าแล้ว");
  await expect(bar.locator("[data-set-dirty]")).toHaveAttribute("data-set-dirty", "0");

  // แถบบันทึกติดล่างจอ
  const box = (await bar.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(901);
  expect(errors).toEqual([]);
});

test("ตั้งค่าร้าน: มือถือ — แท็บเลื่อนแนวนอน ไม่มีสกอร์บาร์แนวนอนทั้งหน้า", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await login(page);
  await page.goto("/admin/settings?tab=docs");
  await expect(page.locator("#taxId")).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(1);
  // กล่องเป็นคอลัมน์เดียว
  const a = (await page.locator("#docTax").boundingBox())!;
  const b = (await page.locator("#docNumbers").boundingBox())!;
  expect(b.y).toBeGreaterThan(a.y + a.height - 1);
});
