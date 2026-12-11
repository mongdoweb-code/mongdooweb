// แผนผังเว็บไซต์ (หน้า /site-map สำหรับลูกค้า + /sitemap.xml สำหรับ Google): ข้อมูลชุดเดียวกัน แคชและล้างด้วย tag storefront
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { STOREFRONT_TAG } from "@/lib/settings";

export type SiteMapProduct = { slug: string; name: string; at: string; images: string[] };
export type SiteMapCategory = { slug: string; name: string; products: SiteMapProduct[] };

/** หน้าคงที่ของร้าน (ลำดับ = ลำดับในหน้าแผนผัง) · faq ใส่เมื่อมีคำถาม */
export const STATIC_PAGES: { path: string; label: string; group: "shop" | "help" | "about"; priority: number; freq: "daily" | "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", label: "หน้าแรก", group: "shop", priority: 1, freq: "daily" },
  { path: "/products", label: "สินค้าทั้งหมด", group: "shop", priority: 0.9, freq: "daily" },
  { path: "/categories", label: "หมวดสินค้าทั้งหมด", group: "shop", priority: 0.8, freq: "weekly" },
  { path: "/tools/psu-calculator", label: "เครื่องคำนวณหม้อแปลงไฟ (Power Supply)", group: "shop", priority: 0.5, freq: "monthly" },
  { path: "/quote", label: "ขอใบเสนอราคา", group: "shop", priority: 0.6, freq: "monthly" },
  { path: "/how-to-order", label: "วิธีสั่งซื้อและชำระเงิน", group: "help", priority: 0.5, freq: "monthly" },
  { path: "/faq", label: "คำถามที่พบบ่อย", group: "help", priority: 0.5, freq: "monthly" },
  { path: "/warranty", label: "การรับประกันและเคลม", group: "help", priority: 0.3, freq: "yearly" },
  { path: "/claim", label: "แจ้งเคลมสินค้า", group: "help", priority: 0.3, freq: "yearly" },
  { path: "/about", label: "เกี่ยวกับเรา", group: "about", priority: 0.5, freq: "monthly" },
  { path: "/clients", label: "ลูกค้าของเรา", group: "about", priority: 0.4, freq: "monthly" },
  { path: "/contact", label: "ติดต่อเรา", group: "about", priority: 0.5, freq: "monthly" },
  { path: "/privacy", label: "นโยบายความเป็นส่วนตัว", group: "about", priority: 0.2, freq: "yearly" },
];

/** หมวด (เปิดใช้งาน) + สินค้าที่เปิดขาย — สินค้าหลายตัวเลือกใส่เฉพาะหน้าหลักของกลุ่ม (canonical) */
export async function siteMapCatalog(): Promise<SiteMapCategory[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true }, select: { id: true, slug: true, nameTh: true }, orderBy: { sortOrder: "asc" } }),
    prisma.product.findMany({
      where: { isActive: true, isService: false, category: { isActive: true } },
      select: { id: true, slug: true, name: true, images: true, categoryId: true, extraCats: { select: { id: true } }, updatedAt: true, variantGroupId: true, variantGroup: { select: { primaryId: true } } },
      orderBy: [{ isPinned: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ]);
  const active = new Set(products.map((p) => p.id));
  const firstOf = new Map<string, string>();
  for (const p of products) if (p.variantGroupId && !firstOf.has(p.variantGroupId)) firstOf.set(p.variantGroupId, p.id);
  const canonical = products.filter((p) => {
    if (!p.variantGroupId) return true;
    const primary = p.variantGroup?.primaryId && active.has(p.variantGroup.primaryId) ? p.variantGroup.primaryId : firstOf.get(p.variantGroupId);
    return primary === p.id;
  });
  return categories.map((c) => ({
    slug: c.slug,
    name: c.nameTh,
    products: canonical
      .filter((p) => p.categoryId === c.id || p.extraCats.some((x) => x.id === c.id))
      .map((p) => ({ slug: p.slug, name: p.name, at: p.updatedAt.toISOString(), images: p.images.slice(0, 5) })),
  }));
}

/** บทความ (เผยแพร่แล้ว) + ผลงาน — publishAt กรองตอนใช้ (ตามเวลาที่ขอหน้า) */
export async function siteMapContent() {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);
  const [posts, projects] = await Promise.all([
    prisma.post.findMany({ where: { status: "PUBLISHED" }, select: { slug: true, title: true, publishAt: true, updatedAt: true }, orderBy: [{ publishAt: "desc" }, { updatedAt: "desc" }] }),
    prisma.project.findMany({ where: { isPublished: true }, select: { slug: true, title: true, updatedAt: true }, orderBy: { updatedAt: "desc" } }),
  ]);
  return {
    posts: posts.map((p) => ({ slug: p.slug, title: p.title, publishAt: p.publishAt?.toISOString() ?? null, at: p.updatedAt.toISOString() })),
    projects: projects.map((p) => ({ slug: p.slug, title: p.title, at: p.updatedAt.toISOString() })),
  };
}

/** รูปสินค้าเป็น URL เต็ม (sitemap รูปภาพ) */
export const absImage = (base: string, key: string) => (/^https:\/\//i.test(key) ? key : `${base}/media/${key.split("/").map(encodeURIComponent).join("/")}`);
