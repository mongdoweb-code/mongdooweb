// /admin/settings/seo — SEO และการแชร์ลิงก์ (เจ้าของร้านเท่านั้น): หัวข้อ/คำอธิบายหน้าแรกบน Google · การ์ดตอนแชร์ใน Facebook/LINE (หัวข้อ คำอธิบาย รูป 1200×630)
// · ชื่อเว็บ · หัวข้อ/คำอธิบายสำรองของทุกหน้า · รหัสยืนยัน Google Search Console / Bing Webmaster — ตัวอย่างสดแบบ Google และแบบการ์ดแชร์
import Link from "@/app/admin/_components/AdminLink";
import { requireOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseSeo } from "@/lib/seo-settings";
import { SeoEditor } from "./SeoEditor";
import "./seo.css";

export const instant = false;

export default async function SeoSettingsPage() {
  await requireOwner();
  const row = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { seo: true } });
  const site = (process.env.SITE_URL ?? "https://www.mongdooweb.com").replace(/\/+$/, "");
  return (
    <main className="main" id="page-seo">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/settings?tab=front">← ตั้งค่าร้าน</Link></p>
          <h1>SEO และการแชร์ลิงก์</h1>
          <p>ข้อความที่ลูกค้าเห็นบน Google และการ์ดตอนแชร์ลิงก์ร้านใน LINE / Facebook — ดูตัวอย่างได้ทันทีก่อนบันทึก</p>
        </div>
        <div className="head-actions">
          <a className="btn btn-outline" href="/" target="_blank" rel="noopener">ดูหน้าร้าน</a>
        </div>
      </div>
      <SeoEditor init={parseSeo(row?.seo)} site={site} />
    </main>
  );
}
