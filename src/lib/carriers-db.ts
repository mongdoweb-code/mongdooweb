// อ่านรายการขนส่งจากฐานข้อมูล (ShopSetting.carriers) + ลิงก์ติดตามพัสดุ — ใช้ฝั่ง server
import "server-only";
import { carrierTrackUrl, parseCarriers, type Carrier } from "@/lib/carriers";
import { prisma } from "@/lib/prisma";

export async function getCarriers(): Promise<Carrier[]> {
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { carriers: true } });
  return parseCarriers(s?.carriers).list;
}

/** ลิงก์ติดตามพัสดุ (null = ไม่รู้จักขนส่ง/เลขผิดรูปแบบ) */
export async function trackUrlOf(carrier: string | null | undefined, trackingNo: string | null | undefined, list?: Carrier[]) {
  if (!carrier || !trackingNo) return null;
  return carrierTrackUrl(list ?? (await getCarriers()), carrier, trackingNo);
}
