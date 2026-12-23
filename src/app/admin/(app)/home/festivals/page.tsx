// /admin/home/festivals — ไฮไลท์เทศกาล (แบบ A การ์ตูนสนุก): ปฏิทินทั้งปี เปิด/ปิดเองตามวัน · ข้อความ โค้ด สี การ์ตูน เอฟเฟกต์ · ตัวอย่างสดจากหน้าร้านจริง
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { parseFestivals } from "@/lib/festival";
import { mediaUrl } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { saveFestivals } from "../actions";
import { FestivalEditor, type FestCoupon } from "./FestivalEditor";
import "./festival-admin.css";

export const instant = false;

/** เวลาตอนโหลดหน้า (หน้า dynamic อยู่แล้ว — instant = false) */
const clock = () => Date.now();
const bahtOf = (satang: number) => "฿" + (satang / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 });

export default async function FestivalsPage() {
  await requireAdmin();
  const now = clock();
  const [s, coupons, cats] = await Promise.all([
    prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { festivals: true } }),
    prisma.coupon.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { code: true, kind: true, value: true, minOrderSatang: true, isActive: true, endsAt: true } }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, nameTh: true } }),
  ]);
  const cfg = parseFestivals(s?.festivals, now);
  const list: FestCoupon[] = coupons.map((c) => ({
    code: c.code,
    label: `${c.kind === "PERCENT" ? `ลด ${c.value / 100}%` : `ลด ${bahtOf(c.value)}`}${c.minOrderSatang ? ` ขั้นต่ำ ${bahtOf(c.minOrderSatang)}` : ""}`,
    off: !c.isActive || (!!c.endsAt && c.endsAt.getTime() < now),
    endsAt: c.endsAt ? c.endsAt.getTime() : null,
  }));
  const imgs = Object.fromEntries(cfg.list.filter((f) => f.img).map((f) => [f.img, mediaUrl(f.img) ?? ""]));
  const links = [
    { href: "/products", label: "สินค้าทั้งหมด" },
    { href: "/products?sort=best", label: "สินค้าขายดี" },
    { href: "/categories", label: "หมวดสินค้าทั้งหมด" },
    ...cats.map((c) => ({ href: `/category/${c.slug}`, label: `หมวด: ${c.nameTh}` })),
  ];
  return (
    <main className="main" id="page-festivals">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/hub/front">← หน้าร้าน &amp; เนื้อหา</Link></p>
          <h1>ไฮไลท์เทศกาล</h1>
          <p>ตั้งโปรประจำเทศกาลไว้ล่วงหน้าทั้งปี — ถึงวันระบบแสดงเอง หมดเวลาซ่อนเอง · ป้ายบนเมนู แถบนับถอยหลัง แบนเนอร์หน้าแรก ป้ายบนสินค้า ป๊อปอัป และเอฟเฟกต์</p>
        </div>
        <div className="head-actions"><a className="btn btn-outline" href="/" target="_blank" rel="noopener">ดูหน้าร้าน</a></div>
      </div>
      <FestivalEditor initial={cfg} now={now} coupons={list} links={links} imgs={imgs} action={saveFestivals} />
    </main>
  );
}
