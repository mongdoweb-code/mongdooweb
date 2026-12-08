// เจ้าของร้านเลือกเมนูซ้ายแบบ C (2026-12-08) — ตั้งให้ครั้งเดียวตอน deploy บน Railway
// ทำเฉพาะเมื่อยังไม่เคยมีใครเปลี่ยนรูปแบบเมนูในตั้งค่าร้าน (ดูจากบันทึกการใช้งาน) → เปลี่ยนกลับเองภายหลังได้ ไม่ถูกทับ · รันซ้ำได้
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const MARK = "รูปแบบเมนูหลังบ้าน";

async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const done = await prisma.adminLog.count({ where: { type: "SETTINGS", note: { contains: MARK } } });
    if (done) return console.log("เคยตั้งรูปแบบเมนูแล้ว — ข้าม");
    const r = await prisma.shopSetting.updateMany({ where: { id: "shop" }, data: { adminNavStyle: "pinned" } });
    if (!r.count) return console.log("ยังไม่มีตั้งค่าร้าน — ข้าม");
    await prisma.adminLog.create({ data: { adminId: null, type: "SETTINGS", note: `เปลี่ยน${MARK}เป็น แบบ C (ใช้บ่อย + หน้ารวม) ตามที่เจ้าของร้านเลือก` } });
    console.log("ตั้งเมนูซ้ายเป็นแบบ C แล้ว");
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
