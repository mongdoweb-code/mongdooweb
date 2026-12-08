-- ใบแจ้งหนี้: แสดง/ซ่อน เงื่อนไขการชำระเงิน และกล่องช่องทางชำระเงิน (QR + บัญชีธนาคาร) ต่อเอกสาร
ALTER TABLE "SalesDocument" ADD COLUMN     "showTerms" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "showPayBox" BOOLEAN NOT NULL DEFAULT true;
