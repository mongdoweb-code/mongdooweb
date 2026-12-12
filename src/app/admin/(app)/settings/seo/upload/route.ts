// POST /admin/settings/seo/upload — อัปโหลดรูปตอนแชร์ลิงก์ (Facebook/LINE/X) ทันทีที่เลือก · ตัดเป็น 1200×630 (สัดส่วนที่ทุกแอปแสดงเต็ม)
// เก็บที่ seo/YYYY/MM/*.webp · คืน { key, url } — บันทึกจริงเมื่อกด "บันทึก" (เจ้าของร้านเท่านั้น)
import sharp from "sharp";
import { routeAdmin } from "@/lib/auth";
import { IMAGE_MAX_BYTES, MediaError, saveImage } from "@/lib/media";

const err = (msg: string, status = 400) => Response.json({ error: msg }, { status });

export async function POST(req: Request) {
  const admin = await routeAdmin();
  if (admin instanceof Response) return admin;
  if (admin.role !== "OWNER") return err("เฉพาะเจ้าของร้าน", 403);
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return err("ไม่อนุญาต", 403);
  let f: FormData;
  try {
    f = await req.formData();
  } catch {
    return err("อ่านไฟล์ไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป");
  }
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return err("ไม่พบไฟล์");
  if (file.size > IMAGE_MAX_BYTES) return err("ไฟล์รูปใหญ่เกิน 10 MB");
  try {
    const src = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(src).metadata().catch(() => null);
    if (!meta?.width || !meta.height) return err("รองรับเฉพาะไฟล์ภาพ JPG, PNG หรือ WEBP");
    // ตัดกลางภาพ (เน้นส่วนที่เด่น) เป็น 1200×630 แล้วเก็บแบบไม่ย่อซ้ำ
    const cropped = await sharp(src, { failOn: "error" }).rotate().resize(1200, 630, { fit: "cover", position: sharp.strategy.attention }).png().toBuffer();
    const key = await saveImage(cropped, "seo", { full: 1200, thumb: 600, variants: false });
    return Response.json({ key, url: `/media/${key}`, small: meta.width < 600 || meta.height < 315 });
  } catch (e) {
    if (e instanceof MediaError) return err(e.message);
    console.error("seo upload", e);
    return err("อัปโหลดไม่สำเร็จ ลองใหม่อีกครั้ง", 500);
  }
}
