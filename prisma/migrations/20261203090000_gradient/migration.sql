-- สีไล่ระดับ (Gradient) หัวข้อ/ปุ่มหน้าร้าน ({} = ปิด หน้าตาเดิม)
ALTER TABLE "ShopSetting" ADD COLUMN "gradient" JSONB NOT NULL DEFAULT '{}';
