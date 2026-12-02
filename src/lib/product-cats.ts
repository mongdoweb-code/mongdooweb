// สินค้าหนึ่งรายการอยู่ได้หลายหมวด: หมวดหลัก (Product.categoryId) + หมวดเพิ่มเติม (Product.extraCats)
// หมวดหลัก = ลิงก์/เบรดครัมบ์/สเปก/รายงานยอดขายตามหมวด (ไม่นับซ้ำ) · หมวดเพิ่มเติม = แสดงในหน้าหมวด/เมนู/ตัวกรอง/คูปอง/ลดทั้งหมวด/ข้อความแจ้งเตือน
export const EXTRA_CATS_MAX = 10;

/** สินค้า (แบบ CATALOG หน้าร้าน) อยู่ในหมวด slug นี้ไหม */
export const inCategory = (p: { catId: string; cats?: string[] }, slug: string) => p.catId === slug || !!p.cats?.includes(slug);

/** ทุกหมวดของสินค้า (หลักก่อน ไม่ซ้ำ) — ใช้กับ id หรือ slug */
export const allCategoryIds = (primary: string, extras: readonly string[] = []) => [primary, ...extras.filter((x) => x && x !== primary)].filter((x, i, a) => a.indexOf(x) === i);

/** เงื่อนไข Prisma: สินค้าที่อยู่ในหมวด id (หลักหรือเพิ่มเติม) */
export const productInCategory = (categoryId: string) => ({ OR: [{ categoryId }, { extraCats: { some: { id: categoryId } } }] });

/** อ่านรายการหมวดเพิ่มเติมจากฟอร์ม (JSON array ของ id) — ตัดหมวดหลัก/ซ้ำ/เกินจำนวน */
export function parseExtraCats(raw: unknown, primary: string): string[] {
  let v: unknown = raw;
  if (typeof raw === "string") {
    try { v = JSON.parse(raw); } catch { v = raw.split(","); }
  }
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((x) => String(x).trim()).filter((x) => /^[\w-]{1,40}$/.test(x) && x !== primary))].slice(0, EXTRA_CATS_MAX);
}
