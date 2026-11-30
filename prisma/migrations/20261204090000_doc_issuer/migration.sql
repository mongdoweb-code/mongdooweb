-- ผู้ออกเอกสารต่อเอกสาร (null = ข้อมูลร้าน) + รายชื่อผู้ออกที่บันทึกไว้
ALTER TABLE "SalesDocument" ADD COLUMN "issuer" JSONB;
ALTER TABLE "ShopSetting" ADD COLUMN "docIssuers" JSONB NOT NULL DEFAULT '[]';
