-- ขนส่ง + ลิงก์ติดตามพัสดุที่แก้ได้จากหลังบ้าน และผลตรวจลิงก์อัตโนมัติ ({} = รายการเริ่มต้น / ยังไม่เคยตรวจ)
ALTER TABLE "ShopSetting" ADD COLUMN "carriers" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "ShopSetting" ADD COLUMN "carrierHealth" JSONB NOT NULL DEFAULT '{}';
