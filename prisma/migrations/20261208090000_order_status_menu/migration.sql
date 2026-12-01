-- สถานะคำสั่งซื้อเพิ่ม: กำลังดำเนินการ · พักไว้ · สำเร็จ + เวลา/เหตุผล + เวลาคืนเงิน
ALTER TYPE "OrderStatus" ADD VALUE 'PROCESSING' AFTER 'PAID';
ALTER TYPE "OrderStatus" ADD VALUE 'ON_HOLD' AFTER 'PROCESSING';
ALTER TYPE "OrderStatus" ADD VALUE 'DELIVERED' AFTER 'SHIPPED';
ALTER TYPE "OrderEventType" ADD VALUE 'STATUS';

ALTER TABLE "Order" ADD COLUMN "deliveredAt" TIMESTAMP(3),
ADD COLUMN "holdReason" TEXT,
ADD COLUMN "refundedAt" TIMESTAMP(3);

-- คำสั่งซื้อที่เคยคืนเงินแล้ว → ใส่เวลาคืนเงินจากประวัติ
UPDATE "Order" o SET "refundedAt" = e.at
FROM (SELECT "orderId", max("createdAt") AS at FROM "OrderEvent" WHERE type = 'REFUNDED' GROUP BY "orderId") e
WHERE e."orderId" = o.id AND o."refundedAt" IS NULL;
