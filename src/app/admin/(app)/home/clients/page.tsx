// /admin/home/clients — โลโก้ลูกค้าองค์กร: รายการ (ลำดับ ชื่อ ลิงก์ แสดง/ซ่อน เปลี่ยนรูป ลบ) + รูปแบบการแสดงผลบนหน้าแรก/หน้า /clients + ตัวอย่างสด
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { parseTrust } from "@/lib/home";
import { mediaUrl } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { ClientsEditor } from "./ClientsEditor";
import "./clients-admin.css";

export const instant = false;

export default async function ClientsAdminPage() {
  await requireAdmin();
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { trust: true } });
  const trust = parseTrust(s?.trust);
  const logos = trust.logos.map((l) => ({ key: l.key, url: mediaUrl(l.key)!, name: l.name, href: l.href ?? "", show: l.show }));
  return (
    <main className="main" id="page-clients">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/home">← หน้าแรกและความน่าเชื่อถือ</Link></p>
          <h1>โลโก้ลูกค้าองค์กร</h1>
          <p>เพิ่ม/เรียงลำดับ/ซ่อนโลโก้ลูกค้า และเลือกรูปแบบการแสดงบนหน้าแรก (เลื่อนอัตโนมัติหรือตาราง ขนาด กรอบ สี ความเร็ว) — ดูผลทันทีในตัวอย่างด้านล่าง</p>
        </div>
        <div className="head-actions">
          <a className="btn btn-outline" href="/#l10-trust-h" target="_blank" rel="noopener">ดูบนหน้าแรก</a>
          {trust.logoStyle.allPage && <a className="btn btn-outline" href="/clients" target="_blank" rel="noopener">หน้าลูกค้าของเรา</a>}
        </div>
      </div>
      <ClientsEditor init={logos} initStyle={trust.logoStyle} title={trust.title} />
    </main>
  );
}
