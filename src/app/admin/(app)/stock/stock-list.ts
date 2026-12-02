// รายการสต็อก (/admin/stock): แท็บ + การเรียง — ใช้ร่วมกันระหว่างหน้า และไฟล์ส่งออก CSV
import type { Prisma } from "../../../../../generated/prisma/client";

export const STOCK_TABS = { all: "นับสต็อก", low: "ใกล้หมด", out: "หมด", untracked: "ยังไม่นับสต็อก", moves: "ประวัติการเคลื่อนไหว" } as const;
export type StockTab = keyof typeof STOCK_TABS;
export const STOCK_SORTS = { name: "ชื่อสินค้า", sku: "รหัสสินค้า", category: "หมวด", price: "ราคา", stock: "คงเหลือ", updated: "อัปเดตล่าสุด" } as const;
export type StockSort = keyof typeof STOCK_SORTS;

/** เงื่อนไขของแท็บ (ไม่รวมสินค้าบริการ เช่น ค่าส่ง) — ใกล้หมด = เปิดขาย + คงเหลือ 1..T · หมด = คงเหลือ ≤ 0 */
export function stockTabWhere(tab: StockTab, T: number): Prisma.ProductWhereInput {
  const base: Prisma.ProductWhereInput = { isService: false };
  if (tab === "untracked") return { ...base, trackStock: false };
  if (tab === "low") return { ...base, trackStock: true, isActive: true, stock: { gt: 0, lte: T } };
  if (tab === "out") return { ...base, trackStock: true, stock: { lte: 0 } };
  return { ...base, trackStock: true };
}

export function stockOrderBy(k: StockSort, desc: boolean): Prisma.ProductOrderByWithRelationInput[] {
  const d = desc ? "desc" : "asc";
  if (k === "sku") return [{ sku: d }];
  if (k === "category") return [{ category: { sortOrder: d } }, { name: "asc" }];
  if (k === "price") return [{ priceSatang: d }, { name: "asc" }];
  if (k === "stock") return [{ stock: d }, { name: "asc" }];
  if (k === "updated") return [{ updatedAt: d }];
  return [{ name: d }];
}
