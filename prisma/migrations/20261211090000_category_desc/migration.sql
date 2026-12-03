-- คำอธิบายหมวด (HTML จากตัวแก้ไขข้อความ) แสดง/ซ่อนบนหน้าหมวดของหน้าร้าน
ALTER TABLE "Category" ADD COLUMN "descOn" BOOLEAN NOT NULL DEFAULT true;
