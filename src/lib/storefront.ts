// ข้อมูลหน้าร้านจากฐานข้อมูล แปลงเป็นรูปแบบเดียวกับต้นแบบ (CATALOG / DEFAULT_CATEGORIES / DEFAULT_SLIDES)
// เพื่อให้สคริปต์ที่ย้ายมา (public/js/*.js) ใช้ได้โดยไม่ต้องแก้ตรรกะ
import { allCategoryIds, inCategory } from "@/lib/product-cats";
import { parseSlideStyle, slideBtnClass, slideStyleClasses, slideStyleVars } from "@/lib/slide-text";
import { PAID_STATES } from "@/lib/order-status";
import { dsCompare, dsEmpty, dsStyleOf, parseDatasheet } from "@/lib/datasheet";
import { parseGallery } from "@/lib/product-gallery";
import { parseWatermark, wmUrl } from "@/lib/watermark";
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { mediaUrl } from "@/lib/media";
import { displayPrice, nextPriceChange, revalidateFor, saleInfo, tierInfo, type SaleInfo, type TierInfo } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { noticesFor } from "@/lib/notices";
import { badgesOf, type Badge } from "@/lib/badges";
import { getNoticeLibrary } from "@/lib/notices-db";
import { downloadHref, parseDownloads } from "@/lib/product-downloads";
import { getSpecDefs } from "@/lib/product-data";
import { getSynonymGroups } from "@/lib/search";
import { STOREFRONT_TAG, getPublicShopInfo } from "@/lib/settings";
import { defsFor, formatAttr, parseAttrs } from "@/lib/specs";
import { readOptions, type VariantGroupView } from "@/lib/variants";
import type { Prisma } from "../../generated/prisma/client";
import { iconPath } from "@/lib/icons";

/** ลำดับ "แนะนำ" ของหน้าร้าน = ปักหมุดก่อน แล้วตามลำดับที่ร้านลากจัดในหลังบ้าน */
export const PRODUCT_ORDER: Prisma.ProductOrderByWithRelationInput[] = [{ isPinned: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }];

/** tag ของข้อมูลหน้าร้าน — หลังบ้านเรียก updateTag(STOREFRONT_TAG) หลังแก้สินค้า/หมวด/สไลด์/ตั้งค่า */
export { STOREFRONT_TAG };

export const bahtFromSatang = (satang: number) => satang / 100;

/** สินค้าแบบ CATALOG ของต้นแบบ: id = slug, price = บาท (0 = สอบถามราคา) */
export type CatalogItem = {
  id: string;
  name: string;
  cat: string;
  catId: string;
  /** หมวดเพิ่มเติม (slug) — สินค้าแสดงในหน้าหมวดเหล่านี้ด้วย (inCategory) */
  cats?: string[];
  specs: string[];
  price: number;
  compareAt?: number;
  img?: string;
  /** รูปอื่นของสินค้า (สูงสุด 7) ใช้เลื่อนแสดงบนการ์ดตอนชี้เมาส์ — ไม่ส่งใน mdw-data (layout ตัดออก) */
  more?: string[];
  inStock: boolean;
  maxQty?: number;
  badge?: string;
  /** ป้ายบนการ์ด (หลายป้าย) — มีเมื่อมีป้ายอย่างน้อย 1 ป้าย */
  badges?: Badge[];
  best?: boolean;
  use: string[];
  color: "white" | "rgb" | "any";
  kit?: boolean;
  acc?: boolean;
  kw?: string;
  /** รหัสสินค้า (ใช้ค้นหาด้วยรหัส เช่น "DL1") */
  sku?: string;
  /** ลดราคาตามช่วงเวลา (ยังไม่หมดเวลา) — เบราว์เซอร์คำนวณราคาปัจจุบันเองจากเวลาเริ่ม/สิ้นสุด */
  sale?: SaleInfo;
  /** ราคาขายส่งตามจำนวน [[จำนวนขั้นต่ำ, ราคา/ชิ้น], …] */
  tiers?: TierInfo;
};

export type ShopCategory = {
  id: string;
  th: string;
  en: string;
  icon: string;
  group: string;
  slug: string;
  popular: string[];
  /** แสดงในเมนู/การ์ดหน้าแรก */
  visible: boolean;
  order: number;
  /** จำนวนสินค้าที่เปิดขายในหมวด */
  count: number;
  /** รูปตัวแทนหมวด = รูปสินค้าขายดี/ยอดเข้าชมสูงสุดในหมวด (ขนาดย่อ) */
  img?: string;
  /** ไอคอนเส้น (เนื้อใน <svg>) จากคลังไอคอน */
  iconSvg?: string;
  /** ไอคอนที่อัปโหลดเอง (URL รูป) — ใช้แทน iconSvg */
  iconImg?: string;
  /** ชิปยอดนิยมบนการ์ดหมวด { t: ข้อความ, h: ลิงก์ } — ตัวกรองหน้าหมวด (สีแสง/การใช้งาน) หรือผลค้นหา */
  tags?: { t: string; h: string }[];
};

/** specs ในฐานข้อมูลเป็น [{label, value}] — การ์ดสินค้าแสดงแค่ value */
export function specValues(specs: unknown): string[] {
  if (!Array.isArray(specs)) return [];
  return specs
    .map((s) => (s && typeof s === "object" && "value" in s ? String((s as { value: unknown }).value) : ""))
    .filter(Boolean);
}

const available = (p: { trackStock: boolean; stock: number; inStock: boolean }) => (p.trackStock ? p.stock > 0 : p.inStock);

export async function getShopData() {
  "use cache";
  cacheTag(STOREFRONT_TAG);

  const [categories, products, shop, synonyms, wmRow] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.product.findMany({
      where: { isActive: true, isService: false, category: { isActive: true } },
      orderBy: PRODUCT_ORDER,
      include: { category: { select: { slug: true, nameTh: true } }, extraCats: { where: { isActive: true }, select: { slug: true } } },
    }),
    getPublicShopInfo(),
    getSynonymGroups(),
    prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { watermark: true } }),
  ]);
  // ลายน้ำบนการ์ดสินค้า (ตั้งค่าร้าน → ลายน้ำ "การ์ดสินค้า"): รูปย่อ -sm ผ่าน /media/wm/… (รูปจาก URL ภายนอกไม่ใส่)
  const wmSet = parseWatermark(wmRow?.watermark);
  const cardImg = (k: string | undefined) =>
    k && wmSet.key && wmSet.cards && !/^https?:/i.test(k) ? wmUrl(k.replace(/\.webp$/, "-sm.webp"), wmSet) : mediaUrl(k, "sm");
  // แคชหมดรอบพอดีเวลาที่ราคาลดเริ่ม/หมด (เบราว์เซอร์ก็คำนวณราคาตามเวลาเองอีกชั้น)
  const now = new Date();
  cacheLife({ stale: 300, revalidate: revalidateFor(nextPriceChange(products, now), now), expire: 86400 });

  const shopCategories: ShopCategory[] = categories.map((c) => ({
    id: c.slug,
    th: c.nameTh,
    en: c.nameEn,
    icon: c.icon ?? "deco",
    group: c.group.toLowerCase(),
    slug: c.slug,
    popular: c.popular,
    visible: c.showOnHome,
    order: c.sortOrder,
    count: 0,
    // รูปหมวดที่อัปโหลดเองมาก่อน ไม่มีจึงใช้รูปสินค้า (ด้านล่าง)
    ...(c.imageKey ? { img: mediaUrl(c.imageKey, "sm") ?? undefined } : {}),
    // ไอคอน: ที่อัปโหลดเอง (รูป) มาก่อน · ไม่มี = ไอคอนเส้นจากคลัง (src/lib/icons.ts) — shell.js ใช้ค่าเหล่านี้ตรงๆ
    iconSvg: iconPath(c.icon),
    ...(c.iconKey ? { iconImg: mediaUrl(c.iconKey) ?? undefined } : {}),
  }));

  const catalog: CatalogItem[] = products.map((p) => {
    const img = cardImg(p.images[0]);
    const more = p.images.slice(1, 8).map((k) => cardImg(k)).filter((u): u is string => !!u);
    const dp = displayPrice(p, now);
    const sale = saleInfo(p, now);
    const tiers = tierInfo(p);
    return {
      id: p.slug,
      name: p.name,
      cat: p.category.nameTh,
      catId: p.category.slug,
      ...(p.extraCats.length ? { cats: p.extraCats.map((c) => c.slug).filter((x) => x !== p.category.slug) } : {}),
      specs: specValues(p.specs).slice(0, 3),
      price: bahtFromSatang(dp.priceSatang),
      ...(dp.compareAtSatang ? { compareAt: bahtFromSatang(dp.compareAtSatang) } : {}),
      ...(sale ? { sale } : {}),
      ...(tiers.length ? { tiers } : {}),
      ...(img ? { img } : {}),
      ...(img && more.length ? { more } : {}),
      inStock: available(p),
      ...(p.trackStock ? { maxQty: p.stock } : {}),
      ...(p.badge ? { badge: p.badge } : {}),
      ...(badgesOf(p).length ? { badges: badgesOf(p) } : {}),
      ...(p.isBestSeller ? { best: true } : {}),
      use: p.useAreas.map((u) => u.toLowerCase()),
      color: p.lightColor.toLowerCase() as CatalogItem["color"],
      ...(p.includesPsu ? { kit: true } : {}),
      ...(p.isAccessory ? { acc: true } : {}),
      ...(p.keywords ? { kw: p.keywords.slice(0, 160) } : {}),
      sku: p.sku,
    };
  });

  // จำนวนสินค้า + รูปตัวแทนของแต่ละหมวด (catalog เรียงขายดี/ยอดเข้าชมแล้ว → ตัวแรกที่มีรูป)
  const bySlug = new Map(shopCategories.map((c) => [c.slug, c]));
  for (const p of catalog) {
    for (const slug of allCategoryIds(p.catId, p.cats)) {
      const c = bySlug.get(slug);
      if (!c) continue;
      c.count++;
      if (!c.img && p.img) c.img = p.img;
    }
  }
  // ชิปยอดนิยมบนการ์ดหมวด: แสดงเฉพาะคำที่มีสินค้าในหมวดตรงจริง (กดแล้วต้องเจอสินค้า) สูงสุด 3 คำ
  // คำที่ตรงกับตัวกรองหน้าหมวด (แสงขาว / RGB / การใช้งาน) → ลิงก์ตัวกรองซึ่งแม่นกว่า · คำอื่น → ผลค้นหา
  const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
  for (const c of shopCategories) {
    const items = catalog.filter((p) => inCategory(p, c.slug));
    const texts = items.map((p) => norm([p.name, p.kw ?? "", ...p.specs].join(" ")));
    const base = `/category/${encodeURIComponent(c.slug)}`;
    const tags: { t: string; h: string }[] = [];
    for (const term of c.popular) {
      if (tags.length >= 3) break;
      const color = /แสงขาว|white|warm/i.test(term) ? "white" : /rgb|เปลี่ยนสี/i.test(term) ? "rgb" : null;
      const use = (Object.keys(USE_FILTERS) as (keyof typeof USE_FILTERS)[]).find((k) => norm(USE_FILTERS[k]).includes(norm(term)) || norm(term).includes(norm(USE_FILTERS[k])));
      // ใช้เฉพาะคำที่ช่วยคัดสินค้า: เจออย่างน้อย 1 ชิ้น แต่ไม่ใช่ทุกชิ้นในหมวด (ไม่งั้นก็เหมือนกดเข้าหมวดเฉยๆ)
      const useful = (n: number) => n > 0 && n < items.length;
      if (color && useful(items.filter((p) => p.color === color).length)) tags.push({ t: term, h: `${base}?color=${color}` });
      else if (use && useful(items.filter((p) => p.use.includes(use)).length)) tags.push({ t: term, h: `${base}?use=${use}` });
      else if (!color && !use && !norm(c.th).includes(norm(term))) { // คำที่อยู่ในชื่อหมวดอยู่แล้ว (เช่น "ฝังฝ้า") ค้นแล้วได้ทั้งหมวด = ไม่แสดง
        const words = term.split(/\s+/).map(norm).filter(Boolean);
        if (words.length && useful(texts.filter((t) => words.every((w) => t.includes(w))).length)) tags.push({ t: term, h: `/search?q=${encodeURIComponent(`${c.th} ${term}`)}` });
      }
    }
    if (tags.length) c.tags = tags;
  }

  // อุปกรณ์ที่ตัวช่วยเลือกไฟแนะนำคู่กัน: หม้อแปลง DC12V และท่อหดกันน้ำ (ถ้ามีขาย)
  const orderable = catalog.filter((p) => p.price > 0 && p.inStock);
  const psu = orderable.find((p) => p.catId === "power-supply" && /12\s*v/i.test(p.name)) ?? orderable.find((p) => p.catId === "power-supply");
  const shrink = orderable.find((p) => /ท่อหด|heat\s*shrink/i.test(p.name));

  return {
    categories: shopCategories,
    catalog,
    finderAcc: { psu: psu?.id ?? null, shrink: shrink?.id ?? null },
    synonyms, // คำพ้องสำหรับช่องค้นหาด่วน (src/lib/search.ts)
    settings: {
      lineUrl: shop.lineUrl,
      lineId: shop.lineId, // ลิงก์แชท LINE พร้อมข้อความ (oaMessage)
      hours: shop.openingHours, // สถานะร้านเปิด/ปิด คำนวณฝั่งเบราว์เซอร์ (หน้าแคชไว้ก็ยังถูกต้อง)
      freeShipMin: shop.freeShipMinSatang != null ? bahtFromSatang(shop.freeShipMinSatang) : null,
    },
  };
}

/** สไลด์ที่เปิดใช้ (กรองช่วงเวลาที่ฝั่งเบราว์เซอร์อีกชั้น เพราะเวลาเปลี่ยนระหว่างเปิดหน้า) */
export async function getHomeSlides() {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);

  const all = await prisma.heroSlide.findMany({ orderBy: { sortOrder: "asc" } });
  const active = all.filter((s) => s.isActive);
  // ไม่มีสไลด์ที่เปิดเลย → ใช้สไลด์แรก (หน้าแรกต้องไม่มี hero ว่าง)
  const list = active.length ? active : all.slice(0, 1).map((s) => ({ ...s, isActive: true }));
  return list.map((s) => ({
    id: s.id,
    active: s.isActive,
    order: s.sortOrder,
    image: mediaUrl(s.imageKey) ?? s.imageUrl ?? "",
    focal: { x: s.focalX, y: s.focalY },
    alt: s.alt,
    eyebrow: s.eyebrow,
    title: s.title,
    subtitle: s.subtitle,
    cta1: { label: s.cta1Label, href: s.cta1Href },
    cta2: s.cta2Label && s.cta2Href ? { label: s.cta2Label, href: s.cta2Href } : null,
    align: s.align === "CENTER" ? "center" : s.align === "RIGHT" ? "right" : "left",
    overlay: s.overlay,
    startAt: s.startAt?.toISOString() ?? null,
    endAt: s.endAt?.toISOString() ?? null,
    credit: s.credit,
    // ข้อความจัดรูปแบบ (ทำความสะอาดแล้วตอนบันทึก) + รูปแบบกล่องข้อความ (ตัวแปร CSS) — home.js ตรวจซ้ำ
    ...(s.eyebrowHtml ? { eyebrowHtml: s.eyebrowHtml } : {}),
    ...(s.titleHtml ? { titleHtml: s.titleHtml } : {}),
    ...(s.subtitleHtml ? { subtitleHtml: s.subtitleHtml } : {}),
    ...slideLook(s.textStyle),
  }));
}

/** รูปแบบกล่องข้อความสไลด์ → { vars, cls, btn1, btn2 } (ไม่มีค่า = หน้าตาเดิม ไม่ส่งอะไร) */
function slideLook(raw: unknown) {
  if (!raw) return {};
  const st = parseSlideStyle(raw);
  const vars = slideStyleVars(st), cls = slideStyleClasses(st);
  return { ...(vars ? { vars } : {}), ...(cls ? { cls } : {}), btn1: slideBtnClass(st.btn1), btn2: slideBtnClass(st.btn2) };
}

/** JSON สำหรับฝังใน <script type="application/json"> — กัน </script> ปิดแท็กก่อนเวลา */
export function jsonForScript(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** หมวดที่เปิดขาย ตาม slug (null = ไม่พบ/ปิดอยู่) */
export async function getCategory(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);

  const c = await prisma.category.findFirst({ where: { slug, isActive: true } });
  if (!c) return null;
  // รูปแชร์ (Open Graph) = รูปหมวดที่อัปโหลด หรือรูปสินค้าแรกของหมวด ตามลำดับเดียวกับหน้าหมวด
  const first = c.imageKey ? null : await prisma.product.findFirst({
    where: { categoryId: c.id, isActive: true, isService: false, images: { isEmpty: false } },
    orderBy: PRODUCT_ORDER,
    select: { images: true, name: true },
  });
  return {
    slug: c.slug,
    th: c.nameTh,
    en: c.nameEn,
    popular: c.popular,
    description: c.description,
    /** คำอธิบายที่แสดงบนหน้าหมวด (ปิดสวิตช์/ว่าง = null) — ผ่าน sanitizeDescription ตอนบันทึกแล้ว */
    intro: c.descOn && c.description ? c.description : null,
    showOnHome: c.showOnHome,
    image: c.imageKey ? { url: mediaUrl(c.imageKey)!, alt: c.nameTh } : first ? { url: mediaUrl(first.images[0])!, alt: first.name } : null,
  };
}

/** หมวดจาก slug เดิมของ WordPress/WooCommerce (ใช้ redirect URL เก่า) */
export async function getCategoryByLegacySlug(legacy: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);
  const c = await prisma.category.findFirst({ where: { legacySlug: legacy.normalize("NFC"), isActive: true }, select: { slug: true } });
  return c?.slug ?? null;
}

/** รายละเอียดสินค้าสำหรับหน้าสินค้า (null = ไม่พบ/ปิดขาย) */
export async function getProductDetail(slug: string) {
  "use cache";
  cacheTag(STOREFRONT_TAG);

  const p = await prisma.product.findFirst({
    where: { slug, isActive: true, isService: false, category: { isActive: true } },
    include: {
      category: { select: { id: true, slug: true, nameTh: true, nameEn: true } },
      extraCats: { select: { id: true } },
      variantGroup: {
        include: {
          products: {
            where: { isActive: true, isService: false, category: { isActive: true } },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          },
        },
      },
    },
  });
  if (!p) return null;
  const now = new Date();
  const members = p.variantGroup?.products ?? [];
  // หมดรอบแคชพร้อมเวลาราคาลดของสินค้านี้หรือตัวเลือกอื่นในกลุ่มเปลี่ยน
  cacheLife({ stale: 300, revalidate: revalidateFor(nextPriceChange([p, ...members], now), now), expire: 86400 });
  const defs = defsFor(await getSpecDefs(), p.categoryId);
  const attrs = parseAttrs(p.attrs);
  const dp = displayPrice(p, now);
  // Data Sheet (แบบ A/B ตามสินค้า → ค่าร้าน) + ตารางเทียบรุ่น (แบบ C) จาก Data Sheet ของสมาชิกในกลุ่มตัวเลือก
  const dsSet = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { datasheetStyle: true, datasheetCompare: true, watermark: true } });
  // ลายน้ำ (ตั้งค่าร้าน): รูปประกอบใต้ Data Sheet (เปิดต่อสินค้า) + รูปสินค้าหลักในหน้านี้ (ถ้าเลือก) · การ์ดสินค้าอยู่ใน getShopData
  const wm = parseWatermark(dsSet?.watermark);
  const datasheet = parseDatasheet(p.datasheet);
  const notices = noticesFor(await getNoticeLibrary(), { ...p, extraCategoryIds: p.extraCats.map((c) => c.id) });

  // กลุ่มตัวเลือก (U1): สมาชิกที่เปิดขาย ≥ 2 ตัวเท่านั้นจึงแสดงปุ่มเลือก
  let variants: VariantGroupView | null = null;
  if (p.variantGroup && members.length >= 2 && members.some((m) => m.id === p.id)) {
    const g = p.variantGroup;
    const primary = members.find((m) => m.id === g.primaryId) ?? members[0];
    variants = {
      id: g.id,
      name: g.name,
      optionNames: g.optionNames,
      primarySlug: primary.slug,
      members: members.map((m) => ({
        slug: m.slug,
        name: m.name,
        sku: m.sku,
        options: readOptions(m.variantOptions, g.optionNames),
        inStock: available(m),
        price: bahtFromSatang(displayPrice(m, now).priceSatang),
        img: mediaUrl(m.images[0], "sm"),
      })),
    };
  }

  const dsCmp =
    dsSet?.datasheetCompare !== false && variants && p.variantGroup
      ? dsCompare(
          members.map((m) => {
            const o = readOptions(m.variantOptions, p.variantGroup!.optionNames);
            return {
              slug: m.slug,
              label: Object.values(o).filter(Boolean).join(" · ") || m.name,
              current: m.id === p.id,
              price: bahtFromSatang(displayPrice(m, now).priceSatang),
              inStock: available(m),
              ds: parseDatasheet(m.datasheet),
            };
          }),
        )
      : null;

  return {
    id: p.id,
    slug: p.slug,
    sku: p.sku,
    name: p.name,
    datasheet: dsEmpty(datasheet) ? null : { ...datasheet, style: dsStyleOf(datasheet, dsSet?.datasheetStyle ?? "B") },
    datasheetCompare: dsCmp,
    notices,
    description: p.description,
    shortDescription: p.shortDescription,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    unit: p.unit,
    price: bahtFromSatang(dp.priceSatang),
    compareAt: dp.compareAtSatang ? bahtFromSatang(dp.compareAtSatang) : null,
    sale: saleInfo(p, now),
    tiers: tierInfo(p),
    inStock: available(p),
    stockLeft: p.trackStock ? p.stock : null,
    images: p.images.map((k) => ({ full: wm.key && wm.main && !/^https?:/i.test(k) ? wmUrl(k, wm) : mediaUrl(k)!, sm: mediaUrl(k, "sm")! })),
    /** รูปภาพประกอบใต้ Data Sheet (null = ไม่มี) */
    gallery: (() => {
      const g = parseGallery(p.gallery);
      return g.items.length ? { ...g, items: g.items.map((it) => ({ ...it, full: g.wm && wm.key ? wmUrl(it.key, wm) : mediaUrl(it.key)!, sm: mediaUrl(it.key, "sm")! })) } : null;
    })(),
    /** วิดีโอสินค้า (MP4) + ภาพปกวิดีโอ — แสดงในแกลเลอรีถัดจากภาพปก */
    video: p.videoKey
      ? { url: mediaUrl(p.videoKey)!, poster: mediaUrl(p.videoPosterKey) ?? mediaUrl(p.images[0]) ?? null, posterSm: mediaUrl(p.videoPosterKey, "sm") ?? mediaUrl(p.images[0], "sm") ?? null, seconds: p.videoSeconds, uploaded: p.updatedAt.toISOString() }
      : null,
    specs: Array.isArray(p.specs)
      ? (p.specs as { label?: unknown; value?: unknown }[])
          .map((s) => ({ label: String(s?.label ?? ""), value: String(s?.value ?? "") }))
          .filter((s) => s.value)
      : [],
    /** สเปกแบบมีโครงสร้าง (ตามนิยามของหมวด) ที่สินค้านี้มีค่า */
    attrs: defs.filter((d) => attrs[d.code] != null).map((d) => ({ code: d.code, label: d.label, value: formatAttr(d, attrs[d.code]), raw: attrs[d.code] })),
    downloads: parseDownloads(p.downloads).map((d) => ({ name: d.name, sizeBytes: d.sizeBytes, href: downloadHref(p.slug, d.key) })),
    variants,
    /** หน้าหลักของกลุ่มตัวเลือก (canonical) */
    canonicalSlug: variants?.primarySlug ?? p.slug,
    badge: p.badge,
    badges: badgesOf(p),
    isAccessory: p.isAccessory,
    includesPsu: p.includesPsu,
    lightColor: p.lightColor.toLowerCase(),
    category: { slug: p.category.slug, th: p.category.nameTh, en: p.category.nameEn },
  };
}

// ---------- URL เต็ม / LINE ----------

/** โดเมนหลักของเว็บ (ไม่มี / ท้าย) — ใช้ทำ URL เต็มใน JSON-LD / Open Graph */
export function siteBase() {
  return (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/** แปลง path ภายใน (/product/x, /media/...) เป็น URL เต็ม — URL http(s) ภายนอกใช้ตามเดิม */
export function absUrl(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return siteBase() + (pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`);
}

/**
 * ลิงก์เปิดแชท LINE OA พร้อมพิมพ์ข้อความไว้ให้ (ลูกค้ากดส่งเอง)
 * รูปแบบ https://line.me/R/oaMessage/{LINE ID}/?{ข้อความ} — ไม่มี LINE ID → ใช้ลิงก์เพิ่มเพื่อนของร้าน
 */
export function lineMessageUrl(lineId: string | null | undefined, text: string, fallback?: string | null) {
  const id = (lineId ?? "").trim();
  if (/^@?[\w.-]{2,40}$/.test(id)) {
    return `https://line.me/R/oaMessage/${encodeURIComponent(id.startsWith("@") ? id : `@${id}`)}/?${encodeURIComponent(text)}`;
  }
  return fallback && /^https:\/\//i.test(fallback) ? fallback : "https://line.me/R/ti/p/@mongdoweb";
}

// ---------- ค้นหา/กรองสินค้า (catalog ร้านเล็ก กรองในหน่วยความจำได้) ----------

export const COLOR_FILTERS = { white: "แสงขาว", rgb: "RGB เปลี่ยนสี" } as const;
export const USE_FILTERS = { pool: "สระว่ายน้ำ", pond: "บ่อปลา / บ่อน้ำ", fountain: "น้ำพุ", garden: "สวน" } as const;
/** ช่วงราคา (บาท) — "min-max", ไม่มี max = ขึ้นไป */
export const PRICE_FILTERS = {
  "0-500": "ต่ำกว่า ฿500",
  "500-1000": "฿500 – 1,000",
  "1000-3000": "฿1,000 – 3,000",
  "3000-": "฿3,000 ขึ้นไป",
} as const;
export const STOCK_FILTERS = { in: "มีของพร้อมส่ง" } as const;
/** "" = แนะนำ (ลำดับที่ร้านจัดไว้: ปักหมุด → ลำดับที่ลากจัด) — ทิศทางเรียงอยู่ใน ?dir= แยกต่างหาก */
export const SORTS = {
  "": "แนะนำ",
  name: "ชื่อสินค้า",
  price: "ราคา",
  new: "มาใหม่",
  best: "ขายดี",
  rating: "คะแนนรีวิว",
} as const;
export type SortKey = keyof typeof SORTS;
export type SortDir = "asc" | "desc";
/** ทิศทางเริ่มต้นของแต่ละแบบ (ไม่ใส่ใน URL เมื่อเท่ากับค่านี้) */
export const SORT_DIR: Record<SortKey, SortDir> = { "": "asc", name: "asc", price: "asc", new: "desc", best: "desc", rating: "desc" };
/** ลิงก์เดิมที่เคยแชร์ (?sort=price-asc ฯลฯ) → แบบใหม่ */
export const LEGACY_SORTS: Record<string, { sort: SortKey; dir: SortDir }> = {
  "price-asc": { sort: "price", dir: "asc" },
  "price-desc": { sort: "price", dir: "desc" },
  popular: { sort: "", dir: "asc" },
};
/** อ่าน ?sort=&dir= (รองรับลิงก์เดิม) — ค่าที่ไม่รู้จัก = แนะนำ */
export function readSort(sort: string, dir: string): { sort: SortKey; dir: SortDir } {
  if (sort in LEGACY_SORTS) return LEGACY_SORTS[sort];
  const k: SortKey = sort in SORTS ? (sort as SortKey) : "";
  return { sort: k, dir: dir === "asc" || dir === "desc" ? dir : SORT_DIR[k] };
}

export type ProductFilter = {
  category?: string;
  color?: string;
  use?: string;
  price?: string;
  stock?: string;
  sort?: string;
  dir?: string;
};

/** ข้อมูลประกอบการเรียงลำดับ (ไม่ส่งไปเบราว์เซอร์): ยอดขายจริง + วันที่เพิ่มสินค้า */
export type ListingMeta = Record<string, { sold: number; created: number; views: number; rating: number; reviews: number }>;

/** ยอดขายจากคำสั่งซื้อที่ชำระแล้ว/ส่งแล้ว + วันที่เพิ่มสินค้า ต่อ slug */
export async function getListingMeta(): Promise<ListingMeta> {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);
  const [products, sold, rated] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true, isService: false },
      select: { id: true, slug: true, createdAt: true, views: true },
    }),
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: { productId: { not: null }, order: { status: { in: PAID_STATES } } },
      _sum: { qty: true },
    }),
    // คะแนนรีวิวเฉลี่ย (เฉพาะรีวิวที่อนุมัติแล้ว)
    prisma.review.groupBy({ by: ["productId"], where: { status: "APPROVED" }, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  const soldBy = new Map(sold.map((r) => [r.productId, r._sum.qty ?? 0]));
  const rateBy = new Map(rated.map((r) => [r.productId, { rating: r._avg.rating ?? 0, reviews: r._count._all }]));
  const out: ListingMeta = {};
  for (const p of products)
    out[p.slug] = { sold: soldBy.get(p.id) ?? 0, created: p.createdAt.getTime(), views: p.views, rating: rateBy.get(p.id)?.rating ?? 0, reviews: rateBy.get(p.id)?.reviews ?? 0 };
  return out;
}

function priceRange(v: string | undefined): [number, number] | null {
  if (!v || !(v in PRICE_FILTERS)) return null;
  const [a, b] = v.split("-");
  return [Number(a) || 0, b ? Number(b) : Infinity];
}

export function filterCatalog(catalog: CatalogItem[], f: ProductFilter, meta?: ListingMeta) {
  let list = catalog;
  if (f.category) list = list.filter((p) => inCategory(p, f.category!));
  // สี "any" (ใช้ได้ทั้งสองแบบ) นับรวมด้วย แต่ไม่รวมอุปกรณ์เสริมที่ไม่ใช่ตัวโคม
  if (f.color && f.color in COLOR_FILTERS) list = list.filter((p) => p.color === f.color || (p.color === "any" && !p.acc));
  if (f.use && f.use in USE_FILTERS) list = list.filter((p) => p.use.includes(f.use!));
  const range = priceRange(f.price);
  // กรองช่วงราคา = ไม่รวมสินค้า "สอบถามราคา" (ราคา 0)
  if (range) list = list.filter((p) => p.price > 0 && p.price >= range[0] && p.price < range[1]);
  if (f.stock === "in") list = list.filter((p) => p.price > 0 && p.inStock);
  const { sort, dir } = readSort(f.sort ?? "", f.dir ?? "");
  if (!sort) return list; // แนะนำ = ลำดับเดิมของแคตตาล็อก (ปักหมุด → ลำดับที่ร้านจัด)
  const k = dir === "desc" ? -1 : 1;
  const m = (p: CatalogItem) => meta?.[p.id] ?? { sold: 0, views: 0, created: 0, rating: 0, reviews: 0 };
  // ลำดับเดิมใช้ตัดสินเมื่อค่าเท่ากัน (เรียงคงที่)
  const pos = new Map(list.map((p, i) => [p.id, i]));
  const tie = (a: CatalogItem, b: CatalogItem) => pos.get(a.id)! - pos.get(b.id)!;
  let cmp: (a: CatalogItem, b: CatalogItem) => number;
  if (sort === "price") {
    const ask = (p: CatalogItem) => (p.price > 0 ? 0 : 1); // "สอบถามราคา" อยู่ท้ายเสมอ ไม่ว่าเรียงทางไหน
    cmp = (a, b) => ask(a) - ask(b) || k * (a.price - b.price);
  } else if (sort === "rating") {
    const none = (p: CatalogItem) => (m(p).reviews > 0 ? 0 : 1); // ยังไม่มีรีวิว อยู่ท้ายเสมอ
    cmp = (a, b) => none(a) - none(b) || k * (m(a).rating - m(b).rating) || k * (m(a).reviews - m(b).reviews);
  } else if (sort === "name") cmp = (a, b) => k * a.name.localeCompare(b.name, "th", { numeric: true, sensitivity: "base" });
  else if (sort === "new") cmp = (a, b) => k * (m(a).created - m(b).created);
  else cmp = (a, b) => k * (m(a).sold - m(b).sold) || k * (Number(!!a.best) - Number(!!b.best)) || k * (m(a).views - m(b).views);
  return [...list].sort((a, b) => cmp(a, b) || tie(a, b));
}

// คำพ้อง ไทย ↔ อังกฤษ (รวมชุดเดียวกับช่องค้นหาใน shell.js) — ตรงคำใดคำหนึ่งก็นับว่าเจอ
const SYN: Record<string, string[]> = {
  pool: ["สระ"], สระ: ["pool"], fountain: ["น้ำพุ"], น้ำพุ: ["fountain"], garden: ["สวน"], สวน: ["garden"],
  underwater: ["ใต้น้ำ"], ใต้น้ำ: ["underwater"], rgb: ["เปลี่ยนสี"], เปลี่ยนสี: ["rgb"], สีขาว: ["แสงขาว", "white"],
  white: ["แสงขาว"], ขาว: ["white"], หม้อแปลง: ["adapter", "powersupply", "transformer"], อะแดปเตอร์: ["หม้อแปลง", "adapter"],
  adapter: ["หม้อแปลง"], powersupply: ["หม้อแปลง"], transformer: ["หม้อแปลง"],
  ไฟเส้น: ["strip"], strip: ["ไฟเส้น"], รีโมท: ["remote", "controller"], remote: ["รีโมท"], controller: ["คอนโทรลเลอร์", "รีโมท"],
  คอนโทรลเลอร์: ["controller"], สปอร์ตไลท์: ["spotlight", "floodlight"], spotlight: ["สปอร์ตไลท์"], floodlight: ["สปอร์ตไลท์"],
  ดาวน์ไลท์: ["downlight"], downlight: ["ดาวน์ไลท์"], ฝังพื้น: ["uplight"], uplight: ["ฝังพื้น"], วอร์ม: ["warm", "ww"], warm: ["วอร์ม"],
};
// ตัวพิมพ์เล็ก/ใหญ่ เว้นวรรค ขีด จุด ไม่มีผล ("DL-1", "dl 1", "DL1" เหมือนกัน)
const norm = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[​-‍﻿]/g, "")
    .replace(/[\s\-_./,()[\]"'“”+]+/g, "");

export type SearchResult = { items: CatalogItem[]; approx: boolean };

/**
 * ค้นหาสินค้า: ทุกคำต้องเจอ (ชื่อ รหัสสินค้า หมวด สเปก คำค้น) — ไม่เจอเลย → ลองแบบใกล้เคียง
 * (ตัดท้ายคำทีละตัวจนเหลือ ≥ 60% ของคำ เช่น "ไฟสระน้ำ" → "ไฟสระ") แล้วบอกผู้ใช้ว่าเป็นผลใกล้เคียง
 */
export function searchProducts(catalog: CatalogItem[], categories: ShopCategory[], q: string): SearchResult {
  const toks = q.trim().split(/\s+/).map(norm).filter(Boolean).slice(0, 8);
  if (!toks.length) return { items: [], approx: false };
  const catName = new Map(categories.map((c) => [c.slug, `${c.th} ${c.en}`]));
  const rows = catalog.map((p) => ({
    p,
    name: norm(p.name),
    sku: norm(p.sku ?? ""),
    hay: norm([p.name, p.sku ?? "", p.cat, catName.get(p.catId) ?? "", p.specs.join(" "), p.kw ?? ""].join(" ")),
  }));
  const hit = (hay: string, t: string) => hay.includes(t) || (SYN[t] ?? []).some((a) => hay.includes(norm(a)));

  const strict = rows
    .map((r) => {
      let score = 0;
      for (const t of toks) {
        if (!hit(r.hay, t)) return null;
        score += r.sku === t ? 6 : r.sku.startsWith(t) ? 4 : r.name.startsWith(t) ? 3 : r.name.includes(t) ? 2 : 1;
      }
      return { p: r.p, score: score + (r.p.best ? 0.5 : 0) };
    })
    .filter((x): x is { p: CatalogItem; score: number } => x !== null);
  if (strict.length) return { items: strict.sort((a, b) => b.score - a.score).map((x) => x.p), approx: false };

  // ผลใกล้เคียง: ให้คะแนนตามความยาวส่วนต้นของคำที่ยังเจอ
  const loose = rows
    .map((r) => {
      let score = 0;
      for (const t of toks) {
        const min = Math.max(2, Math.ceil(t.length * 0.6));
        for (let n = t.length; n >= min; n--) {
          if (hit(r.hay, t.slice(0, n))) {
            score += n / t.length;
            break;
          }
        }
      }
      return { p: r.p, score };
    })
    .filter((x) => x.score >= Math.max(0.6, toks.length * 0.5))
    .sort((a, b) => b.score - a.score);
  return { items: loose.slice(0, 48).map((x) => x.p), approx: loose.length > 0 };
}

export function searchCatalog(catalog: CatalogItem[], categories: ShopCategory[], q: string) {
  return searchProducts(catalog, categories, q).items;
}

// ---------- ซื้อคู่กัน ----------

/** หมวดโคมไฟที่ต่อผ่านหม้อแปลง (DC12V / AC24V) */
export const LIGHT_CATS = new Set([
  "underwater-light",
  "pool-light",
  "fountain-light",
  "uplight-led",
  "garden-light",
  "strip-light",
  "spotlight-led",
  "bollard-led",
  "led-wall-washer",
]);
/** หมวดที่ต่อสายใต้น้ำ/กลางแจ้ง → แนะนำท่อหดกันน้ำ */
const WET_CATS = new Set(["underwater-light", "pool-light", "fountain-light", "uplight-led", "garden-light"]);

export type Power = { v: "12" | "24"; ac: boolean | null };
/** แรงดันไฟจากข้อความ เช่น "DC12V", "AC 24V", "12V" (ไม่ระบุ AC/DC → ac = null) · พบหลายค่าที่ต่างกัน = ไม่แน่ใจ (null) */
export function powerOf(text: string): Power | null {
  const found = new Map<string, Power>();
  for (const m of text.matchAll(/(ac|dc)?\s*(12|24)\s*v(ac|dc)?(?![a-z])/gi)) {
    const t = (m[1] ?? m[3] ?? "").toLowerCase();
    const pw: Power = { v: m[2] as Power["v"], ac: t ? t === "ac" : null };
    const prev = found.get(pw.v);
    found.set(pw.v, prev && prev.ac !== null ? prev : pw);
  }
  return found.size === 1 ? [...found.values()][0] : null;
}
export const samePower = (a: Power, b: Power | null) => !!b && a.v === b.v && (a.ac === null || b.ac === null || a.ac === b.ac);
export const powerLabel = (p: Power) => `${p.ac === null ? "" : p.ac ? "AC" : "DC"}${p.v}V`;
export const isPsuName = (name: string, catId: string) => catId === "power-supply" || /หม้อแปลง|power\s*supply|transformer/i.test(name);
const hasRemote = (name: string) => /รีโมท|remote|controller/i.test(name);

export type Pairing = { item: CatalogItem; reason: string };

/**
 * "ซื้อคู่กัน": โคมไฟ → หม้อแปลงแรงดันเดียวกัน + รีโมท RGB (ถ้ารุ่นนั้นไม่มีรีโมท) + ท่อหดกันน้ำ
 * หม้อแปลง → โคมไฟแรงดันเดียวกัน · รีโมท RGB → ไฟ RGB ที่ไม่มีรีโมท
 * ใช้เฉพาะสินค้าที่เปิดขาย (catalog มีแต่สินค้าเปิดขาย) มีราคา และมีของ
 */
export function pairedProducts(
  p: { slug: string; name: string; category: { slug: string }; isAccessory: boolean; includesPsu: boolean; lightColor: string },
  catalog: CatalogItem[],
  limit = 4,
  /** ข้อความคำอธิบายสินค้า (ใช้หาแรงดันไฟเมื่อชื่อไม่ระบุ) */
  text = "",
): Pairing[] {
  const pool = catalog.filter((x) => x.id !== p.slug && x.price > 0 && x.inStock);
  // ชื่อสินค้าก่อน แล้วค่อยดูคำอธิบาย — ไม่แน่ใจแรงดัน = ไม่แนะนำหม้อแปลง (แนะนำผิดอันตรายกว่าไม่แนะนำ)
  const power = powerOf(p.name) ?? powerOf(text);
  const out: Pairing[] = [];
  const add = (list: CatalogItem[], reason: string, n: number) => {
    for (const x of list) {
      if (n <= 0 || out.length >= limit) break;
      if (out.some((o) => o.item.id === x.id)) continue;
      out.push({ item: x, reason });
      n--;
    }
  };
  const byPrice = (a: CatalogItem, b: CatalogItem) => a.price - b.price;

  if (!p.isAccessory && LIGHT_CATS.has(p.category.slug)) {
    if (!p.includesPsu && power) {
      const psus = pool.filter((x) => isPsuName(x.name, x.catId) && samePower(power, powerOf(x.name))).sort(byPrice);
      add(psus, `หม้อแปลง ${powerLabel(power)} สำหรับรุ่นนี้`, 2);
    }
    if (p.lightColor === "rgb" && !hasRemote(p.name)) {
      add(pool.filter((x) => x.catId === "led-controller" && /rgb/i.test(x.name)).sort(byPrice), "รีโมทควบคุมสี RGB", 1);
    } else if (p.category.slug === "strip-light") {
      add(pool.filter((x) => x.catId === "led-controller" && hasRemote(x.name)).sort(byPrice), "รีโมท/คอนโทรลเลอร์ไฟเส้น", 1);
    }
    if (WET_CATS.has(p.category.slug)) add(pool.filter((x) => /ท่อหด|heat\s*shrink/i.test(x.name)), "ท่อหดกันน้ำ สำหรับต่อสาย", 1);
  } else if (isPsuName(p.name, p.category.slug) && power) {
    add(
      pool.filter((x) => !x.acc && !x.kit && LIGHT_CATS.has(x.catId) && samePower(power, powerOf(x.name))),
      `โคมไฟ ${powerLabel(power)} ที่ใช้กับหม้อแปลงนี้`,
      limit,
    );
  } else if (p.category.slug === "led-controller" && /rgb/i.test(p.name)) {
    add(
      pool.filter((x) => !x.acc && x.color === "rgb" && LIGHT_CATS.has(x.catId) && !hasRemote(x.name)),
      "ไฟ RGB ที่ใช้กับรีโมทนี้",
      limit,
    );
  }
  return out;
}
