// เมนูเปลี่ยนสถานะคำสั่งซื้อ: หน้าแรกแสดง "ทั้งหมด" · เปลี่ยนจากแถวรายการ (กำลังดำเนินการ / พักไว้ต้องมีเหตุผล) · จากป้ายในหน้ารายละเอียด
// (ปลดพัก → จัดส่งด้วยฟอร์มเดิม → สำเร็จ) · เปลี่ยนหลายรายการ · ประวัติ STATUS · ยอดขายยังนับครบ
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
const TAG = Date.now().toString(36).slice(-6).toUpperCase();
const NOS = [`E2E-ST-${TAG}-1`, `E2E-ST-${TAG}-2`];
const st = async (no: string) => (await q<{ status: string; holdReason: string | null; deliveredAt: Date | null; trackingNo: string | null }>(`SELECT status, "holdReason", "deliveredAt", "trackingNo" FROM "Order" WHERE "orderNo"=$1`, [no]))[0];

test.beforeAll(async () => {
  for (const [i, no] of NOS.entries()) {
    await q(
      `INSERT INTO "Order" (id, "orderNo", status, "customerName", phone, "addressLine", subdistrict, district, province, "postalCode", "subtotalSatang", "shippingMethod", "shippingName", "shippingSatang", "totalSatang", "paidAt", "updatedAt")
       VALUES ($1,$2,'PAID',$3,'0812345678','1 ถนนทดสอบ','บางกรวย','บางกรวย','นนทบุรี','11130',50000,'std','ส่งธรรมดา',0,50000,now(),now())`,
      [`e2e-st-${TAG}-${i}`, no, `ลูกค้าสถานะ ${TAG}`],
    );
  }
});
test.afterAll(async () => {
  await q(`DELETE FROM "Order" WHERE "orderNo" = ANY($1)`, [NOS]);
});

test("เปลี่ยนสถานะคำสั่งซื้อจากรายการ หน้ารายละเอียด และหลายรายการ", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  const [A, B] = NOS;

  // หน้าคำสั่งซื้อเปิดมาที่ "ทั้งหมด"
  await page.goto("/admin");
  await expect(page.locator(".tabs .tab.on" + V)).toContainText("ทั้งหมด");
  await expect(page.locator(".tbl tbody tr" + V).first()).toBeVisible();

  // จากแถวรายการ: ชำระแล้ว → กำลังดำเนินการ
  await page.goto(`/admin?q=${A}`);
  const row = page.locator(`tr:has([data-status-menu="${A}"])` + V);
  await row.locator(`[data-status-menu="${A}"]`).click();
  const pop = page.locator("[data-status-pop]");
  await expect(pop).toContainText("ชำระแล้ว · รอส่ง");
  await pop.locator('[data-st-opt="PROCESSING"]').click();
  await pop.locator("[data-st-confirm]").click();
  await expect.poll(async () => (await st(A)).status, { timeout: 15_000 }).toBe("PROCESSING");
  await expect(row.locator(".c-st .st")).toHaveText("กำลังดำเนินการ");

  // พักไว้: ต้องมีเหตุผล
  await row.locator(`[data-status-menu="${A}"]`).click();
  await pop.locator('[data-st-opt="ON_HOLD"]').click();
  await pop.locator("[data-st-confirm]").click();
  await expect(pop.locator(".stm-err")).toContainText("เหตุผล");
  await pop.locator("[data-st-note]").fill("รอสินค้าเข้า 3 วัน");
  await pop.locator("[data-st-confirm]").click();
  await expect.poll(async () => (await st(A)).holdReason, { timeout: 15_000 }).toBe("รอสินค้าเข้า 3 วัน");
  expect((await st(A)).status).toBe("ON_HOLD");

  // หน้ารายละเอียด: กล่องพักไว้ → ปลดพักจากป้ายสถานะ
  await page.goto(`/admin?tab=ALL&open=${A}`);
  await expect(page.locator("#holdBox")).toContainText("รอสินค้าเข้า 3 วัน");
  await expect(page.locator("#shipBox")).toHaveCount(0);
  await page.locator(`.d-head [data-status-menu="${A}"]`).click();
  await pop.locator('[data-st-opt="PAID"]').click();
  await pop.locator("[data-st-confirm]").click();
  await expect.poll(async () => (await st(A)).status, { timeout: 15_000 }).toBe("PAID");
  await expect(page.locator("#holdBox")).toHaveCount(0);

  // จัดส่ง → เปิดฟอร์มเดิม (โหมด ship) แล้วใส่เลขพัสดุ
  await page.locator(`.d-head [data-status-menu="${A}"]`).click();
  await pop.locator('[data-st-opt="SHIPPED"]').click();
  await expect(page).toHaveURL(/mode=ship/);
  await expect(page.locator("#trackNo")).toBeFocused();
  await page.locator("#trackNo").fill(`TH${TAG}01`);
  await page.locator("#shipBox button[type=submit]").click();
  await expect.poll(async () => (await st(A)).status, { timeout: 15_000 }).toBe("SHIPPED");

  // สำเร็จ
  await page.locator(`.d-head [data-status-menu="${A}"]`).click();
  await pop.locator('[data-st-opt="DELIVERED"]').click();
  await pop.locator("[data-st-confirm]").click();
  await expect.poll(async () => (await st(A)).status, { timeout: 15_000 }).toBe("DELIVERED");
  await expect(page.locator("#deliveredNote")).toBeVisible();
  expect((await st(A)).deliveredAt).not.toBeNull();
  const ev = await q<{ note: string }>(`SELECT e.note FROM "OrderEvent" e JOIN "Order" o ON o.id=e."orderId" WHERE o."orderNo"=$1 AND e.type='STATUS' ORDER BY e."createdAt"`, [A]);
  expect(ev.map((e) => e.note)).toEqual([
    "ชำระแล้ว · รอส่ง → กำลังดำเนินการ", "กำลังดำเนินการ → พักไว้ · รอสินค้าเข้า 3 วัน", "พักไว้ → ชำระแล้ว · รอส่ง", "จัดส่งแล้ว → สำเร็จ",
  ]);

  // ยังนับเป็นยอดขาย (สำเร็จ = ชำระแล้ว) · แท็บ "สำเร็จ" แสดงรายการนี้
  await page.goto(`/admin?tab=DELIVERED&q=${A}`);
  await expect(page.locator(`tr:has([data-status-menu="${A}"])` + V)).toHaveCount(1);

  // หลายรายการ: แท็บรอจัดส่ง → ติ๊ก B → กำลังดำเนินการ
  await page.goto(`/admin?tab=PAID&q=${B}`);
  await page.locator(`input[name="pick"][value="${B}"]` + V).check();
  const bar = page.locator("[data-bulk-status]" + V);
  await bar.locator("select").selectOption("PROCESSING");
  await bar.locator("[data-bulk-apply]").click();
  await expect.poll(async () => (await st(B)).status, { timeout: 15_000 }).toBe("PROCESSING");
});
