-- ซื้อคู่กัน: ตั้งค่าทั้งร้าน + ต่อสินค้า + บันทึกการใส่ตะกร้าจากคู่แนะนำ
-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "pairs" JSONB;

-- AlterTable
ALTER TABLE "ShopSetting" ADD COLUMN     "pairs" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "PairEvent" (
    "id" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "pair" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "bundle" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PairEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PairEvent_createdAt_idx" ON "PairEvent"("createdAt");

-- CreateIndex
CREATE INDEX "PairEvent_product_idx" ON "PairEvent"("product");

