// ชื่อเว็บไซต์ต่อท้าย "เลขที่ · พิมพ์เมื่อ …" ในบรรทัดล่างสุดทุกแผ่น (แบบ A เรียบ สีเทา)
// สีเทา/ขนาดเท่ากับข้อมูลการพิมพ์ · บรรทัดเดียว · ขอบซ้าย/ขวาตรงกับแถบท้ายเอกสาร · ตั้งค่าในตั้งค่าร้าน (ซ่อนได้ / แก้ข้อความได้)
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
const TAG = Date.now().toString(36);
const CUST = `e2e-fw-c-${TAG}`;
const IV = `e2e-fw-iv-${TAG}`;
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.end();
  }
}
let saved: { docFootWeb: string | null; docFootWebOn: boolean; docFootWebHide: string | null };
test.beforeAll(async () => {
  [saved] = await q<typeof saved>(`SELECT "docFootWeb", "docFootWebOn", "docFootWebHide" FROM "ShopSetting" WHERE id='shop'`);
  await q(`UPDATE "ShopSetting" SET "docFootWeb"=NULL, "docFootWebOn"=true, "docFootWebHide"=NULL WHERE id='shop'`);
  await q(`INSERT INTO "Customer" (id, code, kind, name, phone, "updatedAt") VALUES ($1, $2, 'PERSON', 'ลูกค้าทดสอบเว็บท้าย', '0833333334', now())`, [CUST, `W${TAG.slice(-7)}`]);
  await q(
    `INSERT INTO "SalesDocument"(id, type, "docNo", status, "issueDate", "dueDate", "customerId", "customerSnapshot", "subtotalSatang", "grandSatang", "updatedAt")
     VALUES ($1, 'INVOICE', $2, 'ISSUED', now(), now() + interval '7 days', $3, '{"name":"ลูกค้าทดสอบเว็บท้าย"}', 450000, 450000, now())`,
    [IV, `IVW${TAG.slice(-6)}`, CUST],
  );
  const rows = Array.from({ length: 45 }, (_, i) => `('${IV}-${i}', '${IV}', ${i + 1}, 'E2E-W${i}', 'รายการทดสอบเว็บท้าย ลำดับที่ ${i + 1}', 'ชิ้น', 1000, 10000)`).join(",");
  await q(`INSERT INTO "SalesDocumentItem"(id, "documentId", "sortOrder", sku, name, unit, "qtyMilli", "priceSatang") VALUES ${rows}`);
});
test.afterAll(async () => {
  await q(`UPDATE "ShopSetting" SET "docFootWeb"=$1, "docFootWebOn"=$2, "docFootWebHide"=$3 WHERE id='shop'`, [saved.docFootWeb, saved.docFootWebOn, saved.docFootWebHide]);
  await q(`DELETE FROM "SalesDocument" WHERE id=$1`, [IV]);
  await q(`DELETE FROM "Customer" WHERE id=$1`, [CUST]);
});

async function feet(page: Page) {
  const sheets = page.locator(":is(.pv-sheets, .pp-sheets) .sheet");
  await expect(sheets.first()).toBeVisible();
  return sheets.evaluateAll((els) =>
    els.map((s) => {
      const f = s.querySelector<HTMLElement>(".sh-foot")!;
      const fi = f.querySelector<HTMLElement>(".sh-fi")!, fw = f.querySelector<HTMLElement>("[data-foot-web]");
      const tb = s.querySelector<HTMLElement>(".sh-tbl")!.getBoundingClientRect();
      const r = f.getBoundingClientRect(), a = getComputedStyle(fi);
      const b = fw ? getComputedStyle(fw) : null;
      const kids = [...f.querySelectorAll<HTMLElement>(".sh-fi, .sh-fs, [data-foot-web], .sh-fp")].map((e) => e.getBoundingClientRect());
      const mids = kids.map((k) => k.top + k.height / 2);
      return {
        web: fw?.textContent ?? null,
        same: b ? a.fontSize === b.fontSize && a.color === b.color && a.fontWeight === b.fontWeight : true,
        leftDiff: Math.abs(r.left - tb.left), rightDiff: Math.abs(r.right - tb.right),
        oneLine: r.height < 30, midSpread: Math.max(...mids) - Math.min(...mids),
        clipped: fw ? fw.scrollWidth > fw.clientWidth + 1 : false,
      };
    }),
  );
}

test("ใบแจ้งหนี้หลายหน้า: ทุกแผ่นมีชื่อเว็บสีเทาขนาดเดียวกัน บรรทัดเดียว ตรงแนวตาราง (หน้าดู + หน้าพิมพ์)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  for (const url of [`/admin/docs/INVOICE/${IV}`, `/admin/print/doc/${IV}`]) {
    await page.goto(url);
    const res = await feet(page);
    expect(res.length).toBeGreaterThanOrEqual(2);
    for (const r of res) {
      expect(r.web).toBe("www.mongdooweb.com"); // ค่าเริ่มต้น: อีก 2 เว็บเก็บไว้แต่ซ่อน
      expect(r.same).toBe(true);
      expect(r.leftDiff).toBeLessThan(1);
      expect(r.rightDiff).toBeLessThan(1);
      expect(r.oneLine).toBe(true);
      expect(r.midSpread).toBeLessThan(1.5); // ทุกส่วนอยู่แนวกลางเดียวกัน
      expect(r.clipped).toBe(false);
    }
  }
});

test("ตั้งค่าร้าน: เว็บที่ซ่อนยังอยู่ในรายชื่อ · ติ๊กแสดงกลับได้ · แก้ชื่อเว็บ (ตัด https:// ให้) · ซ่อนทั้งบรรทัดได้", async ({ page }) => {
  await login(page);
  await page.goto("/admin/settings?tab=all");
  const box = page.locator("#docFootWeb");
  const pv = box.locator("[data-foot-preview] [data-foot-web]");
  await expect(pv).toHaveText("www.mongdooweb.com");
  await expect(box.locator("#docFootWebText")).toHaveValue("www.mongdooweb.com | www.mongdoweb.com | www.มองดูเว็บ.com");
  await expect(box.locator('[data-foot-site="www.mongdoweb.com"] input')).not.toBeChecked();
  await box.locator('[data-foot-site="www.mongdoweb.com"] input').check();
  await expect(pv).toHaveText("www.mongdooweb.com|www.mongdoweb.com");
  const save = page.locator('[data-set-bar] button[type=submit]:has-text("บันทึกการตั้งค่า")').first();
  await save.click();
  await expect.poll(async () => (await q<{ v: string }>(`SELECT "docFootWebHide" v FROM "ShopSetting" WHERE id='shop'`))[0].v).toBe("www.มองดูเว็บ.com");
  await page.goto(`/admin/print/doc/${IV}`);
  expect((await feet(page))[0].web).toBe("www.mongdooweb.com|www.mongdoweb.com");
  await page.goto("/admin/settings?tab=all");
  await box.locator("#docFootWebText").fill("https://shop.example.com/");
  await expect(pv).toContainText("shop.example.com");
  await save.click();
  await expect.poll(async () => (await q<{ v: string }>(`SELECT "docFootWeb" v FROM "ShopSetting" WHERE id='shop'`))[0].v).toBe("shop.example.com");
  await page.goto(`/admin/print/doc/${IV}`);
  expect((await feet(page))[0].web).toBe("shop.example.com");
  await q(`UPDATE "ShopSetting" SET "docFootWebOn"=false WHERE id='shop'`);
  await page.goto(`/admin/print/doc/${IV}`);
  expect((await feet(page))[0].web).toBeNull();
});
