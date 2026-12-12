// โลโก้และชื่อร้าน (/admin/home/brand): ค่าเดิม = หน้าตาเดิม · เปลี่ยนชื่อ/บรรทัดเล็ก · อัปโหลดโลโก้หลัก + พื้นเข้ม → หัวเว็บ/เมนูมือถือ/ท้ายเว็บ/หน้าชำระเงิน/หลังบ้าน · คืนค่าเดิม
import { expect, test } from "@playwright/test";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import sharp from "sharp";
import { V, login } from "./helpers";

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
let saved: unknown = {};
const cfg = async () => (await q<{ b: Record<string, unknown> }>(`SELECT brand b FROM "ShopSetting" WHERE id='shop'`))[0].b;
const LOGO = path.join(os.tmpdir(), `mdw-brand-${process.pid}.png`);
const DARK = path.join(os.tmpdir(), `mdw-brand-dark-${process.pid}.png`);
const TAG = Date.now().toString(36).slice(-5);

test.beforeAll(async () => {
  saved = await cfg();
  await q(`UPDATE "ShopSetting" SET brand='{}' WHERE id='shop'`);
  await sharp({ create: { width: 360, height: 120, channels: 4, background: { r: 242, g: 107, b: 56, alpha: 1 } } }).png().toFile(LOGO);
  await sharp({ create: { width: 360, height: 120, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toFile(DARK);
});
test.afterAll(async () => {
  await q(`UPDATE "ShopSetting" SET brand=$1 WHERE id='shop'`, [JSON.stringify(saved ?? {})]);
});

test("ค่าเดิม = จุดส้ม + มองดูเว็บ ทุกจุด", async ({ page }) => {
  await page.goto("/");
  const hdr = page.locator("#logoLink");
  await expect(hdr.locator(".logo-mark")).toBeVisible();
  await expect(hdr.locator(".logo-name")).toHaveText("มองดูเว็บ");
  await expect(hdr.locator("small")).toHaveText("MONGDOWEB LED");
  await expect(page.locator(".footer .logo .logo-name")).toHaveText("มองดูเว็บ");
  await expect(page.locator("#drawer .logo .logo-name")).toHaveText("มองดูเว็บ");
});

test("เปลี่ยนชื่อ + อัปโหลดโลโก้ → ตัวอย่างสด → บันทึก → หน้าร้าน/ชำระเงิน/หลังบ้านเปลี่ยน", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home");
  await page.locator('a[href="/admin/home/brand"]' + V).first().click();
  await expect(page.locator("[data-brand-editor]")).toBeVisible();
  const ed = page.locator("[data-brand-editor]");
  // แบบรูปยังเลือกไม่ได้จนกว่าจะมีรูป
  await expect(ed.locator('[data-brand-mark="image"] input')).toBeDisabled();
  await ed.locator("[data-brand-name]").fill(`ร้านทดสอบ ${TAG}`);
  await ed.locator("[data-brand-sub]").fill("TEST LIGHTING");
  await expect(ed.locator("[data-brand-preview] .logo-name").first()).toHaveText(`ร้านทดสอบ ${TAG}`);
  await ed.locator("#br-logo").setInputFiles(LOGO);
  await expect(ed.locator('[data-brand-slot="logoKey"] .br-thumb img')).toBeVisible();
  await expect(ed.locator('[data-brand-mark="image"] input')).toBeChecked(); // อัปโหลดแล้วเลือกแบบรูปให้อัตโนมัติ
  await ed.locator("#br-dark").setInputFiles(DARK);
  await expect(ed.locator('[data-brand-slot="darkKey"] .br-thumb img')).toBeVisible();
  await ed.locator("[data-brand-h]").fill("48");
  await expect(ed.locator("[data-brand-preview] .logo-img").first()).toBeVisible();
  await ed.locator("[data-brand-save]").click();
  await expect(page.locator(".srp.ok").first()).toBeVisible();
  const b = await cfg();
  expect(b.name).toBe(`ร้านทดสอบ ${TAG}`);
  expect(b.mark).toBe("image");
  expect(String(b.logoKey)).toMatch(/^brand\/\d{4}\/\d{2}\/[a-z0-9]+\.webp$/);
  expect(b.logoH).toBe(48);

  // หลังบ้าน: แถบเมนูใช้ชื่อ/โลโก้ใหม่
  await page.reload();
  await expect(page.locator(".side .logo .logo-img")).toBeVisible();

  // หน้าร้าน
  const shop = await page.context().newPage();
  await shop.goto("/");
  const hdr = shop.locator("#logoLink");
  await expect(hdr.locator("img.logo-img.is-light")).toBeVisible();
  await expect(hdr.locator(".logo-name")).toHaveText(`ร้านทดสอบ ${TAG}`);
  await expect(hdr.locator("small")).toHaveText("TEST LIGHTING");
  expect(await hdr.locator("img.logo-img.is-light").evaluate((e) => Math.round(e.getBoundingClientRect().height))).toBe(48);
  expect(await hdr.locator("img.logo-img.is-light").evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  // ท้ายเว็บใช้โลโก้พื้นเข้ม
  const footSrc = await shop.locator(".footer .logo img").getAttribute("src");
  expect(footSrc).toBe(`/media/${b.darkKey}`);
  // ธีมกลางคืน: สลับเป็นโลโก้พื้นเข้ม
  await shop.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expect(hdr.locator("img.logo-img.is-dark")).toBeVisible();
  await expect(hdr.locator("img.logo-img.is-light")).toBeHidden();
  // มือถือ: ไม่เกิน 36px
  await shop.setViewportSize({ width: 390, height: 800 });
  await shop.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  expect(await hdr.locator("img.logo-img.is-light").evaluate((e) => Math.round(e.getBoundingClientRect().height))).toBeLessThanOrEqual(36);
  // หน้าชำระเงิน
  await shop.setViewportSize({ width: 1280, height: 800 });
  await shop.goto("/checkout");
  await expect(shop.locator("header .logo .logo-name")).toHaveText(`ร้านทดสอบ ${TAG}`);
  await expect(shop.locator("header .logo img.logo-img").first()).toBeVisible();

  // ปิดชื่อข้างโลโก้ → รูปมี alt = ชื่อร้าน
  await ed.locator("[data-brand-text]").uncheck();
  await ed.locator("[data-brand-save]").click();
  await expect.poll(async () => (await cfg()).showText).toBe(false);
  await shop.goto("/");
  await expect(shop.locator("#logoLink .logo-name")).toHaveCount(0);
  await expect(shop.locator("#logoLink img.logo-img.is-light")).toHaveAttribute("alt", `ร้านทดสอบ ${TAG}`);
  await shop.close();
});

test("พื้นหลังไอคอน · เอฟเฟกต์ · การจัดวาง · favicon → หน้าร้าน + /api/brand-icon", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home/brand");
  const ed = page.locator("[data-brand-editor]");
  await ed.locator('[data-brand-mark="dot"]').click();
  await ed.locator('[data-brand-shape="rounded"]').click();
  await ed.locator("#br-icColor").fill("#D8E9FF");
  await ed.locator("#br-markColor").fill("#1D6FD1");
  await ed.locator('[data-brand-fx="glow"]').click();
  await ed.locator("[data-brand-loop]").check();
  await ed.locator('[data-brand-seg="layout"] [data-v="right"]').click();
  await ed.locator('[data-brand-seg="subPos"] [data-v="above"]').click();
  await ed.locator("#br-nameSize").fill("24");
  await ed.locator("[data-brand-footstack]").check();
  // ตัวอย่างสดเปลี่ยนตาม
  await expect(ed.locator("[data-brand-preview] .logo-ic.ic-rounded.fx-glow.fx-loop.lo-right").first()).toBeVisible();
  await ed.locator('[data-brand-fav="mark"]').click();
  await ed.locator("#br-favBg").fill("#FFFFFF");
  await ed.locator('[data-brand-seg="favShape"] [data-v="circle"]').click();
  await expect(ed.locator("[data-brand-fav-preview] .br-favi-mark").first()).toBeVisible();
  await ed.locator("[data-brand-save]").click();
  await expect(page.locator(".srp.ok").first()).toBeVisible();
  const b = await cfg();
  expect([b.icShape, b.icColor, b.markColor, b.icFx, b.icLoop, b.layout, b.subPos, b.nameSize, b.footStack, b.fav, b.favBg, b.favShape])
    .toEqual(["rounded", "#D8E9FF", "#1D6FD1", "glow", true, "right", "above", 24, true, "mark", "#FFFFFF", "circle"]);

  await page.goto("/");
  const ic = page.locator("#logoLink .logo-ic");
  await expect(ic).toHaveClass(/ic-rounded/);
  await expect(ic).toHaveClass(/lo-right/);
  // ไอคอนอยู่ขวาชื่อ · สีสัญลักษณ์ตามที่ตั้ง · ขนาดชื่อ 24px
  const pos = await page.locator("#logoLink").evaluate((l) => {
    const i = l.querySelector(".logo-ic")!.getBoundingClientRect(), t = l.querySelector(".logo-txt")!.getBoundingClientRect();
    return { right: i.left > t.left, mark: getComputedStyle(l.querySelector(".logo-mark")!).backgroundColor, fs: getComputedStyle(l.querySelector(".logo-name")!).fontSize };
  });
  expect(pos).toEqual({ right: true, mark: "rgb(29, 111, 209)", fs: "24px" });
  await expect(page.locator(".footer .logo-ic")).toHaveClass(/lo-stack/);
  expect(await page.locator(".footer .logo").evaluate((e) => getComputedStyle(e).flexDirection)).toBe("column");
  await expect(page.locator('link[rel="icon"][href^="/api/brand-icon/32"]')).toHaveCount(1);
  // favicon สร้างจากสัญลักษณ์สีน้ำเงิน วงกลมพื้นขาว → มุมโปร่งใส กลางเป็นสีน้ำเงิน
  const r = await page.request.get("/api/brand-icon/192");
  expect(r.headers()["content-type"]).toBe("image/png");
  const { data, info } = await sharp(await r.body()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(info.width).toBe(192);
  expect(data[3]).toBe(0); // มุมซ้ายบนโปร่งใส (ตัดเป็นวงกลม)
  const mid = ((96 * 192) + 40) * 4; // ซ้ายของจุดกลาง = สี่เหลี่ยมน้ำเงิน
  expect([data[mid], data[mid + 1], data[mid + 2]]).toEqual([29, 111, 209]);
  expect((await page.request.get("/api/brand-icon/64")).status()).toBe(404);
  const mf = await (await page.request.get("/manifest.webmanifest")).json();
  expect(mf.short_name).toBe(b.name);
  expect(mf.icons.map((i: { src: string }) => i.src)).toContain("/api/brand-icon/512?m=1");
});

test("สีชื่อร้าน: สีเดียว (เฉดสี) + บรรทัดเล็กไล่สี → หน้าร้าน · ธีมกลางคืนใช้สีเดิมเมื่ออ่านยาก", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home/brand");
  const ed = page.locator("[data-brand-editor]");
  const name = ed.locator('[data-fill="name"]');
  await name.locator('[data-fill-mode="solid"]').click();
  await name.locator('.fp-sw[title="#0B57D0"]').first().click();
  await expect(name.locator("[data-fill-shades] .fp-sw")).toHaveCount(9);
  await name.locator("[data-fill-shades] .fp-sw").nth(7).click(); // เฉดเข้ม
  const sub = ed.locator('[data-fill="sub"]');
  await sub.locator('[data-fill-mode="grad"]').click();
  await sub.locator('[data-fill-preset="sunset"]').click();
  await sub.locator("[data-fill-anim]").check();
  await expect(ed.locator("[data-brand-preview] .logo-txt.nf-s.sf-g.sf-anim").first()).toBeVisible();
  await expect(name.locator("[data-fill-warn]")).toContainText("พื้นมืด"); // น้ำเงินเข้มมากบนพื้นมืด
  await ed.locator("[data-brand-save]").click();
  await expect(page.locator(".srp.ok").first()).toBeVisible();
  const b = await cfg();
  const nf = b.nameFill as { mode: string; color: string };
  expect(nf.mode).toBe("solid");
  expect(nf.color).toMatch(/^#[0-9A-F]{6}$/);
  expect((b.subFill as { mode: string; anim: boolean }).anim).toBe(true);

  await page.goto("/");
  await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  const nm = page.locator("#logoLink .logo-name");
  const rgb = (h: string) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;
  await expect(nm).toHaveCSS("color", rgb(nf.color));
  await expect(page.locator("#logoLink small")).toHaveCSS("animation-name", "brFillFlow");
  expect(await page.locator("#logoLink small").evaluate((e) => getComputedStyle(e).backgroundImage)).toContain("linear-gradient");
  // ธีมกลางคืน: สีเข้มอ่านไม่ออก → กลับเป็นสีเดิม
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expect(nm).not.toHaveCSS("color", rgb(nf.color));
});

test("ชื่อว่างบันทึกไม่ได้ · คืนค่าเดิม", async ({ page }) => {
  await login(page);
  await page.goto("/admin/home/brand");
  const ed = page.locator("[data-brand-editor]");
  await ed.locator("[data-brand-name]").fill(" ");
  await ed.locator("[data-brand-save]").click();
  await expect(page.locator(".srp.bad")).toContainText("กรุณาใส่ชื่อร้าน");
  await page.locator(".srp.bad .srp-x").click();
  expect((await cfg()).name).not.toBe("");
  page.once("dialog", (d) => d.accept());
  await ed.locator("[data-brand-reset]").click();
  await expect.poll(async () => JSON.stringify(await cfg())).toBe("{}");
  await page.goto("/");
  await expect(page.locator("#logoLink .logo-mark")).toBeVisible();
  await expect(page.locator("#logoLink .logo-name")).toHaveText("มองดูเว็บ");
});
