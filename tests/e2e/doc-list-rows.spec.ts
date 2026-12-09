// รายการเอกสาร (จอคอม): แถวกระชับ — สถานะเอกสาร + สถานะงานอยู่บรรทัดเดียวกัน · แถวไม่สูงเกิน ~66 px
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("แถวรายการใบเสร็จ/ใบแจ้งหนี้กระชับ สถานะอยู่บรรทัดเดียว", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  for (const t of ["RECEIPT", "INVOICE"]) {
    await page.goto(`/admin/docs/${t}?per=20`);
    const rows = page.locator(".doc-tbl tbody tr[data-st]");
    if (!(await rows.count())) continue;
    const m = await rows.evaluateAll((rs) =>
      rs.slice(0, 10).map((r) => {
        const dst = r.querySelector(".st-cell .dst")!.getBoundingClientRect();
        const tag = r.querySelector(".st-cell .wtag")?.getBoundingClientRect();
        return { h: r.getBoundingClientRect().height, sameLine: !tag || Math.abs(tag.top + tag.height / 2 - (dst.top + dst.height / 2)) < 3 };
      }),
    );
    for (const x of m) {
      expect(x.h).toBeLessThanOrEqual(66);
      expect(x.sameLine).toBe(true);
    }
  }
});
