// ลิงก์จากรายการสินค้าในคำสั่งซื้อ → หน้าสินค้าหน้าร้าน (เฉพาะสินค้าที่ยังเปิดขายและหมวดเปิดอยู่ · ค่าบริการ/สินค้าที่ลบแล้ว = ไม่มีลิงก์)
export type ItemProductRef = { slug: string; isActive: boolean; isService: boolean; category: { isActive: boolean } | null } | null | undefined;
export function shopProductHref(p: ItemProductRef): string | null {
  if (!p || p.isService || !p.isActive || p.category?.isActive === false) return null;
  return `/product/${p.slug}`;
}
