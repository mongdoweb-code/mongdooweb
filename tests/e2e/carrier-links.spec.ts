// ลิงก์ติดตามพัสดุ: เลขพัสดุในหลังบ้าน/หน้าติดตาม/COD กดไปเว็บขนส่ง · หน้า /admin/settings/carriers แก้ชื่อ/ลิงก์ได้
// (เปลี่ยนชื่อแล้วคำสั่งซื้อเก่ายังมีลิงก์) · ตรวจลิงก์ → ลิงก์เสียมีลิงก์แนะนำ กดใช้ 1 คลิก · ปัญหาขึ้นกระดิ่งแจ้งเตือน
import { expect, test } from "@playwright/test";
import pg from "pg";
import { V, buyableProduct, login } from "./helpers";

test.describe.configure({ mode: "serial" });
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
const KEX = "https://th.kex-express.com/th/track/?track=";
const FLASH = "https://www.flashexpress.co.th/fle/tracking?se={no}";
let saved: { carriers: unknown; carrierHealth: unknown } | null = null;
let orderNo = "";
let phone = "";
const TRACK = `TREE${String(Date.now()).slice(-9)}`;

test.beforeAll(async () => {
  saved = (await q<{ carriers: unknown; carrierHealth: unknown }>(`SELECT carriers, "carrierHealth" FROM "ShopSetting" WHERE id='shop'`))[0] ?? null;
  await q(`UPDATE "ShopSetting" SET carriers='{}', "carrierHealth"='{}' WHERE id='shop'`);
});
test.afterAll(async () => {
  await q(`UPDATE "ShopSetting" SET carriers=$1, "carrierHealth"=$2 WHERE id='shop'`, [JSON.stringify(saved?.carriers ?? {}), JSON.stringify(saved?.carrierHealth ?? {})]);
  if (orderNo) await q(`DELETE FROM "Order" WHERE "orderNo"=$1`, [orderNo]);
});

test("เลขพัสดุคลิกไปหน้าติดตามของขนส่ง (หลังบ้าน + หน้าติดตามของลูกค้า)", async ({ page, request }) => {
  test.setTimeout(120_000);
  const p = await buyableProduct(page);
  phone = `08${String(Date.now()).slice(-8)}`;
  const r = await request.post("/api/orders", {
    headers: { "x-forwarded-for": `10.78.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
    data: { items: { [p.id]: 1 }, shipping: "std", address: { name: "ทดสอบ ลิงก์พัสดุ", addr: "1 หมู่ 1", sub: "บางกรวย", dist: "บางกรวย", prov: "นนทบุรี", zip: "11130", phone } },
  });
  expect(r.ok()).toBeTruthy();
  orderNo = ((await r.json()) as { orderNo: string }).orderNo;
  await q(`UPDATE "Order" SET status='SHIPPED', carrier='Kerry Express', "trackingNo"=$2, "shippedAt"=now() WHERE "orderNo"=$1`, [orderNo, TRACK]);

  await login(page);
  await page.goto(`/admin?open=${orderNo}`);
  const box = page.locator(".drawer-panel [data-ship-track]" + V);
  await expect(box.locator("[data-track-carrier]")).toHaveText("Kerry Express");
  const link = box.locator("a[data-track-link]");
  await expect(link).toHaveText(TRACK);
  await expect(link).toHaveAttribute("href", KEX + TRACK);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(box.locator("a.trk-open")).toHaveAttribute("href", KEX + TRACK);

  // หน้าติดตามของลูกค้า: เลขพัสดุเป็นลิงก์ + ปุ่มติดตาม
  const cust = await page.context().browser()!.newPage();
  await cust.goto(`/track?no=${orderNo}`);
  await cust.fill("#phone", phone);
  await cust.click(".track-form button[type=submit]");
  await expect(cust.locator(".trk-ship a[data-track-link]")).toHaveAttribute("href", KEX + TRACK);
  await expect(cust.getByRole("link", { name: /ติดตามพัสดุกับ Kerry Express/ })).toHaveAttribute("href", KEX + TRACK);
  await cust.close();
});

test("หน้าตั้งค่าขนส่ง: เปลี่ยนชื่อ/ลิงก์ → คำสั่งซื้อเก่ายังมีลิงก์ · ลิงก์ผิดบันทึกไม่ได้ · ปิดใช้แล้วหายจากรายการจัดส่ง", async ({ page }) => {
  await login(page);
  await page.goto("/admin/settings/carriers");
  const kerry = page.locator('[data-carrier="kerry"]' + V);
  await kerry.locator('input[name="name"]').fill("KEX Express");
  await kerry.locator("[data-carrier-url]").fill("https://kex.example.com/t/{no}");
  await expect(kerry.locator("[data-carrier-test]")).toHaveAttribute("href", "https://kex.example.com/t/TH0123456789");
  // ลิงก์ผิด → บันทึกไม่ได้
  const jt = page.locator('[data-carrier="jt"]' + V);
  await jt.locator("[data-carrier-url]").fill("https://www.jtexpress.co.th/track");
  await expect(jt.locator(".err-msg")).toContainText("{no}");
  await page.locator("[data-carrier-save]" + V).click();
  await expect(page.locator("[data-carrier-editor] .login-err" + V)).toContainText("J&T Express");
  await jt.locator("[data-carrier-url]").fill("https://www.jtexpress.co.th/service/track?bills={no}");
  await jt.locator("[data-carrier-on]").uncheck();
  await page.locator("[data-carrier-save]" + V).click();
  await expect.poll(async () => {
    const c = (await q<{ carriers: { list?: { id: string; name: string; url: string; on: boolean; aliases: string[] }[] } }>(`SELECT carriers FROM "ShopSetting" WHERE id='shop'`))[0]?.carriers;
    const k = c?.list?.find((x) => x.id === "kerry");
    return k ? `${k.name}|${k.url}|${k.aliases.includes("kerry express")}|${c?.list?.find((x) => x.id === "jt")?.on}` : null;
  }, { timeout: 15000 }).toBe("KEX Express|https://kex.example.com/t/{no}|true|false");

  // คำสั่งซื้อเก่าเก็บชื่อ "Kerry Express" → ยังได้ลิงก์ใหม่
  await page.goto(`/admin?open=${orderNo}`);
  await expect(page.locator(".drawer-panel a[data-track-link]" + V)).toHaveAttribute("href", `https://kex.example.com/t/${TRACK}`);
  // CSV จัดส่งหลายรายการ: J&T ปิดแล้ว ไม่อยู่ในขนส่งที่รองรับ
  await page.goto("/admin/orders/shipping");
  await expect(page.locator("main" + V)).toContainText("KEX Express");
  await expect(page.locator("main li:has-text('ขนส่งที่รองรับ')" + V)).not.toContainText("J&T Express");
});

test("ตรวจลิงก์: ลิงก์เสีย → แนะนำลิงก์มาตรฐาน กดใช้ 1 คลิก · ปัญหาที่ต้องแก้ขึ้นกระดิ่ง", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto("/admin/settings/carriers");
  const flash = page.locator('[data-carrier="flash"]' + V);
  await flash.locator("[data-carrier-url]").fill("https://carrier-e2e.invalid/track?n={no}");
  await page.locator("[data-carrier-save]" + V).click();
  await expect.poll(async () => JSON.stringify((await q<{ c: unknown }>(`SELECT carriers c FROM "ShopSetting" WHERE id='shop'`))[0]?.c), { timeout: 15000 }).toContain("carrier-e2e.invalid");
  await flash.locator("[data-carrier-check-one]").click();
  await expect(flash.locator("[data-carrier-status]")).toHaveAttribute("data-carrier-status", "broken", { timeout: 30000 });
  await expect(flash.locator("[data-carrier-suggest] code")).toHaveText(FLASH);
  await flash.locator("[data-carrier-use-suggest]").click();
  await expect.poll(async () => {
    const c = (await q<{ c: { list?: { id: string; url: string }[] } }>(`SELECT carriers c FROM "ShopSetting" WHERE id='shop'`))[0]?.c;
    return c?.list?.find((x) => x.id === "flash")?.url;
  }, { timeout: 15000 }).toBe(FLASH);
  await expect(flash.locator("[data-carrier-url]")).toHaveValue(FLASH);
  // บันทึกประวัติ
  expect((await q(`SELECT 1 FROM "AdminLog" WHERE type='CARRIER' AND "createdAt" > now() - interval '5 minutes'`)).length).toBeGreaterThan(0);

  // ลิงก์ที่เสีย 2 ครั้งติด → กระดิ่งแจ้งเตือน (เจ้าของร้าน)
  const cur = (await q<{ c: { list: { id: string; url: string }[] } }>(`SELECT carriers c FROM "ShopSetting" WHERE id='shop'`))[0].c;
  const kurl = cur.list.find((x) => x.id === "kerry")!.url;
  const now = new Date().toISOString();
  await q(`UPDATE "ShopSetting" SET "carrierHealth"=$1 WHERE id='shop'`, [JSON.stringify({ checkedAt: now, rows: { kerry: { status: "broken", code: 0, at: now, since: now, fails: 2, note: "ไม่พบเว็บ kex.example.com แล้ว", url: kurl, suggest: KEX + "{no}", suggestWhy: "ทดสอบ" } } })]);
  await page.goto("/admin/notifications");
  await expect(page.locator("#notifList" + V)).toContainText("ลิงก์ติดตามพัสดุมีปัญหา: KEX Express");
  await page.goto("/admin/settings/carriers");
  await expect(page.locator('[data-carrier="kerry"] [data-carrier-status]' + V)).toHaveAttribute("data-carrier-status", "broken");
  await expect(page.locator('[data-carrier="kerry"] [data-carrier-suggest] code' + V)).toHaveText(KEX + "{no}");
  // คำสั่งซื้อแสดงคำเตือนลิงก์อาจใช้ไม่ได้
  await page.goto(`/admin?open=${orderNo}`);
  await expect(page.locator(".drawer-panel [data-track-warn]" + V)).toContainText("KEX Express");
  // คืนค่าเริ่มต้น
  await page.goto("/admin/settings/carriers");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "คืนค่าเริ่มต้น" }).click();
  await expect.poll(async () => JSON.stringify((await q<{ c: unknown }>(`SELECT carriers c FROM "ShopSetting" WHERE id='shop'`))[0]?.c), { timeout: 15000 }).toBe("{}");
});
