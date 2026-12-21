// รอบตรวจหน้าคำสั่งซื้อ (2026-12-21): แท็บสถานะขึ้นบรรทัดใหม่ (ไม่มีเลื่อนซ้ายขวา) · แถวรายการบนแล็ปท็อปไม่ตัดเลขที่/วันที่
// · มือถือ: แท็บเป็นชิป, แถวยอดรวมเป็นการ์ดเต็มกว้าง · ช่องค้นหามีแว่นขยายทุกหน้า · ปุ่มสร้างใบแจ้งหนี้มีกรอบ
import { expect, test } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const ID = `e2e-opf-${TAG}`;
const NO = `MDW-E2F-${TAG.slice(-6).toUpperCase()}`;
const LONG = "บริษัท ไลท์ติ้ง เอ็นจิเนียริ่ง แอนด์ คอนสตรัคชั่น (ประเทศไทย) จำกัด (สำนักงานใหญ่) ทดสอบชื่อยาว";
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
test.beforeAll(async () => {
  await q(
    `INSERT INTO "Order" (id, "orderNo", status, "customerName", phone, "addressLine", subdistrict, district, province, "postalCode", "subtotalSatang", "shippingMethod", "shippingName", "shippingSatang", "totalSatang", "updatedAt")
     VALUES ($1,$2,'AWAITING_SLIP',$3,'0812345670','1 ถนนทดสอบ','บางกรวย','บางกรวย','นนทบุรี','11130',59000,'std','ส่งธรรมดา',0,59000,now())`,
    [ID, NO, LONG],
  );
});
test.afterAll(async () => {
  await q(`DELETE FROM "Order" WHERE id=$1`, [ID]);
});

test("แล็ปท็อป 1280: แท็บไม่ล้น · แถวเตี้ย ชื่อยาวตัดด้วย … · ปุ่มใบแจ้งหนี้มีกรอบ", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  await page.goto(`/admin?tab=ALL&q=${NO}`);
  const tabs = page.locator(".toolbar .tabs");
  const t = await tabs.evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, ov: getComputedStyle(el).overflowX }));
  expect(t.over).toBeLessThanOrEqual(0);
  const row = page.locator("#ordersTbl tbody tr").filter({ hasText: NO });
  await expect(row).toHaveCount(1);
  const h = (await row.boundingBox())!.height;
  expect(h).toBeLessThanOrEqual(80);
  const id = await row.locator("td.c-id").evaluate((el) => getComputedStyle(el).whiteSpace);
  expect(id).toBe("nowrap");
  await expect(row.locator("td.c-cust .row-link")).toHaveAttribute("title", LONG);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);

  await page.goto(`/admin?tab=ALL&open=${NO}`);
  const iv = page.locator("#ivFromOrder");
  await expect(iv).toHaveClass(/btn-outline/);
  await expect(page.locator(".d-head .d-when")).toBeVisible();
});

test("มือถือ 390: แท็บเป็นชิปขึ้นบรรทัดใหม่ · แถวยอดรวมพอดีจอ · ไม่ล้นแนวนอน", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/admin?tab=ALL");
  const tabs = page.locator(".toolbar .tabs");
  const t = await tabs.evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, rows: new Set([...el.querySelectorAll(".tab")].map((a) => Math.round(a.getBoundingClientRect().top))).size }));
  expect(t.over).toBeLessThanOrEqual(0);
  expect(t.rows).toBeGreaterThan(1);
  const sum = page.locator("#ordersTbl .dsum-row");
  await expect(sum).toBeVisible();
  const b = (await sum.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(390);
  const amt = (await sum.locator(".dsum-row-amt").boundingBox())!;
  expect(amt.x + amt.width).toBeLessThanOrEqual(390);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
});

test("ช่องค้นหาที่ไม่มีไอคอนในโค้ด (เคลม/คูปอง/สินค้า) ได้แว่นขยายจาก CSS", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  for (const [url, sel] of [["/admin/claims", "#cq"], ["/admin/coupons", ".search input[type=search]"], ["/admin/products", ".search input[type=search]"]] as const) {
    await page.goto(url);
    const bg = await page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bg, url).toContain("svg");
  }
  // หน้าคำสั่งซื้อมีไอคอนในโค้ดอยู่แล้ว → ไม่ซ้อนสองอัน
  await page.goto("/admin");
  const bg = await page.locator("#q").evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(bg).toBe("none");
});
