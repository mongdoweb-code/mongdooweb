-- เปิด/ปิดรีวิวหน้าร้าน (ค่าเริ่มต้น = ปิด)
ALTER TABLE "ShopSetting" ADD COLUMN "reviewsOn" BOOLEAN NOT NULL DEFAULT false;
