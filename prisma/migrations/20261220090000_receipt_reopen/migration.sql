-- ใบเสร็จ: ยกเลิกเพื่อกลับไปแก้ไข โดยใช้เลขที่เดิม
ALTER TYPE "DocEventType" ADD VALUE 'REOPENED';
ALTER TABLE "SalesDocument" ADD COLUMN "editingAt" TIMESTAMP(3),
ADD COLUMN "editReason" TEXT,
ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SalesDocumentEvent" ADD COLUMN "snapshot" JSONB;
