// /admin/settings/carriers — ขนส่ง + ลิงก์ติดตามพัสดุ (เจ้าของร้านเท่านั้น)
// แก้ชื่อ/ลิงก์/ชื่อเรียกอื่น/เปิด-ปิด/สี · ทดสอบลิงก์ด้วยเลขตัวอย่าง · ระบบตรวจลิงก์อัตโนมัติวันละครั้ง (งานประจำวัน) แจ้งเตือนเมื่อเสีย/ย้ายเว็บ + เสนอลิงก์ใหม่
import Link from "@/app/admin/_components/AdminLink";
import { requireOwner } from "@/lib/auth";
import { CARRIER_PRESETS, parseCarriers, parseHealth } from "@/lib/carriers";
import { prisma } from "@/lib/prisma";
import { checkCarriersNow, saveCarriers } from "./actions";
import { CarrierEditor } from "./CarrierEditor";
import "./carriers.css";

export default async function CarrierSettingsPage() {
  await requireOwner();
  const [row, used] = await Promise.all([
    prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { carriers: true, carrierHealth: true } }),
    prisma.order.groupBy({ by: ["carrier"], where: { carrier: { not: null }, trackingNo: { not: null } }, _count: { _all: true } }),
  ]);
  const custom = !!row?.carriers && typeof row.carriers === "object" && Array.isArray((row.carriers as { list?: unknown }).list);
  return (
    <main className="main">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/settings">← ตั้งค่าร้าน</Link></p>
          <h1>ขนส่ง &amp; ลิงก์ติดตามพัสดุ</h1>
          <p>เลขพัสดุในคำสั่งซื้อ (หลังบ้าน · หน้าติดตามของลูกค้า · อีเมล · ใบสั่งซื้อ) กดแล้วไปหน้าติดตามของขนส่งตามลิงก์ที่ตั้งไว้ที่นี่ · ระบบตรวจลิงก์ให้อัตโนมัติทุกวัน ถ้าเสียหรือขนส่งย้ายเว็บจะแจ้งเตือนพร้อมลิงก์ใหม่ที่แนะนำ</p>
        </div>
      </div>
      <CarrierEditor
        initial={parseCarriers(row?.carriers).list}
        health={parseHealth(row?.carrierHealth)}
        presets={CARRIER_PRESETS}
        custom={custom}
        usage={Object.fromEntries(used.map((u) => [u.carrier ?? "", u._count._all]))}
        save={saveCarriers}
        check={checkCarriersNow}
      />
    </main>
  );
}
