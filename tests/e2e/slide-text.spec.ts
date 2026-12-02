// สไลด์หน้าแรก: ข้อความจัดรูปแบบ (Enter ขึ้นบรรทัด · ตัวหนา · สี) + รูปแบบกล่อง (ชิดขวา · เงาเข้ม · ปุ่มพื้นขาว) → บันทึก → หน้าแรกแสดงตาม → คืนค่าเดิม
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
type Row = { id: string; title: string; titleHtml: string | null; eyebrowHtml: string | null; subtitleHtml: string | null; textStyle: unknown; align: string };

test("จัดรูปแบบข้อความสไลด์แล้วหน้าแรกแสดงตาม", async ({ page }) => {
  const [old] = await q<Row>(`SELECT id, title, "titleHtml", "eyebrowHtml", "subtitleHtml", "textStyle", align::text FROM "HeroSlide" WHERE "isActive" ORDER BY "sortOrder" LIMIT 1`);
  const TAG = Date.now().toString(36).slice(-4);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await login(page);
    await page.goto(`/admin/slides/${old.id}`);
    const title = page.locator("#title" + V);
    await title.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(`บรรทัดแรก ${TAG}`);
    await page.keyboard.press("Enter");
    await page.keyboard.type("เน้นคำนี้");
    await page.keyboard.press("Shift+Home"); // เลือกบรรทัดที่สอง
    await page.keyboard.press("Control+B");
    // สีส้มแบรนด์จากป๊อปอัปสีตัวอักษร
    await page.locator('[data-slide-rich="title"] [data-sr-color]').click();
    await page.locator('[data-slide-rich="title"] [role="dialog"] button[aria-label*="ส้มแบรนด์"], [data-slide-rich="title"] button[title*="ส้มแบรนด์"]').first().click();
    await expect(page.locator('[data-slide-rich="title"] [data-sr-count]')).toContainText("2/4 บรรทัด");
    // ตัวอย่างสดมีบรรทัดใหม่ + ตัวหนา
    await expect(page.locator('[data-slide-preview="d"] .slp-title br')).toHaveCount(1);
    await expect(page.locator('[data-slide-preview="d"] .slp-title b')).toContainText("เน้นคำนี้");
    // รูปแบบกล่อง
    await page.locator('[data-slx-seg="align"] [data-v="RIGHT"]').click();
    await page.locator('[data-slx-seg="shadow"] [data-v="3"]').click();
    await page.locator('[data-slx-seg="btn1"] [data-v="white"]').click();
    await expect(page.locator('[data-slide-preview="d"] .slp')).toHaveClass(/align-right/);
    await page.getByRole("button", { name: "บันทึกสไลด์" }).click();
    await expect.poll(async () => (await q<Row>(`SELECT "titleHtml" FROM "HeroSlide" WHERE id=$1`, [old.id]))[0].titleHtml ?? "", { timeout: 20_000 }).toContain(TAG);
    const [row] = await q<Row>(`SELECT title, "titleHtml", "textStyle", align::text FROM "HeroSlide" WHERE id=$1`, [old.id]);
    expect(row.title).toBe(`บรรทัดแรก ${TAG} เน้นคำนี้`);
    expect(row.titleHtml).toMatch(/<br>/);
    expect(row.titleHtml).toMatch(/<b[ >]|font-weight:700/);
    expect(row.titleHtml).toMatch(/color:#f26b38/i);
    expect(row.align).toBe("RIGHT");
    expect((row.textStyle as { shadow: number; btn1: string }).shadow).toBe(3);

    // หน้าแรก
    const slide = page.locator(`.slide[data-id="${old.id}"]`);
    await expect.poll(async () => { await page.goto("/"); return slide.locator(".s-title").innerHTML(); }, { timeout: 20_000 }).toContain(TAG);
    await expect(slide.locator(".s-title br")).toHaveCount(1);
    await expect(slide).toHaveClass(/align-right/);
    expect(await slide.getAttribute("style")).toContain("--st-sh");
    await expect(slide.locator(".s-ctas a").first()).toHaveClass(/s-btn-white/);
  } finally {
    await q(`UPDATE "HeroSlide" SET title=$2, "titleHtml"=$3, "eyebrowHtml"=$4, "subtitleHtml"=$5, "textStyle"=$6::jsonb, align=$7::"SlideAlign" WHERE id=$1`,
      [old.id, old.title, old.titleHtml, old.eyebrowHtml, old.subtitleHtml, old.textStyle == null ? null : JSON.stringify(old.textStyle), old.align]);
  }
});
