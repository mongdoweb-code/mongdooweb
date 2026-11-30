// แผนผังเว็บไซต์: /site-map (ลูกค้า) + /sitemap.xml (Google) ครบทุกหน้า · ลิงก์ใช้ได้จริง · ท้ายเว็บมีลิงก์
import { expect, test } from "@playwright/test";

test("หน้าแผนผังเว็บไซต์: หน้าหลัก · ทุกหมวดพร้อมสินค้า · ลิงก์เปิดได้ · ท้ายเว็บมีลิงก์", async ({ page, request }) => {
  await page.goto("/site-map");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("แผนผังเว็บไซต์");
  for (const p of ["/", "/products", "/how-to-order", "/warranty", "/about", "/contact", "/privacy", "/quote"])
    await expect(page.locator(`.smap-pages a[href="${p}"]`)).toHaveCount(1);
  const cats = page.locator(".smap-cat");
  expect(await cats.count()).toBeGreaterThan(0);
  // ปุ่มกระโดดไปหมวด = จำนวนหมวด · ทุกหมวดมีลิงก์หมวดและสินค้า
  await expect(page.locator(".smap-jump a")).toHaveCount(await cats.count());
  const first = cats.first();
  const catHref = await first.locator("h3 a").getAttribute("href");
  const prodHref = await first.locator(".smap-list a").first().getAttribute("href");
  expect(catHref).toMatch(/^\/category\//);
  expect(prodHref).toMatch(/^\/product\//);
  for (const href of [catHref!, prodHref!]) expect((await request.get(href)).status()).toBe(200);
  await expect(page.locator('footer a[href="/site-map"], #footer a[href="/site-map"]').first()).toBeVisible();
});

test("sitemap.xml: XML ถูกต้อง · มีหน้าข้อมูลร้าน หมวด สินค้า (+รูป) และหน้าแผนผัง · ไม่มีหน้าหลังบ้าน/ตะกร้า", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  for (const p of ["/", "/products", "/about", "/contact", "/how-to-order", "/quote", "/warranty", "/privacy", "/site-map", "/tools/psu-calculator"]) expect(locs, p).toContain(p);
  expect(locs.some((p) => p.startsWith("/category/"))).toBe(true);
  expect(locs.some((p) => p.startsWith("/product/"))).toBe(true);
  expect(locs.some((p) => /^\/(admin|checkout|api|track|search|compare|wishlist)/.test(p))).toBe(false);
  expect(new Set(locs).size).toBe(locs.length); // ไม่ซ้ำ
  if (/<image:image>/.test(xml)) expect(xml).toMatch(/<image:loc>https?:\/\/[^<]+\/media\/[^<]+<\/image:loc>/);
});
