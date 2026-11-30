// /sitemap.xml — ให้ Google รู้จักทุกหน้า: หน้าแรก · สินค้าทั้งหมด · หมวด · สินค้า (พร้อมรูป สำหรับ Google รูปภาพ) · ผลงาน · วิดีโอ · บทความ · หน้าข้อมูลร้าน
// แคชไว้และล้างด้วย tag storefront เหมือนหน้าร้าน — แก้สินค้าในหลังบ้านแล้ว sitemap อัปเดตตาม · หน้าสำหรับลูกค้า = /site-map
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getStorefrontExtras } from "@/lib/shop-public";
import { STATIC_PAGES, absImage, siteMapCatalog, siteMapContent } from "@/lib/site-map";
import { getVideos, visibleVideos } from "@/lib/videos";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const [catalog, content, videos, extras] = await Promise.all([siteMapCatalog(), siteMapContent(), getVideos(), getStorefrontExtras()]);
  // บทความที่ตั้งเวลาไว้ ใส่เมื่อถึงเวลาแล้วเท่านั้น (ตัดสินตอนขอ sitemap)
  await connection();
  const now = Date.now();
  const posts = content.posts.filter((p) => !p.publishAt || new Date(p.publishAt).getTime() <= now);
  const products = catalog.flatMap((c) => c.products);
  const latest = (list: { at: string }[]) => (list.length ? list.reduce((a, b) => (a > b.at ? a : b.at), list[0].at) : undefined);
  const page = (path: string) => STATIC_PAGES.find((x) => x.path === path)!;
  const fixed = (path: string, lastModified?: string): MetadataRoute.Sitemap[number] => ({ url: `${base}${path === "/" ? "/" : path}`, changeFrequency: page(path).freq, priority: page(path).priority, ...(lastModified ? { lastModified } : {}) });
  return [
    fixed("/", latest(products)),
    fixed("/products", latest(products)),
    ...catalog.filter((c) => c.products.length).map((c) => ({ url: `${base}/category/${c.slug}`, lastModified: latest(c.products), changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({
      url: `${base}/product/${encodeURIComponent(p.slug)}`, lastModified: p.at, changeFrequency: "weekly" as const, priority: 0.7,
      ...(p.images.length ? { images: p.images.map((k) => absImage(base, k)) } : {}),
    })),
    ...(content.projects.length ? [{ url: `${base}/projects`, lastModified: latest(content.projects), changeFrequency: "weekly" as const, priority: 0.6 }] : []),
    ...content.projects.map((p) => ({ url: `${base}/projects/${p.slug}`, lastModified: p.at, changeFrequency: "monthly" as const, priority: 0.5 })),
    ...(visibleVideos(videos, now).length ? [{ url: `${base}/videos`, changeFrequency: "weekly" as const, priority: 0.6 }] : []),
    ...(posts.length ? [{ url: `${base}/blog`, lastModified: latest(posts), changeFrequency: "weekly" as const, priority: 0.6 }] : []),
    ...posts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: p.at, changeFrequency: "monthly" as const, priority: 0.5 })),
    ...STATIC_PAGES.filter((x) => !["/", "/products"].includes(x.path) && (x.path !== "/faq" || extras.faq.length)).map((x) => fixed(x.path)),
    { url: `${base}/site-map`, changeFrequency: "weekly", priority: 0.3 },
  ];
}
