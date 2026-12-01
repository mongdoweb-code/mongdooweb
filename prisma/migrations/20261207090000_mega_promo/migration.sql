-- กล่องแนะนำในเมนูหมวดสินค้า ({} = แบบเดิม)
ALTER TABLE "ShopSetting" ADD COLUMN "megaPromo" JSONB NOT NULL DEFAULT '{}';
