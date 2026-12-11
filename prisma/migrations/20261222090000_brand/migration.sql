-- โลโก้และชื่อร้านบนหน้าร้าน (แก้ที่ /admin/home/brand) — {} = หน้าตาเดิม
ALTER TABLE "ShopSetting" ADD COLUMN "brand" JSONB NOT NULL DEFAULT '{}';
