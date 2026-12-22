-- ไฮไลท์เทศกาล (แก้ที่ /admin/home/festivals) — {} = ทุกเทศกาลปิด
ALTER TABLE "ShopSetting" ADD COLUMN "festivals" JSONB NOT NULL DEFAULT '{}';
