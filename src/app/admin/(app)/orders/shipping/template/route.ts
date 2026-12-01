// GET /admin/orders/shipping/template — CSV คำสั่งซื้อที่รอจัดส่ง (เติมขนส่ง/เลขพัสดุแล้วอัปโหลดกลับ)
import { TO_SHIP } from "@/lib/order-status";
import { routeAdmin } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { ymdBkk } from "@/lib/doc-calc";
import { formatPhone } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const admin = await routeAdmin();
  if (admin instanceof Response) return admin;
  const orders = await prisma.order.findMany({ where: { status: { in: TO_SHIP } }, orderBy: { paidAt: "asc" }, select: { orderNo: true, customerName: true, phone: true, province: true } });
  return csvResponse(`awaiting-shipment-${ymdBkk(new Date())}.csv`, [
    ["orderNo", "carrier", "trackingNo", "ชื่อผู้รับ (ไม่ต้องแก้)", "เบอร์โทร", "จังหวัด"],
    ...orders.map((o) => [o.orderNo, "", "", o.customerName, formatPhone(o.phone), o.province]),
  ]);
}
