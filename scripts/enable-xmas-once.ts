// เจ้าของร้านสั่งเปิดไฮไลท์คริสต์มาสบนเว็บจริง (2026-12-22) — ตั้งให้ครั้งเดียวตอน deploy บน Railway
// ทำเฉพาะเมื่อยังไม่เคยมีใครบันทึกหน้าไฮไลท์เทศกาล (ดูจากบันทึกการใช้งาน) → ปิด/แก้เองภายหลังได้ ไม่ถูกทับ · รันซ้ำได้
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { compactFestivals, parseFestivals } from "../src/lib/festival";

const MARK = "ไฮไลท์เทศกาล";

async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const done = await prisma.adminLog.count({ where: { type: "HOME", note: { contains: MARK } } });
    if (done) return console.log("เคยตั้งไฮไลท์เทศกาลแล้ว — ข้าม");
    const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { festivals: true } });
    if (!s) return console.log("ยังไม่มีตั้งค่าร้าน — ข้าม");
    const now = Date.now();
    const cfg = parseFestivals(s.festivals, now);
    const x = cfg.list.find((f) => f.key === "xmas")!;
    x.on = true;
    // ร้านยังไม่มีคูปองคริสต์มาส → ไม่โฆษณาส่วนลด (ข้อความอวยพร + ชวนดูสินค้า) · ตั้งส่วนลด/โค้ดเองได้ที่หลังบ้าน
    if (!x.code) Object.assign(x, { pill: "Merry Christmas", title: "Merry Christmas", sub: "ไฟประดับ ไฟเส้น ไฟสวน แต่งบ้านรับเทศกาลแห่งความสุข", big: "", cta: "เลือกไฟประดับ" });
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { festivals: compactFestivals(cfg, now) as object } });
    await prisma.adminLog.create({ data: { adminId: null, type: "HOME", note: `${MARK}: เปิดคริสต์มาส ${x.start.replace("T", " ")}–${x.end.replace("T", " ")} ตามที่เจ้าของร้านสั่ง` } });
    console.log(`เปิดคริสต์มาสแล้ว ${x.start} – ${x.end}`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
