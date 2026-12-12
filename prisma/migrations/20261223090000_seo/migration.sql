-- SEO และการแชร์ลิงก์ (แก้ที่ /admin/settings/seo) — {} = ข้อความเดิม
ALTER TABLE "ShopSetting" ADD COLUMN "seo" JSONB NOT NULL DEFAULT '{}';
