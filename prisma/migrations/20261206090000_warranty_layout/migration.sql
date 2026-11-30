-- หน้ารับประกันแบบ A ({} = ค่าเริ่มต้น)
ALTER TABLE "ShopSetting" ADD COLUMN "warrantyLayout" JSONB NOT NULL DEFAULT '{}';
