// กันเว็บหน่วง: หน้าสินค้าลิงก์ไทยยาวเก็บแคชได้ และแก้ในหลังบ้านแล้วหน้าร้านเปลี่ยนทันที · บอทที่ยิงหนักได้ 403 · robots กันหน้าตัวกรอง
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, login } from "./helpers";

const TAG = Date.now().toString(36);
const ID = `e2e-spd-${TAG}`;
const SLUG = `ไฟส่องต้นไม้-ไฟส่องส่วนหย่อม-ส่องสนามหญ้า-แสงวอร์มไวท์-ทดสอบแคช-${TAG}`;
const URL_ = `/product/${encodeURIComponent(SLUG)}`;
async function q(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows;
  } finally {
    await c.end();
  }
}
test.beforeAll(async () => {
  const [cat] = await q(`SELECT id FROM "Category" WHERE "isActive" ORDER BY "sortOrder" LIMIT 1`);
  await q(`INSERT INTO "Product" (id, sku, slug, name, "priceSatang", "inStock", "isActive", "categoryId", "sortOrder", "updatedAt") VALUES ($1,$2,$3,$4,69000,true,true,$5,969500,now())`, [
    ID, ID.toUpperCase(), SLUG, `ทดสอบแคชเดิม ${TAG}`, cat.id,
  ]);
});
test.afterAll(async () => {
  await q(`DELETE FROM "Product" WHERE id=$1`, [ID]);
  await q(`DELETE FROM "AdminLog" WHERE entity=$1`, [`Product:${ID}`]);
});

test("ลิงก์ไทยยาว: เปิดซ้ำจากแคช แล้วแก้ชื่อในหลังบ้าน → หน้าร้านเป็นชื่อใหม่ทันที", async ({ page, request }) => {
  await login(page);
  await page.goto(`/admin/products/${ID}`);
  const save = async (name: string) => {
    await page.locator('#productForm [name="name"]' + V).first().fill(name);
    await page.locator('button[type=submit]:has-text("บันทึกสินค้า")' + V).first().click();
    await expect.poll(async () => (await q(`SELECT name FROM "Product" WHERE id=$1`, [ID]))[0].name).toBe(name);
  };
  await save(`ทดสอบแคชหนึ่ง ${TAG}`);
  for (let i = 0; i < 3; i++) {
    const r = await request.get(URL_);
    expect(r.status()).toBe(200);
    expect(await r.text()).toContain(`ทดสอบแคชหนึ่ง ${TAG}`);
  }
  await page.goto(`/admin/products/${ID}`);
  await save(`ทดสอบแคชสอง ${TAG}`);
  await expect.poll(async () => (await request.get(URL_)).text()).toContain(`ทดสอบแคชสอง ${TAG}`);
  expect(await (await request.get(URL_)).text()).not.toContain(`ทดสอบแคชหนึ่ง ${TAG}`);
});

test("บอท backlink ได้ 403 · Google/Facebook/ลูกค้าเปิดได้ · robots กันตัวกรองแต่ไม่กันเลขหน้า", async ({ request }) => {
  const as = async (ua: string) => (await request.get("/products?sort=price", { headers: { "User-Agent": ua } })).status();
  expect(await as("Mozilla/5.0 (compatible; SERankingBacklinksBot/1.0; +https://seranking.com/backlinks-crawler)")).toBe(403);
  expect(await as("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(200);
  expect(await as("facebookexternalhit/1.1")).toBe(200);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /products?");
  expect(robots).toContain("Allow: /products?page=");
  expect(robots).toMatch(/User-Agent: SERankingBacklinksBot\s+Disallow: \/\s/);
});
