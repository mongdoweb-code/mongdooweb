// หมวดสินค้าทั้งหมด (/categories): ทุกหมวดที่มีสินค้า จัดกลุ่มแบบเมนูหมวดสินค้า (งานน้ำ · สวนและภายนอก · อาคารและภายใน · อุปกรณ์และตกแต่ง)
// ลิงก์จาก: เมนู "หมวดสินค้า" (คลิก) · "หมวดสินค้าทั้งหมด" ในส่วนหมวดหมู่ยอดนิยมหน้าแรก · ท้ายเมนูเลื่อนลง
import { inCategory } from "@/lib/product-cats";
import type { Metadata } from "next";
import { getShopData } from "@/lib/storefront";
import { getStorefrontExtras } from "@/lib/shop-public";
import { MEGA_GROUP_KEYS } from "@/lib/mega-promo";
import { PageHead } from "../_components/PageHead";

export const metadata: Metadata = {
  title: "หมวดสินค้าทั้งหมด — มองดูเว็บ",
  description: "รวมทุกหมวดไฟ LED ของร้านมองดูเว็บ: ไฟสระว่ายน้ำ ไฟใต้น้ำ ไฟส่องน้ำพุ ไฟฝังพื้น ไฟส่องต้นไม้ ไฟส่องตึก ไฟเวที หม้อแปลง และอุปกรณ์ เลือกหมวดเพื่อดูสินค้า",
  alternates: { canonical: "/categories" },
};


export default async function CategoriesPage() {
  const [{ categories, catalog }, { mega }] = await Promise.all([getShopData(), getStorefrontExtras()]);
  // ชื่อกลุ่ม = หัวคอลัมน์เมนูหมวดสินค้า (ตั้งได้ที่หลังบ้าน)
  const GROUPS: [string, string][] = MEGA_GROUP_KEYS.map((k) => [k, mega.groups[k]]);
  const cats = categories
    .map((c) => {
      const items = catalog.filter((p) => inCategory(p, c.slug));
      return { ...c, n: items.length, pic: c.img ?? items.find((p) => p.img)?.img ?? null };
    })
    .filter((c) => c.n > 0)
    .sort((a, b) => Number(b.visible) - Number(a.visible) || a.order - b.order);
  const known = new Set(GROUPS.map(([g]) => g));
  const groups = [...GROUPS, ["other", "หมวดอื่น ๆ"] as [string, string]]
    .map(([g, label]) => ({ g, label, list: cats.filter((c) => (g === "other" ? !known.has(c.group) : c.group === g)) }))
    .filter((x) => x.list.length);
  const total = cats.reduce((a, c) => a + c.n, 0);
  return (
    <main id="main" tabIndex={-1}>
      <PageHead crumbs={[{ label: "หมวดสินค้าทั้งหมด" }]} eyebrow="หมวดหมู่สินค้า" title="หมวดสินค้าทั้งหมด" sub={`${cats.length} หมวด · ${total.toLocaleString("th-TH")} สินค้า · เลือกหมวดเพื่อดูสินค้าในหมวดนั้น`} />
      <div className="container pg-body acat">
        <nav className="acat-jump" aria-label="ไปยังกลุ่มหมวด">
          {groups.map((x) => <a key={x.g} href={`#g-${x.g}`}>{x.label} <small>{x.list.length}</small></a>)}
          <a className="acat-all" href="/products">ดูสินค้าทั้งหมด →</a>
        </nav>
        {groups.map((x) => (
          <section key={x.g} id={`g-${x.g}`} className="acat-group" aria-labelledby={`gh-${x.g}`}>
            <h2 id={`gh-${x.g}`} className="acat-h">{x.label}</h2>
            <ul className="acat-grid">
              {x.list.map((c) => (
                <li key={c.slug}>
                  <a className="acat-card" href={`/category/${c.slug}`}>
                    <span className="acat-img">
                      {c.pic ? (
                        // eslint-disable-next-line @next/next/no-img-element -- รูปย่อ WebP จาก /media อยู่แล้ว
                        <img src={c.pic} alt="" loading="lazy" decoding="async" />
                      ) : c.iconSvg ? (
                        <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: c.iconSvg }} />
                      ) : null}
                    </span>
                    <span className="acat-tx">
                      <b>{c.th}</b>
                      {c.en && <small>{c.en}</small>}
                      <em>{c.n.toLocaleString("th-TH")} รายการ <span aria-hidden="true">→</span></em>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
