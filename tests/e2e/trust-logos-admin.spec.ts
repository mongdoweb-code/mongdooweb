// หลังบ้าน โลโก้ลูกค้าองค์กร (/admin/home/clients): อัปโหลดหลายไฟล์ · เรียงลำดับ · ซ่อน · ชื่อ/ลิงก์ · ลบ+กู้คืน · รูปแบบการแสดงผล → หน้าแรก + /clients
import { expect, test } from "@playwright/test";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import sharp from "sharp";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });
async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try { return (await c.query(sql, args)).rows as T[]; } finally { await c.end(); }
}
let saved: { trust: unknown; homeSections: unknown } | null = null;
const TAG = Date.now().toString(36).slice(-5);
const COLORS = ["#1d4a7a", "#a01818", "#0e6b5c", "#7a3fb0"];
const files = COLORS.map((_, i) => path.join(os.tmpdir(), `Logo ${i + 1} ${TAG}.png`));
const trustRow = async () => (await q<{ t: { logos: { name: string; key: string; show?: boolean; href?: string }[]; logoStyle?: Record<string, unknown> } }>(`SELECT trust t FROM "ShopSetting" WHERE id='shop'`))[0].t;

test.beforeAll(async () => {
  saved = (await q<{ trust: unknown; homeSections: unknown }>(`SELECT trust, "homeSections" FROM "ShopSetting" WHERE id='shop'`))[0];
  await q(`UPDATE "ShopSetting" SET trust='{}', "homeSections"='[]' WHERE id='shop'`);
  await Promise.all(files.map((f, i) => sharp({ create: { width: 480, height: 200, channels: 3, background: COLORS[i] } }).png().toFile(f)));
});
test.afterAll(async () => {
  if (saved) await q(`UPDATE "ShopSetting" SET trust=$1, "homeSections"=$2 WHERE id='shop'`, [JSON.stringify(saved.trust ?? {}), JSON.stringify(saved.homeSections ?? [])]);
});

test("จัดการโลโก้: อัปโหลด เรียง ซ่อน แก้ชื่อ ลบ/กู้คืน + ตั้งค่าการแสดงผล → หน้าร้าน", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home");
  await page.locator('[data-trust-logos-link] a[href="/admin/home/clients"]').click();
  await expect(page).toHaveURL(/\/admin\/home\/clients$/);
  const ed = page.locator("[data-clients-editor]");
  await page.locator("#cleNew").setInputFiles(files);
  const rows = ed.locator("[data-cle-row]");
  await expect(rows).toHaveCount(4);
  await expect(ed.locator("[data-cle-total]")).toHaveText("4");
  await expect(rows.nth(0).locator("[data-cle-name]")).toHaveValue(`Logo 1 ${TAG}`);
  // เรียง: ย้ายตัวที่ 3 ขึ้นไปบนสุด
  await rows.nth(2).locator("[data-cle-up]").click();
  await rows.nth(1).locator("[data-cle-up]").click();
  await expect(rows.nth(0).locator("[data-cle-name]")).toHaveValue(`Logo 3 ${TAG}`);
  // แก้ชื่อ + ลิงก์ผิด → บันทึกไม่ผ่าน
  await rows.nth(0).locator("[data-cle-name]").fill(`โรงแรมทดสอบ ${TAG}`);
  await rows.nth(0).locator("[data-cle-href]").fill("javascript:alert(1)");
  await ed.locator("[data-cle-save]").click();
  await expect(page.locator(".srp.bad")).toContainText("ลิงก์");
  await page.locator(".srp.bad .srp-x").click();
  await rows.nth(0).locator("[data-cle-href]").fill("https://example.com/hotel");
  // ซ่อนตัวที่ 2 · ลบตัวสุดท้ายแล้วกู้คืน · ลบตัวที่ 3
  await rows.nth(1).locator("[data-cle-show]").uncheck({ force: true });
  await expect(ed.locator("[data-cle-shown]")).toHaveText("3");
  await rows.nth(3).locator("[data-cle-del]").click();
  await expect(rows.nth(3)).toHaveClass(/is-del/);
  await rows.nth(3).locator("[data-cle-undo]").click();
  await expect(rows.nth(3)).not.toHaveClass(/is-del/);
  const delSrc = await rows.nth(2).locator(".cle-thumb img").getAttribute("src");
  await rows.nth(2).locator("[data-cle-del]").click();
  // ตั้งค่า: ตาราง · ขนาดใหญ่ · กรอบเงา · ขาวดำ · ไม่แสดงชื่อ · พื้นสว่าง
  const set = (k: string, v: string) => ed.locator(`[data-cle-set=${k}] button[data-v="${v}"]`).click();
  await set("layout", "grid");
  await expect(ed.locator(`[data-cle-set=speed] button`).first()).toBeDisabled();
  await set("size", "l");
  await set("frame", "shadow");
  await set("tone", "gray");
  await set("names", "false");
  await set("band", "light");
  const pv = ed.locator("[data-cle-preview]");
  await expect(pv).toHaveClass(/hl-band-light/);
  await expect(pv.locator(".hl-logos.hl-is-grid.hl-sz-l.hl-f-shadow.hl-gray.hl-nonames")).toBeVisible();
  await expect(pv.locator(".hl-grid > .hl-item")).toHaveCount(2); // 3 ที่เหลือ − 1 ที่ซ่อน
  await ed.locator("[data-cle-save]").click();
  await expect(page.locator(".srp.ok")).toBeVisible();
  const t = await trustRow();
  expect(t.logos.map((l) => l.name)).toEqual([`โรงแรมทดสอบ ${TAG}`, `Logo 1 ${TAG}`, `Logo 4 ${TAG}`]);
  expect(t.logos.map((l) => l.show !== false)).toEqual([true, false, true]);
  expect(t.logos[0].href).toBe("https://example.com/hotel");
  expect(t.logoStyle).toMatchObject({ layout: "grid", size: "l", frame: "shadow", tone: "gray", names: false, band: "light" });
  // รูปของโลโก้ที่ลบถูกลบจากที่เก็บไฟล์
  expect((await page.request.get(delSrc!)).status()).toBe(404);

  // หน้าแรก
  const shop = await page.context().newPage();
  await shop.setViewportSize({ width: 1440, height: 900 });
  await shop.goto("/");
  const sec = shop.locator("section.l10-trust.l10-holo");
  await sec.scrollIntoViewIfNeeded();
  await expect(sec).toHaveClass(/hl-band-light/);
  const items = sec.locator(".hl-grid > .hl-item");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0).locator(`img[alt="โรงแรมทดสอบ ${TAG}"]`)).toBeVisible();
  await expect(items.nth(0).locator("a")).toHaveAttribute("href", "https://example.com/hotel");
  await expect(items.nth(0).locator(".hl-nm")).toBeHidden();
  expect(await items.nth(0).locator("img").evaluate((e) => getComputedStyle(e).filter)).toContain("grayscale");
  expect(await items.nth(0).locator(".hl-box").evaluate((e) => Math.round(e.getBoundingClientRect().height))).toBe(144);
  await expect(sec.locator(`img[alt="Logo 1 ${TAG}"]`)).toHaveCount(0); // ซ่อนอยู่
  // หน้า /clients แสดงเฉพาะที่เปิดแสดง
  await sec.locator('.link-more[href="/clients"]').click();
  await expect(shop.locator(".hl-grid > .hl-item")).toHaveCount(2);

  // ปิดหน้าลูกค้าของเรา → ไม่มีปุ่ม + /clients 404 · กลับเป็นเลื่อน 2 แถว
  await set("allPage", "false");
  await set("layout", "marquee");
  await set("rows", "2");
  // ทิศทาง "ไปขวา" ต้องกลับทิศจริง (เคยถูกกฎ animation ทับ) · ระยะห่าง · พื้นการ์ดโปร่งใส (ไม่ใช่กรอบรุ้ง)
  await set("dir", "right");
  await set("gap", "l");
  await set("frame", "line");
  await set("card", "clear");
  await expect(pv.locator(".hl-track").first()).toHaveCSS("animation-direction", "reverse");
  await expect(pv.locator(".hl-logos.hl-clear")).toBeVisible();
  await set("frame", "rainbow");
  await expect(ed.locator("[data-cle-set=card] button").first()).toBeDisabled();
  await expect(ed.locator("[data-cle-set=card] [data-cle-hint]")).toBeVisible();
  await set("frame", "line");
  await ed.locator("[data-cle-save]").click();
  await expect(page.locator(".srp.ok").last()).toBeVisible();
  await expect.poll(async () => (await trustRow()).logoStyle?.allPage).toBe(false);
  await shop.goto("/");
  await expect(shop.locator('section.l10-holo .link-more[href="/clients"]')).toHaveCount(0);
  await expect(shop.locator("section.l10-holo .hl-mq")).toHaveCount(1); // 2 โลโก้ < 6 = แถวเดียว
  const track = shop.locator("section.l10-holo .hl-track");
  await expect(track).toHaveCSS("animation-direction", "reverse");
  await expect(track).toHaveCSS("column-gap", "32px");
  await expect(track.locator(".hl-box").first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const r = await shop.goto("/clients");
  expect(r?.status()).toBe(404);
  await shop.close();
});
