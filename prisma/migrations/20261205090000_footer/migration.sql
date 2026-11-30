-- ท้ายเว็บที่ตั้งค่าได้จากหลังบ้าน ({} = หน้าตาเดิม)
ALTER TABLE "ShopSetting" ADD COLUMN "footer" JSONB NOT NULL DEFAULT '{}';
