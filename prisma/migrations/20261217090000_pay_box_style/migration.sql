-- กล่องช่องทางชำระเงินบนเอกสาร 3 แบบ (A กะทัดรัด · B บัญชีวางคู่กัน · C มินิมอล)
ALTER TABLE "ShopSetting" ADD COLUMN "payBoxStyle" TEXT NOT NULL DEFAULT 'A';
