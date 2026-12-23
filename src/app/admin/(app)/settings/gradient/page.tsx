// /admin/settings/gradient — สีไล่ระดับ (Gradient) หัวข้อ + ปุ่มหน้าร้าน (เจ้าของร้านเท่านั้น): ชุดสีสำเร็จรูป · สีเอง 2–4 สี · มุม · เลือกส่วนที่ใช้ · ตัวอย่างสด กลางวัน/กลางคืน
import Link from "@/app/admin/_components/AdminLink";
import { requireOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseGradient } from "@/lib/gradient";
import { GradientEditor } from "./GradientEditor";

export default async function GradientSettingsPage() {
  await requireOwner();
  const row = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { gradient: true } });
  return (
    <main className="main">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/settings">← ตั้งค่าร้าน</Link></p>
          <h1>สีไล่ระดับ (Gradient)</h1>
          <p>หัวข้อและปุ่มหลักของหน้าร้านแบบไล่สี · ธีมกลางวันปรับสีหัวข้อให้อ่านง่ายบนพื้นขาวอัตโนมัติ · ปิดได้ทุกเมื่อ (กลับเป็นหน้าตาเดิม)</p>
        </div>
      </div>
      <GradientEditor init={parseGradient(row?.gradient)} />
    </main>
  );
}
