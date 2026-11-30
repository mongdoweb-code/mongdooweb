// แผนผังเว็บไซต์สำหรับลูกค้า (/site-map): ทุกหมวด + สินค้าในหมวด · ผลงาน · บทความ · หน้าช่วยเหลือ/ข้อมูลร้าน
// ข้อมูลชุดเดียวกับ /sitemap.xml (src/lib/site-map.ts) · ลิงก์ภายในครบทุกหน้า ช่วยให้ Google เก็บหน้าได้ครบอีกทาง
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getStorefrontExtras } from "@/lib/shop-public";
import { STATIC_PAGES, siteMapCatalog, siteMapContent } from "@/lib/site-map";
import { PageHead } from "../_components/PageHead";

export const metadata: Metadata = {
  title: "แผนผังเว็บไซต์ — มองดูเว็บ",
  description: "รวมทุกหน้าของร้านมองดูเว็บ: หมวดสินค้าไฟ LED ทั้งหมด รายการสินค้า ผลงานติดตั้ง บทความ และหน้าช่วยเหลือ ในหน้าเดียว",
  alternates: { canonical: "/site-map" },
};

const GROUPS = [["shop", "ร้านค้า"], ["help", "ช่วยเหลือ"], ["about", "เกี่ยวกับร้าน"]] as const;

/** บทความที่ตั้งเวลา: แสดงเมื่อถึงเวลา (ตัดสินตอนเปิดหน้า) */
const published = <T extends { publishAt: string | null }>(list: T[], now = Date.now()) => list.filter((p) => !p.publishAt || new Date(p.publishAt).getTime() <= now);

async function Articles() {
  const content = await siteMapContent();
  await connection();
  const posts = published(content.posts);
  if (!content.projects.length && !posts.length) return null;
  return (
    <div className="smap-cols">
      {content.projects.length > 0 && (
        <section className="smap-box" aria-labelledby="smProjects">
          <h2 id="smProjects"><a href="/projects">ผลงานติดตั้ง</a> <small>{content.projects.length}</small></h2>
          <ul className="smap-list">{content.projects.map((p) => <li key={p.slug}><a href={`/projects/${p.slug}`}>{p.title}</a></li>)}</ul>
        </section>
      )}
      {posts.length > 0 && (
        <section className="smap-box" aria-labelledby="smBlog">
          <h2 id="smBlog"><a href="/blog">บทความ</a> <small>{posts.length}</small></h2>
          <ul className="smap-list">{posts.map((p) => <li key={p.slug}><a href={`/blog/${p.slug}`}>{p.title}</a></li>)}</ul>
        </section>
      )}
    </div>
  );
}

export default async function SiteMapPage() {
  const [catalog, extras] = await Promise.all([siteMapCatalog(), getStorefrontExtras()]);
  const cats = catalog.filter((c) => c.products.length);
  const total = cats.reduce((a, c) => a + c.products.length, 0);
  const pages = STATIC_PAGES.filter((p) => p.path !== "/faq" || extras.faq.length);
  return (
    <main id="main" tabIndex={-1}>
      <PageHead crumbs={[{ label: "แผนผังเว็บไซต์" }]} eyebrow="มองดูเว็บ" title="แผนผังเว็บไซต์" sub={`${cats.length} หมวด · ${total.toLocaleString("th-TH")} สินค้า · ทุกหน้าของร้านในที่เดียว`} />
      <div className="container pg-body smap">
        <nav className="smap-pages" aria-label="หน้าหลักของร้าน">
          {GROUPS.map(([g, label]) => (
            <section key={g} className="smap-box">
              <h2>{label}</h2>
              <ul className="smap-list">
                {pages.filter((p) => p.group === g).map((p) => <li key={p.path}><a href={p.path}>{p.label}</a></li>)}
                {g === "shop" && <li><a href="/videos">วิดีโอสินค้า</a></li>}
                {g === "help" && <li><a href="/track">แจ้งชำระเงิน / ติดตามพัสดุ</a></li>}
              </ul>
            </section>
          ))}
        </nav>

        <h2 className="smap-h">หมวดสินค้าและสินค้าทั้งหมด</h2>
        <nav className="smap-jump" aria-label="ไปยังหมวด">
          {cats.map((c) => <a key={c.slug} href={`#cat-${c.slug}`}>{c.name} <small>{c.products.length}</small></a>)}
        </nav>
        <div className="smap-cats">
          {cats.map((c) => (
            <section key={c.slug} id={`cat-${c.slug}`} className="smap-box smap-cat" aria-labelledby={`smh-${c.slug}`}>
              <h3 id={`smh-${c.slug}`}><a href={`/category/${c.slug}`}>{c.name}</a> <small>{c.products.length} รายการ</small></h3>
              <ul className="smap-list">{c.products.map((p) => <li key={p.slug}><a href={`/product/${encodeURIComponent(p.slug)}`}>{p.name}</a></li>)}</ul>
            </section>
          ))}
        </div>

        <Suspense fallback={null}>
          <Articles />
        </Suspense>
        <p className="smap-foot">สำหรับเครื่องมือค้นหา: <a href="/sitemap.xml">sitemap.xml</a></p>
      </div>
    </main>
  );
}
