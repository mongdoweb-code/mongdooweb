// GET /api/brand-icon/<32|180|192|512>[?m=1] — favicon / ไอคอนแอปบนมือถือ ตามที่ตั้งใน หลังบ้าน → โลโก้และชื่อร้าน
// แบบ "ไอคอนเดิม" = ไฟล์ใน public/icons · แบบอื่น = สร้างด้วย sharp จากรูปโลโก้หลัก / รูปที่อัปโหลดแยก / สัญลักษณ์เดิม (สีตามที่ตั้ง)
// วางรูปกลางพื้น (สี/โปร่งใส) ตามรูปทรงและระยะขอบ · ?m=1 = maskable (Android ตัดขอบเอง → ขอบกว้างขึ้น พื้นทึบเสมอ)
// เก็บผลไว้ในหน่วยความจำ (คีย์ = ค่าตั้ง + ขนาด) · เบราว์เซอร์แคช 10 นาที (ลิงก์ในหน้ามี ?v= เปลี่ยนเมื่อแก้ค่า)
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { connection } from "next/server";
import sharp from "sharp";
import { BRAND_ICON_SIZES, favSource, parseBrand, type Brand } from "@/lib/brand";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";

const cache = new Map<string, Buffer>();
const DEFAULT_FILE: Record<number, string> = { 32: "default-32.png", 180: "default-180.png", 192: "icon-192.png", 512: "icon-512.png" };

const png = (buf: Buffer | Uint8Array) =>
  new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=600, stale-while-revalidate=86400" } });

function shapeMask(size: number, shape: Brand["favShape"]) {
  const r = shape === "circle" ? size / 2 : shape === "rounded" ? size * 0.22 : 0;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="#fff"/></svg>`);
}
const markSvg = (size: number, color: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 34 34"><rect width="34" height="34" fill="${color}"/><circle cx="17" cy="17" r="10" fill="#fff" fill-opacity=".35"/><circle cx="17" cy="17" r="6" fill="#fff"/></svg>`);

export async function GET(req: Request, ctx: { params: Promise<{ size: string }> }) {
  await connection();
  const size = Number((await ctx.params).size);
  if (!(BRAND_ICON_SIZES as readonly number[]).includes(size)) return new Response("not found", { status: 404 });
  const maskable = new URL(req.url, "http://x").searchParams.get("m") === "1";
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { brand: true } }).catch(() => null);
  const b = parseBrand(s?.brand);
  const src = favSource(b);
  if (!src) {
    const file = maskable && size === 512 ? "maskable-512.png" : DEFAULT_FILE[size];
    return png(await readFile(join(process.cwd(), "public", "icons", file)));
  }
  const id = JSON.stringify([src, b.favBg, b.favShape, b.favPad, size, maskable]);
  const hit = cache.get(id);
  if (hit) return png(hit);
  try {
    // maskable: Android ตัดเป็นวงกลม/มุมมนเองและเผื่อขอบ ~10% → ขอบอย่างน้อย 18% และพื้นทึบ (ไม่ตั้งสี = ขาว)
    const padPct = maskable ? Math.max(18, b.favPad) : src.kind === "mark" && !b.favBg ? 0 : b.favPad;
    const inner = Math.max(8, Math.round(size * (1 - (2 * padPct) / 100)));
    let art: Buffer;
    if (src.kind === "mark") art = await sharp(markSvg(inner, src.color)).png().toBuffer();
    else {
      const raw = await storage().get(src.key);
      if (!raw) throw new Error("missing image");
      art = await sharp(raw).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    }
    const bg = b.favBg || (maskable ? "#FFFFFF" : null);
    const base = sharp({ create: { width: size, height: size, channels: 4, background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 } } });
    let out = await base.composite([{ input: art, gravity: "center" }]).png().toBuffer();
    // รูปทรงตัดเฉพาะเมื่อมีสีพื้น (พื้นโปร่งใสไม่ต้องตัด) และไม่ใช่ maskable
    if (b.favBg && !maskable && b.favShape !== "square") out = await sharp(out).composite([{ input: shapeMask(size, b.favShape), blend: "dest-in" }]).png().toBuffer();
    if (cache.size > 40) cache.clear();
    cache.set(id, out);
    return png(out);
  } catch (e) {
    console.error("brand-icon", e);
    return png(await readFile(join(process.cwd(), "public", "icons", DEFAULT_FILE[size])));
  }
}
