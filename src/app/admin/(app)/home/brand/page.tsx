// /admin/home/brand — โลโก้และชื่อร้านบนหน้าร้าน (หัวเว็บ · เมนูมือถือ · ท้ายเว็บ · หน้าชำระเงิน · หลังบ้าน)
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { parseBrand } from "@/lib/brand";
import { prisma } from "@/lib/prisma";
import { BrandEditor } from "./BrandEditor";
import "@/components/brand-logo/brand-logo.css";
import "./brand.css";

export const instant = false;

export default async function BrandAdminPage() {
  await requireAdmin();
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { brand: true } });
  const raw = s?.brand;
  const custom = !!raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length > 0;
  return (
    <main className="main" id="page-brand">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/home">← หน้าแรกและความน่าเชื่อถือ</Link></p>
          <h1>โลโก้และชื่อร้าน</h1>
          <p>เปลี่ยนชื่อร้าน บรรทัดเล็กใต้ชื่อ และอัปโหลดโลโก้ของร้าน — ดูผลได้ทันทีในตัวอย่างด้านขวา</p>
        </div>
        <div className="head-actions">
          <a className="btn btn-outline" href="/" target="_blank" rel="noopener">ดูหน้าร้าน</a>
        </div>
      </div>
      <BrandEditor init={parseBrand(raw)} custom={custom} />
    </main>
  );
}
