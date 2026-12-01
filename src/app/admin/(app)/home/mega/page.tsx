// /admin/home/mega — กล่องแนะนำด้านขวาของเมนูหมวดสินค้า (Mega menu): ตัวช่วยเลือกไฟ + สินค้าแนะนำ (อัตโนมัติ/เลือกเอง) + ตัวอย่างสด
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { parseMegaPromo } from "@/lib/mega-promo";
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
  return (
    <main className="main" id="page-mega">
      <div className="page-head">
        <div>
          <p><Link className="link back-btn" href="/admin/home">← หน้าแรกและความน่าเชื่อถือ</Link></p>
          <h1>เมนูหมวดสินค้า (กล่องแนะนำ)</h1>
          <p>กล่องด้านขวาเมื่อชี้เมาส์ที่ “หมวดสินค้า” บนหน้าร้าน — แก้ข้อความกล่องตัวช่วยเลือกไฟ และเลือกสินค้าแนะนำเองหรือให้ระบบเลือกอัตโนมัติ</p>
        </div>
        <div className="head-actions"><a className="btn btn-outline" href="/" target="_blank" rel="noopener">ดูหน้าร้าน</a></div>
      </div>
      <MegaEditor initial={parseMegaPromo(raw)} custom={custom} products={products} action={saveMegaPromo} />
    </main>
  );
}
