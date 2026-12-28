// เตรียมหน้าหน้าร้านไว้ล่วงหน้า: การบันทึกในหลังบ้านล้างหน้าที่เตรียมไว้ทั้งหมด (updateTag) และหน้าหมดอายุใน 24 ชม.
// ถ้าไม่เตรียมใหม่ ลูกค้าคนแรกของทุกหน้าต้องรอ และถ้าถูกเปิดพร้อมกันหลายหน้าจะรอคิวหลายวินาที
// เรียกจาก refreshStorefront() และงานประจำวัน · ทำงานเฉพาะบนเว็บจริง (Railway) หรือเมื่อตั้ง WARM_PAGES=1 · ปิดด้วย WARM_PAGES=0
import "server-only";
import { prisma } from "@/lib/prisma";
import { createWarmer } from "@/lib/warm-queue";

const enabled = () => process.env.WARM_PAGES !== "0" && (process.env.WARM_PAGES === "1" || Boolean(process.env.RAILWAY_ENVIRONMENT_ID));
const base = () => `http://127.0.0.1:${process.env.PORT || 3000}`;

async function paths() {
  const active = { isActive: true };
  const [cats, products] = await Promise.all([
    prisma.category.findMany({ where: active, orderBy: { sortOrder: "asc" }, select: { slug: true } }),
    prisma.product.findMany({ where: { ...active, isService: false, category: active }, orderBy: [{ isPinned: "desc" }, { sortOrder: "asc" }], select: { slug: true } }),
  ]);
  const at = (dir: string) => (x: { slug: string }) => `/${dir}/${encodeURIComponent(x.slug)}`;
  return ["/", "/products", "/categories", ...cats.map(at("category")), ...products.map(at("product"))];
}

async function open(path: string) {
  const res = await fetch(base() + path, { headers: { "User-Agent": "mdw-warm" }, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(30_000) });
  await res.arrayBuffer(); // อ่านให้จบ หน้าจึงถูกเก็บครบ
  if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
}

// โค้ดนี้ถูกรวมไว้หลาย bundle — เก็บตัวเดียวไว้ที่ globalThis ให้ทั้งเว็บใช้คิวเดียวกัน
const g = globalThis as { __mdwWarm?: () => void };

export function warmPages() {
  if (!enabled()) return;
  g.__mdwWarm ??= createWarmer({
    paths, open, delayMs: 20_000, gapMs: 150,
    onDone: (r) => console.log(`[warm] เตรียมหน้าไว้ ${r.opened} หน้า${r.failed ? ` (ไม่สำเร็จ ${r.failed})` : ""} ใน ${Math.round(r.ms / 1000)} วินาที`),
  });
  g.__mdwWarm();
}
