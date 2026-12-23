// /admin/products/new และ /admin/products/:id — เพิ่ม/แก้ไขสินค้า
import Link from "@/app/admin/_components/AdminLink";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { htmlToText } from "@/lib/html";
import { mediaUrl } from "@/lib/media";
import { downloadHref, fileSize, parseDownloads } from "@/lib/product-downloads";
import { toBkkInput } from "@/lib/product-extras";
import { parseTiers } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { Prisma } from "../../../../../../generated/prisma/client";
import { EMPTY_DS, parseDatasheet, parseTemplate, type DsGroup } from "@/lib/datasheet";
import { GALLERY_DEFAULT, parseGallery } from "@/lib/product-gallery";
import { parseWatermark, wmPreviewStyle } from "@/lib/watermark";
import { parseAttrs } from "@/lib/specs";
import { getNoticeLibrary } from "@/lib/notices-db";
import { badgesOf } from "@/lib/badges";
import { badgeSuggestions } from "../badge-data";
import { optionLabel, readOptions } from "@/lib/variants";
import "../../../lot3.css";
import { DownloadsBox } from "../DownloadsBox";
import { ProductForm, type ProductValues } from "../ProductForm";
import { HistoryLink } from "../../../_components/HistoryLink";
import { Icons } from "../../../_components/RowActions";
import { duplicateProduct } from "../actions";
import type { PairsBoxData } from "../PairsBox";
import { buildPairs, parseProductPairs } from "@/lib/pairs";
import { getCoBought, getPairSettings } from "@/lib/pairs-db";
import { getShopData } from "@/lib/storefront";

const baht = (s: number | null) => (s ? String(s / 100) : "");

export default async function ProductEditPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  // ลายน้ำของร้าน (ตัวอย่างในตัวแก้ไขรูปประกอบ)
  const wmCfg = parseWatermark((await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { watermark: true } }))?.watermark);
  const watermark = wmCfg.key ? { url: mediaUrl(wmCfg.key)!, style: wmPreviewStyle(wmCfg) } : null;
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const cats = await prisma.category.findMany({ orderBy: { sortOrder: "asc" } });
  const categories = cats.map((c) => ({ id: c.id, name: c.nameTh }));
  // Data Sheet: แม่แบบของแต่ละหมวด · สินค้าที่มี Data Sheet (ให้คัดลอก) · รูปแบบเริ่มต้นของร้าน
  const [dsProducts, dsShop] = await Promise.all([
    prisma.product.findMany({ where: { datasheet: { not: Prisma.DbNull } }, orderBy: { name: "asc" }, select: { id: true, sku: true, name: true }, take: 3000 }),
    prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { datasheetStyle: true } }),
  ]);
  const ds = {
    shopStyle: dsShop?.datasheetStyle ?? "B",
    templates: Object.fromEntries(cats.map((c) => [c.id, parseTemplate(c.datasheetTemplate)]).filter(([, t]) => (t as DsGroup[]).length)) as Record<string, DsGroup[]>,
    products: dsProducts.map((p) => ({ id: p.id, label: `${p.sku} · ${p.name}` })),
  };
  const specDefs = (await prisma.specAttribute.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })).map(({ createdAt: _c, ...d }) => {
    void _c;
    return d;
  });
  let downloads: { key: string; name: string; size: string; href: string }[] = [];
  let v: ProductValues;
  if (id === "new") {
    v = {
      id: "", name: "", slug: "", sku: "", categoryId: categories[0]?.id ?? "", extraCats: [], unit: "ชิ้น", price: "", compareAt: "",
      trackStock: false, stock: 0, inStock: true, isActive: true, isBestSeller: false, badge: "", badges: [], shortDescription: "", description: "",
      keywords: "", seoTitle: "", seoDescription: "", weightGram: "", specs: [], images: [], video: null, useAreas: [], lightColor: "ANY",
      includesPsu: false, isAccessory: false, orders: 0,
      extras: { salePrice: "", saleStartsAt: "", saleEndsAt: "", tiers: [], attrs: {}, group: null },
      datasheet: EMPTY_DS,
      gallery: GALLERY_DEFAULT, galleryUrls: {}, watermark,
      notices: { ids: [], off: [] },
    };
  } else {
    const p = await prisma.product.findUnique({ where: { id }, include: { _count: { select: { orderItems: true, docItems: true } }, variantGroup: true, extraCats: { select: { id: true } } } });
    if (!p) notFound();
    v = {
      id: p.id, name: p.name, slug: p.slug, sku: p.sku, categoryId: p.categoryId, extraCats: p.extraCats.map((c) => c.id), unit: p.unit,
      price: baht(p.priceSatang), compareAt: baht(p.compareAtSatang), trackStock: p.trackStock, stock: p.stock, inStock: p.inStock,
      isActive: p.isActive, isBestSeller: p.isBestSeller, badge: p.badge ?? "", badges: badgesOf(p), shortDescription: p.shortDescription ?? "",
      description: p.description ?? "", keywords: p.keywords ?? "", seoTitle: p.seoTitle ?? "", seoDescription: p.seoDescription ?? "",
      weightGram: p.weightGram != null ? String(p.weightGram) : "",
      specs: Array.isArray(p.specs) ? (p.specs as { label: string; value: string }[]).map((s) => ({ label: String(s.label ?? ""), value: String(s.value ?? "") })) : [],
      images: p.images.map((k) => ({ key: k, url: mediaUrl(k, "sm")! })),
      video: p.videoKey ? { key: p.videoKey, url: mediaUrl(p.videoKey)!, posterKey: p.videoPosterKey, posterUrl: mediaUrl(p.videoPosterKey, "sm"), seconds: p.videoSeconds } : null,
      useAreas: p.useAreas, lightColor: p.lightColor, includesPsu: p.includesPsu, isAccessory: p.isAccessory,
      orders: p._count.orderItems + p._count.docItems,
      extras: {
        salePrice: baht(p.salePriceSatang),
        saleStartsAt: toBkkInput(p.saleStartsAt),
        saleEndsAt: toBkkInput(p.saleEndsAt),
        tiers: parseTiers(p.tierPrices).map((t) => ({ minQty: String(t.minQty), price: String(t.priceSatang / 100) })),
        attrs: Object.fromEntries(Object.entries(parseAttrs(p.attrs)).map(([k, x]) => [k, String(x)])),
        group: p.variantGroup
          ? { id: p.variantGroup.id, name: p.variantGroup.name, options: optionLabel(p.variantGroup.optionNames, readOptions(p.variantOptions, p.variantGroup.optionNames)) }
          : null,
      },
      datasheet: parseDatasheet(p.datasheet),
      ...(() => { const g = parseGallery(p.gallery); return { gallery: g, galleryUrls: Object.fromEntries(g.items.map((it) => [it.key, mediaUrl(it.key, "sm")!])), watermark }; })(),
      notices: { ids: p.noticeIds, off: p.noticeOff },
    };
    downloads = parseDownloads(p.downloads).map((d) => ({ key: d.key, name: d.name, size: fileSize(d.sizeBytes), href: downloadHref(p.slug, d.key) }));
  }
  // ซื้อคู่กัน: รายชื่อสินค้าให้ค้นหา/ปักหมุด + คู่อัตโนมัติตามตั้งค่าร้านปัจจุบัน
  const [pairSet, cobuy, { catalog }, all, row] = await Promise.all([
    getPairSettings(), getCoBought(), getShopData(),
    prisma.product.findMany({ where: { isService: false }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true, sku: true, images: true, priceSatang: true, isActive: true, inStock: true, category: { select: { isActive: true } } }, take: 5000 }),
    v.id ? prisma.product.findUnique({ where: { id: v.id }, select: { slug: true, name: true, pairs: true, isAccessory: true, includesPsu: true, lightColor: true, shortDescription: true, description: true, category: { select: { slug: true } } } }) : null,
  ]);
  const slugToId = new Map(all.map((x) => [x.slug, x.id]));
  const pairData: PairsBoxData = {
    value: parseProductPairs(row?.pairs),
    auto: row
      ? buildPairs({
          product: { ...row, lightColor: row.lightColor.toLowerCase() }, catalog, text: htmlToText(`${row.shortDescription ?? ""} ${row.description ?? ""}`),
          settings: { ...pairSet, on: true, max: 8 }, cobuy: cobuy[row.slug] ?? [],
        }).flatMap((x) => (slugToId.has(x.item.id) ? [{ id: slugToId.get(x.item.id)!, reason: x.reason, source: x.source }] : []))
      : [],
    products: all.map((x) => ({ id: x.id, slug: x.slug, name: x.name, sku: x.sku, img: mediaUrl(x.images[0], "sm") ?? null, price: (x.priceSatang ?? 0) / 100, ok: x.isActive && x.category.isActive && x.inStock && (x.priceSatang ?? 0) > 0 })),
    max: pairSet.max,
    shopOff: !pairSet.on,
  };
  // ปุ่มย้อนกลับไปหมวดหลักของสินค้านี้ (รายการสินค้ากรองตามหมวด)
  const backCat = v.id ? cats.find((c) => c.id === v.categoryId) : undefined;
  return (
    <main className="main">
      <div className="page-head">
        <div>
          <nav className="back-nav" aria-label="ย้อนกลับ" data-back-nav>
            <Link className="link back-btn" href="/admin/products">← สินค้าทั้งหมด</Link>
            {v.id && backCat && (
              <>
                <span className="back-sep" aria-hidden="true">›</span>
                <Link className="link back-btn back-cat" href={`/admin/products?cat=${encodeURIComponent(backCat.id)}`} title={`ดูสินค้าทั้งหมดในหมวด ${backCat.nameTh}`} data-back-cat={backCat.id}>← {backCat.nameTh}</Link>
              </>
            )}
          </nav>
          <h1>{v.id ? v.name : "เพิ่มสินค้าใหม่"}</h1>
          {v.id && <p><HistoryLink entity={`Product:${v.id}`} /></p>}
        </div>
        {v.id && (
          <div className="head-actions">
            {v.isActive && <a className="btn btn-outline" href={`/product/${v.slug}`} target="_blank" rel="noopener">{Icons.eye}ดูหน้าร้าน</a>}
            <form action={duplicateProduct}>
              <input type="hidden" name="id" value={v.id} />
              <button className="btn btn-outline" type="submit" id="dupTop" title="สร้างสินค้าใหม่จากข้อมูลนี้ — สำเนาปิดขายไว้ก่อน สต็อก 0">{Icons.copy}ทำสำเนาสินค้า</button>
            </form>
          </div>
        )}
      </div>
      <ProductForm
        key={v.id || "new"} v={v} categories={categories} saved={sp.saved === "1"} copied={sp.copied === "1"} owner={admin.role === "OWNER"}
        siteHost={(process.env.SITE_URL ?? "https://www.mongdooweb.com").replace(/^https?:\/\//, "").replace(/\/.*$/, "")}
        shortText={htmlToText(v.shortDescription || v.description).slice(0, 160)}
        noticeLib={await getNoticeLibrary()}
        badgeSuggest={await badgeSuggestions()}
        specDefs={specDefs}
        ds={ds}
        pairs={pairData}
      >
        {v.id && <DownloadsBox productId={v.id} files={downloads} />}
      </ProductForm>
    </main>
  );
}
