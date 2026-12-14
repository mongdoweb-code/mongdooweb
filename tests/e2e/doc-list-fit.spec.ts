// รายการเอกสารขายต้องพอดีการ์ดทุกขนาดจอ (ตรวจไล่เมนูเอกสาร 2026-12-14)
// แล็ปท็อป 1280: ไม่เลื่อนแนวนอน ชื่อลูกค้ามีที่ ≥150px · มือถือ: เลขที่/วันที่ไม่ถูกบีบ ปุ่มไม่ทับสถานะ · ลูกหนี้ค้างชำระมือถือ: ช่วงที่ไม่มียอดถูกซ่อน
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

for (const t of ["QUOTATION", "INVOICE", "RECEIPT"]) {
  test(`${t}: จอ 1280 ตารางพอดีการ์ด`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await login(page);
    await page.goto(`/admin/docs/${t}`);
    const rows = page.locator(".doc-tbl tbody tr[class*='ds-']");
    test.skip((await rows.count()) === 0, "ไม่มีเอกสาร");
    const m = await page.evaluate(() => {
      const tb = document.querySelector(".doc-tbl")!;
      return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, tbl: tb.getBoundingClientRect().width, wrap: tb.parentElement!.getBoundingClientRect().width, cu: document.querySelector(".doc-tbl td.dc-cu")!.getBoundingClientRect().width };
    });
    expect(m.over).toBeLessThanOrEqual(1);
    expect(m.tbl).toBeLessThanOrEqual(m.wrap + 1);
    expect(m.cu).toBeGreaterThanOrEqual(150);
  });
}

test("มือถือ: การ์ดเอกสาร เลขที่/วันที่บรรทัดเดียว · ปุ่มอยู่ใต้สถานะไม่ทับกัน", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/admin/docs/QUOTATION");
  const row = page.locator(".doc-tbl tbody tr[class*='ds-']").first();
  test.skip((await row.count()) === 0, "ไม่มีเอกสาร");
  const no = await row.locator("td.dc-no").boundingBox();
  const sub = row.locator("td.dc-no .sub");
  expect((await sub.boundingBox())!.height).toBeLessThan(26);
  expect(no!.width).toBeGreaterThan(150);
  const st = (await row.locator("td.dc-st").boundingBox())!, ac = (await row.locator("td.dc-ac").boundingBox())!;
  expect(ac.y).toBeGreaterThanOrEqual(st.y + st.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("มือถือ: ลูกหนี้ค้างชำระ แสดงเฉพาะช่วงอายุหนี้ที่มียอด พร้อมป้าย", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/admin/reports/receivables");
  const row = page.locator(".ar-tbl tbody tr").first();
  test.skip((await row.count()) === 0, "ไม่มีลูกหนี้");
  await expect(row.locator("td.ar-empty").first()).toBeHidden();
  const shown = row.locator("td.ar-b:not(.ar-empty)").first();
  await expect(shown).toBeVisible();
  expect(await shown.evaluate((el) => getComputedStyle(el, "::before").content)).not.toBe("none");
  await expect(row.locator("td.ar-tot")).toBeVisible();
});
