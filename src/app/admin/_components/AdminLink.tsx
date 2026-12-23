// ลิงก์หลังร้าน = next/link ที่ "ไม่โหลดหน้าล่วงหน้า" (prefetch={false}) เป็นค่าเริ่มต้น
// เหตุผล (2026-12-23): หน้าหลังร้านเป็นหน้า dynamic ทั้งหมด — prefetch อัตโนมัติทำให้ทุกครั้งที่เปลี่ยนหน้า
// เบราว์เซอร์ยิงคำขอเบื้องหลัง 10–20 หน้า (เมนูซ้าย + ลิงก์ในตาราง) แต่ละหน้าดึงฐานข้อมูล แย่งคิวกับหน้าที่กดจริง → กดเมนูแล้วค้าง
// ใช้ไฟล์นี้แทน next/link ในหลังร้านเสมอ (ส่ง prefetch เองได้ถ้าจำเป็นจริง)
import Link from "next/link";
import type { ComponentProps } from "react";

export default function AdminLink(props: ComponentProps<typeof Link>) {
  return <Link prefetch={false} {...props} />;
}
