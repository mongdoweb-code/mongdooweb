// /admin/home/mega — เมนูหมวดสินค้า (Mega menu): หัวคอลัมน์ + แถบล่าง + กล่องแนะนำด้านขวา: ตัวช่วยเลือกไฟ + สินค้าแนะนำ (อัตโนมัติ/เลือกเอง) + ตัวอย่างสด
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { MEGA_GROUP_KEYS, parseMegaPromo, type MegaGroupKey } from "@/lib/mega-promo";
import { prisma } from "@/lib/prisma";
import { getShopData } from "@/lib/storefront";
import { saveMegaPromo } from "../actions";
import { MegaEditor, type MegaProduct } from "./MegaEditor";
import "./mega.css";

export const instant = false;

export default async function MegaPromoPage() {
  await requireAdmin();
  const [s, data] = await Promise.all([prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { megaPromo: true } }), getShopData()]);
  const raw = s?.megaPromo;
  const custom = !!raw && typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length > 0;
  // ลำดับเดียวกับหน้าร้าน (ปักหมุด/ลำดับที่จัดไว้) — ใช้ทั้งค้นหาสินค้าและคำนวณ "อัตโนมัติ" ในตัวอย่าง
  const products: MegaProduct[] = data.catalog.map((p) => ({
    id: p.id, name: p.name, sku: p.sku ?? "", price: p.price, img: p.img ?? "", inStock: p.inStock !== false,
    ...(p.best ? { best: true } : {}), ...(p.badge ? { badge: p.badge } : {}),
  }));
  // หมวดที่อยู่ในเมนู (เหมือนหน้าร้าน) — นับต่อกลุ่มให้เห็นว่าแต่ละคอลัมน์มีกี่หมวด
  const menuCats = data.categories.filter((c) => c.visible);
  const groupCounts = Object.fromEntries(MEGA_GROUP_KEYS.map((k) => [k, menuCats.filter((c) => c.group === k).length])) as Record<MegaGroupKey, number>;
  return (
    <main className="main" id="page-mega">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/home">← หน้าแรกและความน่าเชื่อถือ</Link></p>
          <h1>เมนูหมวดสินค้า</h1>
          <p>เมนูที่เปิดเมื่อชี้เมาส์ที่ “หมวดสินค้า” บนหน้าร้าน — แก้หัวคอลัมน์ แถบล่าง ข้อความกล่องตัวช่วยเลือกไฟ และเลือกสินค้าแนะนำเองหรือให้ระบบเลือกอัตโนมัติ</p>
        </div>
        <div className="head-actions"><a className="btn btn-outline" href="/" target="_blank" rel="noopener">ดูหน้าร้าน</a></div>
      </div>
      <MegaEditor initial={parseMegaPromo(raw)} custom={custom} products={products} catCount={menuCats.length} groupCounts={groupCounts} action={saveMegaPromo} />
    </main>
  );
}
