// GET /admin/orders/pulse — "ลายนิ้วมือ" ของคำสั่งซื้อ (จำนวน + เวลาแก้ไขล่าสุด) ให้หน้าคำสั่งซื้อเช็กทุก 30 วินาที
// หน้าคำสั่งซื้อจะ router.refresh() เฉพาะเมื่อค่านี้เปลี่ยน (เดิมรีเฟรชทั้งหน้าทุก 30 วินาที = ดึงฐานข้อมูลหนักตลอดเวลา)
import { routeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const admin = await routeAdmin();
  if (admin instanceof Response) return admin;
  const [agg, pending, slip] = await Promise.all([
    prisma.order.aggregate({ _count: { _all: true }, _max: { updatedAt: true } }),
    prisma.order.count({ where: { status: "PENDING_VERIFICATION" } }),
    prisma.paymentSlip.aggregate({ _max: { uploadedAt: true } }),
  ]);
  const key = [agg._count._all, agg._max.updatedAt?.getTime() ?? 0, slip._max.uploadedAt?.getTime() ?? 0].join("-");
  return Response.json({ key, pending }, { headers: { "Cache-Control": "no-store" } });
}
