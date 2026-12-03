// เติมคำอธิบายหมวด (กล่องใต้แถบหมวดในหน้าหมวดหน้าร้าน) ให้หมวดที่ยังว่าง — ไม่ทับข้อความที่แอดมินเขียนไว้
// รันซ้ำได้: ครั้งต่อไปหมวดเหล่านี้มีข้อความแล้วจึงไม่มีอะไรเปลี่ยน · ถ้าแอดมินลบข้อความทิ้งเอง จะถูกเติมกลับ → ใช้สวิตช์ "คำอธิบาย" ซ่อนแทน
import "dotenv/config";
import { CATEGORY_DESC_DRAFTS, CATEGORY_DESC_REWRITES } from "./category-desc-drafts";

async function main() {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const { PrismaClient } = await import("../generated/prisma/client");
  const { sanitizeDescription } = await import("../src/lib/html");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const rows = await prisma.category.findMany({ where: { slug: { in: Object.keys(CATEGORY_DESC_DRAFTS) } }, select: { id: true, slug: true, description: true } });
    let n = 0;
    for (const c of rows) {
      if (c.description && c.description.replace(/<[^>]*>|&nbsp;/g, "").trim()) continue;
      const html = sanitizeDescription(CATEGORY_DESC_DRAFTS[c.slug]);
      const r = await prisma.category.updateMany({ where: { id: c.id, description: c.description }, data: { description: html } });
      n += r.count;
    }
    console.log(n ? `เติมคำอธิบายหมวด ${n} หมวด` : "คำอธิบายหมวดครบแล้ว — ไม่มีอะไรต้องเติม");
    const textOf = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
    for (const w of CATEGORY_DESC_REWRITES) {
      const c = await prisma.category.findUnique({ where: { slug: w.slug }, select: { id: true, description: true } });
      if (!c?.description || !textOf(c.description).startsWith(w.old)) continue;
      const r = await prisma.category.updateMany({ where: { id: c.id, description: c.description }, data: { description: sanitizeDescription(w.html) } });
      if (r.count) console.log(`เขียนคำอธิบายหมวดใหม่: ${w.slug}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
