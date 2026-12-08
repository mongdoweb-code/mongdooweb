-- เมนูซ้ายหลังบ้าน: รูปแบบที่เลือกในตั้งค่าร้าน + เมนู "ใช้บ่อย" ต่อผู้ใช้ (แบบ C)
-- AlterTable
ALTER TABLE "Admin" ADD COLUMN     "navPins" JSONB;

-- AlterTable
ALTER TABLE "ShopSetting" ADD COLUMN     "adminNavStyle" TEXT NOT NULL DEFAULT 'classic';
