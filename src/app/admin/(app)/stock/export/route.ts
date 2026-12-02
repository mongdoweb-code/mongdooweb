// GET /admin/stock/export?tab=&q=&cat= — ส่งออกสต็อกตามแท็บ/ตัวกรองเดียวกับหน้าสต็อก (ต้นทุนเฉพาะเจ้าของร้าน)
import type { NextRequest } from "next/server";
import { logAdmin } from "@/lib/admin-log";
import { routeAdmin } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { ymdBkk } from "@/lib/doc-calc";
import { prisma } from "@/lib/prisma";
import { productInCategory } from "@/lib/product-cats";
import { STOCK_REASONS } from "@/lib/stock";
import { STOCK_TABS, stockTabWhere, type StockTab } from "../stock-list";

const baht = (s: number | null) => (s == null ? "" : (s / 100).toFixed(2).replace(/\.00$/, ""));

export async function GET(req: NextRequest) {
  const admin = await routeAdmin();
  if (admin instanceof Response) return admin;
  const owner = admin.role === "OWNER";
  const sp = req.nextUrl.searchParams;
  const t = sp.get("tab") ?? "";
  const tab: StockTab = t in STOCK_TABS && t !== "moves" ? (t as StockTab) : "all";
  const q = (sp.get("q") ?? "").trim().slice(0, 80);
  const cat = (sp.get("cat") ?? "").slice(0, 40);
  const T = (await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { lowStockThreshold: true } }))?.lowStockThreshold ?? 5;
  const list = await prisma.product.findMany({
    where: {
      AND: [
        stockTabWhere(tab, T),
        q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { keywords: { contains: q, mode: "insensitive" } }] } : {},
        cat ? productInCategory(cat) : {},
      ],
    },
    orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
    select: {
      sku: true, name: true, stock: true, trackStock: true, isActive: true, priceSatang: true, costSatang: true, unit: true,
      category: { select: { nameTh: true } }, stockMoves: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true, reason: true, change: true } },
    },
  });
  const head = ["sku", "name", "category", "unit", "stock", "price", "stock_value", ...(owner ? ["cost", "cost_value"] : []), "status", "active", "last_move", "last_move_at"];
  const rows = list.map((p) => {
    const m = p.stockMoves[0];
    const st = p.trackStock ? Math.max(0, p.stock) : 0;
    return [
      p.sku, p.name, p.category.nameTh, p.unit, p.trackStock ? p.stock : "", baht(p.priceSatang), p.trackStock ? baht(st * p.priceSatang) : "",
      ...(owner ? [baht(p.costSatang), p.trackStock && p.costSatang ? baht(st * p.costSatang) : ""] : []),
      !p.trackStock ? "ไม่นับ" : p.stock <= 0 ? "หมด" : p.stock <= T ? "ใกล้หมด" : "มีของ", p.isActive ? 1 : 0,
      m ? `${STOCK_REASONS[m.reason as keyof typeof STOCK_REASONS] ?? m.reason} ${m.change > 0 ? "+" : ""}${m.change}` : "", m ? m.createdAt.toISOString() : "",
    ];
  });
  await logAdmin(admin.id, "ORDERS_EXPORT", `ส่งออกสต็อก CSV (${STOCK_TABS[tab]}) ${rows.length} รายการ`);
  return csvResponse(`stock-${tab}-${ymdBkk(new Date())}.csv`, [head, ...rows]);
}
