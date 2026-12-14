// โน้ตภายในร้านของลูกค้า: อยู่ในส่วน "1 ข้อมูลลูกค้า" (ใต้เลขผู้เสียภาษี) ทั้งหน้าลูกค้าและ "+ ลูกค้าใหม่" ในใบเสนอราคา
// แสดงในตัวแก้ไขเอกสารเมื่อเลือกลูกค้า แต่ไม่พิมพ์ลงเอกสาร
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
const TAG = Date.now().toString(36).slice(-6);
const N1 = `บริษัท โน้ตทดสอบ ${TAG} จำกัด`, N2 = `คุณโน้ตด่วน ${TAG}`;
const NOTE1 = `ลูกค้าประจำ ขอใบกำกับทุกครั้ง ${TAG}`, NOTE2 = `โอนก่อนส่งเท่านั้น ${TAG}`;

test.afterAll(async () => {
  const ids = (await q<{ id: string }>(`SELECT id FROM "Customer" WHERE name = ANY($1)`, [[N1, N2]])).map((r) => r.id);
  await q(`DELETE FROM "SalesDocument" WHERE "customerId" = ANY($1)`, [ids]);
  await q(`DELETE FROM "Customer" WHERE id = ANY($1)`, [ids]);
});

test("หน้าเพิ่มลูกค้า: ช่องโน้ตอยู่ในส่วนที่ 1 · บันทึกแล้วจำค่า · ตัวนับตัวอักษร", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto("/admin/customers/new");
  const sec1 = page.locator(".cuf-sec").first();
  await expect(sec1.locator("h3")).toContainText("ข้อมูลลูกค้า");
  const box = sec1.locator("[data-cu-note]");
  await expect(box).toContainText("ลูกค้าไม่เห็น");
  await page.getByRole("button", { name: "นิติบุคคล / บริษัท" }).click();
  await page.fill("#c-name", N1);
  // อยู่ใต้ช่องเลขผู้เสียภาษี
  const taxY = (await page.locator("#c-taxId").boundingBox())!.y;
  expect((await page.locator("#c-note").boundingBox())!.y).toBeGreaterThan(taxY);
  await page.fill("#c-note", NOTE1);
  await expect(box.locator(".cuf-note-n")).toHaveText(`${NOTE1.length}/1000`);
  await expect(page.locator("text=การจัดส่งและโน้ต")).toHaveCount(0);
  await page.getByRole("button", { name: "บันทึกข้อมูลลูกค้า" }).click();
  await expect.poll(async () => (await q<{ note: string }>(`SELECT note FROM "Customer" WHERE name=$1`, [N1]))[0]?.note ?? null).toBe(NOTE1);
  const id = (await q<{ id: string }>(`SELECT id FROM "Customer" WHERE name=$1`, [N1]))[0].id;
  await page.goto(`/admin/customers/${id}`);
  await expect(page.locator("#c-note")).toHaveValue(NOTE1);
});

test("ใบเสนอราคา: + ลูกค้าใหม่ มีช่องโน้ต · เลือกลูกค้าแล้วเห็นโน้ต · พิมพ์ไม่มีโน้ต", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto("/admin/docs/QUOTATION/new/edit");
  await page.getByRole("button", { name: "+ ลูกค้าใหม่" }).click();
  const qc = page.locator(".de-qc" + V);
  await page.fill("#qcName" + V, N2);
  await expect(qc.locator("[data-cu-note]")).toBeVisible();
  await page.fill("#qcNote" + V, NOTE2);
  await qc.getByRole("button", { name: "บันทึกลูกค้าและเลือก" }).click();
  await expect(page.locator(".de-cust" + V)).toContainText(N2);
  await expect(page.locator("[data-cust-note]" + V)).toContainText(NOTE2);
  await expect.poll(async () => (await q<{ note: string }>(`SELECT note FROM "Customer" WHERE name=$1`, [N2]))[0]?.note ?? null).toBe(NOTE2);
  // ลูกค้าเดิม (N1) ที่มีโน้ต: เลือกจากรายการแล้วเห็นโน้ต · ตัวอย่างเอกสารไม่มีโน้ต
  await page.reload();
  await page.getByLabel("ค้นหาลูกค้า").fill(N1);
  await page.getByRole("option", { name: new RegExp(N1) }).first().click();
  await expect(page.locator("[data-cust-note]" + V)).toContainText(NOTE1);
  await expect(page.locator(".sheet" + V).first()).not.toContainText(NOTE1);
});

test("รายชื่อลูกค้า: โน้ตใต้ชื่อ (1 บรรทัด + ข้อความเต็มใน title) · ค้นหาด้วยคำในโน้ตได้", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await page.goto(`/admin/customers?q=${encodeURIComponent(`ขอใบกำกับทุกครั้ง ${TAG}`)}`);
  const row = page.locator("tbody tr", { hasText: N1 });
  await expect(row).toHaveCount(1);
  const pill = row.locator("[data-cu-list-note]");
  await expect(pill).toContainText(NOTE1);
  await expect(pill).toHaveAttribute("title", new RegExp(NOTE1));
  const h = await pill.evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeLessThan(24);
});
