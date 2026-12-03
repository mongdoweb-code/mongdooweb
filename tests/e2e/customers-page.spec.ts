// หน้าลูกค้า: หัวส้ม + การ์ดสถิติ 4 ใบ + ปุ่มกลุ่มอัตโนมัติ (VIP/ประจำ/ใหม่/ไม่ได้ซื้อนาน/ค้างชำระ) + แถวรูปย่อ/ป้ายกลุ่ม/แถบยอดซื้อ
// กลุ่มกรองได้จาก URL ?group= และส่งต่อไปยังไฟล์ CSV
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
const A = `e2e-cux-a-${TAG}`, B = `e2e-cux-b-${TAG}`;
const CODE_A = `X${TAG}A`, CODE_B = `X${TAG}B`;
const DOCS = [`e2e-cux-iv-${TAG}`, `e2e-cux-rc1-${TAG}`, `e2e-cux-rc2-${TAG}`];

test.beforeAll(async () => {
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "createdAt", "updatedAt") VALUES ($1,$2,'COMPANY',$3,'0811111111',now(),now())`, [A, CODE_A, `บริษัท ทดสอบกลุ่ม ${TAG} จำกัด`]);
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "createdAt", "updatedAt") VALUES ($1,$2,'PERSON',$3,'0822222222',now() - interval '200 days',now())`, [B, CODE_B, `คุณทดสอบกลุ่ม ${TAG}`]);
  const doc = (id: string, type: string, docNo: string, status: string, cust: string, grand: number, issue: string, due: string | null) =>
    q(
      `INSERT INTO "SalesDocument"(id, type, "docNo", status, "issueDate", "dueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
       VALUES ($1,$2::"DocType",$3,$4::"DocStatus",now() - $5::interval,${due ? "now() - $8::interval" : "NULL"},$6,'{}'::jsonb,$7,$7,now())`,
      due ? [id, type, docNo, status, issue, cust, grand, due] : [id, type, docNo, status, issue, cust, grand],
    );
  await doc(DOCS[0], "INVOICE", `IVE2E${TAG}`, "ISSUED", A, 500000, "1 day", "1 day");
  await doc(DOCS[1], "RECEIPT", `RCE2E${TAG}1`, "ISSUED", A, 1200000, "2 days", null);
  await doc(DOCS[2], "RECEIPT", `RCE2E${TAG}2`, "ISSUED", B, 10000, "120 days", null);
});
test.afterAll(async () => {
  await q(`DELETE FROM "SalesDocument" WHERE id = ANY($1)`, [DOCS]);
  await q(`DELETE FROM "Customer" WHERE id = ANY($1)`, [[A, B]]);
});

test("ลูกค้า: การ์ดสถิติ ปุ่มกลุ่ม ป้ายกลุ่ม และส่งออกตามกลุ่ม", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto(`/admin/customers?q=${TAG}`);
  await expect(page.locator(".cux-hero h1" + V)).toHaveText("ลูกค้า");
  await expect(page.locator("#cuTotal" + V)).toHaveText("2");
  for (const k of ["all", "new", "spend", "owe"]) await expect(page.locator(`[data-kpi="${k}"]` + V)).toBeVisible();
  await expect(page.locator('[data-kpi="owe"] b' + V)).not.toHaveText("฿0.00");

  // แท็บมีจำนวน
  await expect(page.locator(".toolbar .tab").filter({ hasText: "นิติบุคคล" }).locator("em")).toHaveText("1");
  await expect(page.locator(".toolbar .tab").filter({ hasText: "บุคคลธรรมดา" }).locator("em")).toHaveText("1");

  // ตัวกรองเพิ่มเติม: ช่วงวันที่แบบแคปซูล
  await expect(page.locator("#segForm .dr-box")).toHaveCount(2);

  // ป้ายกลุ่มในแถว
  const rowA = page.locator(`#cuTable tr[data-code="${CODE_A}"]` + V), rowB = page.locator(`#cuTable tr[data-code="${CODE_B}"]` + V);
  await expect(rowA).toHaveAttribute("data-groups", "vip new owe");
  await expect(rowB).toHaveAttribute("data-groups", "sleep");
  await expect(rowA.locator(".cux-av")).toHaveText("ท");
  await expect(rowA.locator(".cux-late")).toHaveText("เกินกำหนด");
  await expect(rowA).toContainText("5,000.00");
  await expect(rowA.locator(".cux-bar i")).toHaveAttribute("style", /width: ?100%/);

  // ปุ่มกลุ่ม
  await expect(page.locator('[data-group="vip"] em')).toHaveText("1");
  await page.locator('[data-group="sleep"]').click();
  await expect(page).toHaveURL(/group=sleep/);
  await expect(page.locator("#cuTotal" + V)).toHaveText("1");
  await expect(rowB).toBeVisible();
  await expect(page.locator('[data-group="sleep"]')).toHaveClass(/on/);
  // ค้นหาต่อยังคงกลุ่ม
  await expect(page.locator('form.search input[name="group"]')).toHaveValue("sleep");
  // CSV ตามกลุ่ม
  const csv = await (await page.request.get(`/admin/customers/export.csv?q=${TAG}&group=sleep`)).text();
  expect(csv).toContain(CODE_B);
  expect(csv).not.toContain(CODE_A);

  await page.goto(`/admin/customers?q=${TAG}&group=owe`);
  await expect(page.locator("#cuTotal" + V)).toHaveText("1");
  await expect(rowA).toBeVisible();
  // การ์ดค้างชำระพาไปกลุ่มค้างชำระ
  await page.goto(`/admin/customers?q=${TAG}`);
  await page.locator('[data-kpi="owe"]').click();
  await expect(page).toHaveURL(/group=owe/);
});
