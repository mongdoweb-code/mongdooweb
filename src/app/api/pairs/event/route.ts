// POST /api/pairs/event — ลูกค้ากดใส่ตะกร้าจาก "ซื้อคู่กัน" (นับในหลังบ้าน → สินค้า → ซื้อคู่กัน)
// body: { product: slug, bundle: boolean, items: [{ slug, source }] } · ไม่เก็บข้อมูลส่วนตัว (ไม่มี IP/คุกกี้ในตาราง)
// จำกัดต่อ IP · รับเฉพาะ slug ของสินค้าที่มีจริง · ตอบ 204 เสมอเมื่อรูปแบบถูก (ไม่บอกว่าบันทึกหรือไม่)
import { PAIR_SOURCES } from "@/lib/pairs";
import { prisma } from "@/lib/prisma";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { isProductSlug } from "@/lib/slug";

const SOURCES = new Set<string>(["pin", ...PAIR_SOURCES]);

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") || 0) > 4096) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse((await req.text()).slice(0, 4096));
  } catch {
    return new Response(null, { status: 400 });
  }
  const o = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const product = typeof o.product === "string" ? o.product : "";
  const items = (Array.isArray(o.items) ? o.items : [])
    .slice(0, 8)
    .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .map((x) => ({ slug: typeof x.slug === "string" ? x.slug : "", source: typeof x.source === "string" ? x.source : "" }))
    .filter((x) => isProductSlug(x.slug) && SOURCES.has(x.source) && x.slug !== product);
  if (!isProductSlug(product) || !items.length) return new Response(null, { status: 400 });
  if (overLimit(`pairs:${await clientIp()}`, 30, 10 * 60e3)) return new Response(null, { status: 204 });
  const slugs = [product, ...items.map((x) => x.slug)];
  const found = new Set((await prisma.product.findMany({ where: { slug: { in: slugs } }, select: { slug: true } })).map((r) => r.slug));
  const rows = items.filter((x) => found.has(x.slug)).map((x) => ({ product, pair: x.slug, source: x.source, bundle: o.bundle === true }));
  if (found.has(product) && rows.length) await prisma.pairEvent.createMany({ data: rows });
  return new Response(null, { status: 204 });
}
