// /admin/home/footer — ท้ายเว็บ (Footer): ข้อความ หมวด ช่องทางชำระเงิน ลิงก์ช่วยเหลือ แถวติดต่อ กล่อง LINE นโยบายย่อ แถบล่าง + ตัวอย่างสด
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { parseFooter } from "@/lib/footer";
import { formatPhone } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { saveFooter } from "../actions";
import { FooterEditor } from "./FooterEditor";
import "./footer.css";

export const instant = false;

export default async function FooterPage() {
  await requireAdmin();
  const [s, cats] = await Promise.all([
    prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { footer: true, lineId: true, phone: true, email: true, businessHours: true, addressText: true, taxId: true, website: true } }),
    prisma.category.findMany({ where: { isActive: true }, select: { slug: true, nameTh: true, showOnHome: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const raw = s?.footer;
  const custom = !!raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length > 0;
  const site = (s?.website ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "") || "มองดูเว็บ.com";
  return (
    <main className="main" id="page-footer">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/home">← หน้าแรกและความน่าเชื่อถือ</Link></p>
          <h1>ท้ายเว็บ (Footer)</h1>
          <p>แก้ข้อความ เลือกหมวดยอดนิยม ช่องทางชำระเงิน ลิงก์ช่วยเหลือ แถวติดต่อ กล่อง LINE นโยบายฉบับย่อ และแถบล่างสุด — ข้อมูลติดต่อ (เบอร์/LINE/ที่อยู่) แก้ที่ตั้งค่าร้าน</p>
        </div>
        <div className="head-actions"><a className="btn btn-outline" href="/#contact" target="_blank" rel="noopener">ดูหน้าร้าน</a></div>
      </div>
      <FooterEditor
        initial={parseFooter(raw)} custom={custom} action={saveFooter} year={new Date().getFullYear()}
        cats={cats.map((c) => ({ slug: c.slug, name: c.nameTh, home: c.showOnHome }))}
        contact={{
          line: s?.lineId ?? "", phone: s?.phone ? formatPhone(s.phone) : "", email: s?.email ?? "", hours: s?.businessHours ?? "", address: s?.addressText ?? "", taxId: s?.taxId ?? "",
          hasQr: !!s?.lineId, site,
        }}
      />
    </main>
  );
}
