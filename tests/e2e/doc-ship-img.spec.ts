// รายการค่าส่ง (SKU Shipping) ในเอกสารขาย: ไม่ได้เลือกรูป → แสดงรูปรถขนส่งเป็นค่าเริ่มต้น
// ทั้งตัวแก้ไข ตัวอย่าง A4 และหน้าพิมพ์ · กด "ไม่แสดงรูป" แล้วบันทึก → หายจากหน้าพิมพ์ · "ใช้รูปรถขนส่ง" เอากลับมาได้
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, buyableProduct, login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const QT = `e2e-ship-qt-${TAG}`;
const CUST = `e2e-ship-c-${TAG}`;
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
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบค่าส่ง', '0833333335', now())`, [CUST, `S${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, status, "issueDate", "validUntil", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
     VALUES ($1, 'QUOTATION', 'DRAFT', now(), now() + interval '30 days', $2, '{"name":"ลูกค้าทดสอบค่าส่ง"}', 58000, 58000, now())`,
    [QT, CUST],
  );
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,1,'E2E-S1','ไฟทดสอบค่าส่ง','ชิ้น',1000,50000)`, [`${QT}-1`, QT]);
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ($1,$2,2,'Shipping','ค่าส่งสินค้า','กล่อง',1000,8000)`, [`${QT}-2`, QT]);
});
let oldShip: string | null = null;
test.beforeAll(async () => {
  oldShip = (await q<{ v: string | null }>(`SELECT "shipLineImg" v FROM "ShopSetting" WHERE id='shop'`))[0]?.v ?? null;
});
test.afterAll(async () => {
  await q(`UPDATE "ShopSetting" SET "shipLineImg"=$1 WHERE id='shop'`, [oldShip]);
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [QT]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

test("ค่าส่งมีรูปรถขนส่งเริ่มต้น ลบได้ และเอากลับได้", async ({ page }) => {
  await login(page);
  await page.goto(`/admin/print/doc/${QT}`);
  await expect(page.locator(".sh-tbl .it-img img[src='/img/doc-truck.png']")).toHaveCount(1);
  expect((await page.request.get("/img/doc-truck.png")).status()).toBe(200);

  await page.goto(`/admin/docs/QUOTATION/${QT}/edit`);
  const ship = page.locator(".de-line").nth(1);
  await expect(ship.locator(".ln-img-btn img")).toHaveAttribute("src", "/img/doc-truck.png");
  await expect(page.locator(".sh-tbl .it-img img[src='/img/doc-truck.png']").first()).toBeVisible();
  await ship.locator(".ln-img-btn").click();
  await ship.getByRole("button", { name: "ไม่แสดงรูป" }).click();
  await expect(ship.locator(".ln-img-btn img")).toHaveCount(0);
  await expect(page.locator(".sh-tbl img[src='/img/doc-truck.png']")).toHaveCount(0);
  await page.getByRole("button", { name: "บันทึกฉบับร่าง" }).click();
  await expect.poll(async () => (await q<{ image: string | null }>(`SELECT image FROM "SalesDocumentItem" WHERE "documentId"=$1 AND sku='Shipping'`, [QT]))[0]?.image, { timeout: 15000 }).toBe("");
  await page.goto(`/admin/print/doc/${QT}`);
  await expect(page.locator(".sh-tbl img[src='/img/doc-truck.png']")).toHaveCount(0);

  await page.goto(`/admin/docs/QUOTATION/${QT}/edit`);
  const ship2 = page.locator(".de-line").nth(1);
  await ship2.locator(".ln-img-btn").click();
  await ship2.locator("[data-ship-img]").click();
  await expect(ship2.locator(".ln-img-btn img")).toHaveAttribute("src", "/img/doc-truck.png");
});

test("คำสั่งซื้อเว็บ: แถวค่าจัดส่งมีรูปรถ (หลังบ้าน + หน้าติดตาม) · ตั้งค่าร้านปิดรูปได้ทั้งร้าน", async ({ page, request }) => {
  test.setTimeout(120_000);
  await q(`UPDATE "ShopSetting" SET "shipLineImg"=NULL WHERE id='shop'`);
  const p = await buyableProduct(page);
  const phone = `08${String(Date.now()).slice(-8)}`;
  const r = await request.post("/api/orders", {
    headers: { "x-forwarded-for": `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
    data: { items: { [p.id]: 1 }, shipping: "std", address: { name: "ทดสอบ รูปค่าส่ง", addr: "1 หมู่ 1", sub: "บางกรวย", dist: "บางกรวย", prov: "นนทบุรี", zip: "11130", phone } },
  });
  expect(r.ok()).toBeTruthy();
  const { orderNo } = (await r.json()) as { orderNo: string };
  try {
    // หน้าติดตามของลูกค้า
    await page.goto(`/track?no=${orderNo}`);
    await page.fill("#phone", phone);
    await page.click(".track-form button[type=submit]");
    await expect(page.locator("img.trk-ship-ic")).toHaveAttribute("src", "/img/doc-truck.png");
    // หลังบ้าน
    await login(page);
    await page.goto(`/admin?open=${orderNo}`);
    await expect(page.locator(".drawer-panel [data-ship-row] img.ship-ic" + V)).toHaveAttribute("src", "/img/doc-truck.png");
    // ตั้งค่าร้าน → ไม่แสดงรูป
    await page.goto("/admin/settings#shipImgBox");
    await expect(page.locator("#shipImgBox .ship-img-prev img" + V)).toHaveAttribute("src", "/img/doc-truck.png");
    await page.locator('#shipImgBox input[name=shipImgMode][value=off]' + V).check();
    await page.locator('button[type=submit]:has-text("บันทึก")' + V).first().click();
    await expect.poll(async () => (await q<{ v: string | null }>(`SELECT "shipLineImg" v FROM "ShopSetting" WHERE id='shop'`))[0]?.v, { timeout: 15000 }).toBe("");
    await page.goto(`/admin?open=${orderNo}`);
    await expect(page.locator(".drawer-panel [data-ship-row]" + V)).toBeVisible();
    await expect(page.locator(".drawer-panel [data-ship-row] img" + V)).toHaveCount(0);
    await page.goto(`/admin/print/doc/${QT}`);
    await expect(page.locator(".sh-tbl img[src='/img/doc-truck.png']")).toHaveCount(0);
    // กลับเป็นรูปรถ
    await page.goto("/admin/settings#shipImgBox");
    await page.locator('#shipImgBox input[name=shipImgMode][value=truck]' + V).check();
    await page.locator('button[type=submit]:has-text("บันทึก")' + V).first().click();
    await expect.poll(async () => (await q<{ v: string | null }>(`SELECT "shipLineImg" v FROM "ShopSetting" WHERE id='shop'`))[0]?.v, { timeout: 15000 }).toBeNull();
  } finally {
    await q(`DELETE FROM "Order" WHERE "orderNo"=$1`, [orderNo]);
  }
});
