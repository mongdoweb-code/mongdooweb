// "ซื้อคู่กัน" ส่วนที่อ่านฐานข้อมูล: ตั้งค่าทั้งร้าน · คู่ที่ลูกค้าซื้อจริง (เรียนรู้จากคำสั่งซื้อที่ชำระแล้ว อัปเดตทุก ~6 ชม.)
// · แปลงปักหมุด/ซ่อน (id สินค้า) เป็น slug · สถิติหน้าภาพรวมหลังบ้าน
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { PAID_STATES } from "@/lib/order-status";
import { buildPairs, coBoughtIndex, parsePairSettings, parseProductPairs, type PairPick, type PairSettings, type ProductPairs } from "@/lib/pairs";
import { prisma } from "@/lib/prisma";
import { STOREFRONT_TAG } from "@/lib/settings";
import type { CatalogItem } from "@/lib/storefront";

export async function getPairSettings(): Promise<PairSettings> {
  "use cache";
  cacheTag(STOREFRONT_TAG);
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { pairs: true } });
  return parsePairSettings(s?.pairs);
}

/** คู่ที่ลูกค้าซื้อพร้อมกันจริง (คำสั่งซื้อเว็บที่ชำระแล้วใน 365 วัน) → { slug: [[slug, ครั้ง], …] } */
export async function getCoBought(): Promise<Record<string, [string, number][]>> {
  "use cache";
  cacheTag(STOREFRONT_TAG);
  cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 86400 });
  return Object.fromEntries(await coBoughtFromDb());
}
async function coBoughtFromDb() {
  const since = new Date(Date.now() - 365 * 86400e3);
  const rows = await prisma.orderItem.findMany({
    where: { productId: { not: null }, order: { status: { in: PAID_STATES }, createdAt: { gte: since } } },
    select: { orderId: true, product: { select: { slug: true } } },
    take: 50000,
  });
  const byOrder = new Map<string, string[]>();
  for (const r of rows) if (r.product) byOrder.set(r.orderId, [...(byOrder.get(r.orderId) ?? []), r.product.slug]);
  return coBoughtIndex([...byOrder.values()]);
}

/** id สินค้า → slug (เฉพาะที่ใช้ในปักหมุด/ซ่อน) */
export async function slugsOf(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true } });
  return new Map(rows.map((r) => [r.id, r.slug]));
}

/** คู่แนะนำของสินค้า (ใช้ทั้งหน้าร้านและตัวอย่างในหลังบ้าน) */
export async function pairsFor(
  p: { slug: string; name: string; category: { slug: string }; isAccessory: boolean; includesPsu: boolean; lightColor: string; pairs?: unknown },
  catalog: CatalogItem[],
  text: string,
  opts: { settings?: PairSettings; cfg?: ProductPairs; cobuy?: Record<string, [string, number][]> } = {},
): Promise<PairPick[]> {
  const [settings, cobuy] = await Promise.all([opts.settings ?? getPairSettings(), opts.cobuy ?? getCoBought()]);
  const cfg = opts.cfg ?? parseProductPairs(p.pairs);
  const map = await slugsOf([...cfg.pins.map((x) => x.id), ...cfg.hide]);
  return buildPairs({
    product: p,
    catalog,
    text,
    settings,
    cfg,
    pins: cfg.pins.flatMap((x) => (map.has(x.id) ? [{ slug: map.get(x.id)!, note: x.note }] : [])),
    hide: cfg.hide.flatMap((id) => (map.has(id) ? [map.get(id)!] : [])),
    cobuy: cobuy[p.slug] ?? [],
  });
}

/** ใส่ตะกร้าจากซื้อคู่กันใน n วัน: รวม + แยกตามสินค้าหลัก (slug) */
export async function pairEventStats(days = 30) {
  const since = new Date(Date.now() - days * 86400e3);
  const [total, byProduct] = await Promise.all([
    prisma.pairEvent.count({ where: { createdAt: { gte: since } } }),
    prisma.pairEvent.groupBy({ by: ["product"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
  ]);
  return { total, byProduct: new Map(byProduct.map((r) => [r.product, r._count._all])) };
}
