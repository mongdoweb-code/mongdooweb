// โครงหน้าร้าน: แถบประกาศ + ส่วนหัว + ตะกร้า (บน) และท้ายเว็บ + ปุ่มลอย + แบนเนอร์คุกกี้ (ล่าง)
// HTML/CSS/JS ย้ายมาจากต้นแบบแบบตรงๆ ก่อน (ขั้นต่อไปค่อยแยกเป็น React component)
import Script from "next/script";
import { assetUrl } from "@/lib/asset-version";
import { getCatalogExtras } from "@/lib/product-data";
import { getPublicShopInfo } from "@/lib/settings";
import { getStorefrontExtras } from "@/lib/shop-public";
import { SHOP_THEME_BOOT } from "@/lib/shop-theme";
import { TypographyStyle } from "@/components/TypographyStyle";
import { SelectEnhancer } from "@/components/select-enhancer/SelectEnhancer";
import { getShopData, jsonForScript } from "@/lib/storefront";
import QRCode from "qrcode";
import { collapseVariants } from "./_components/ProductListing";
import { lineAddUrl, renderFooter } from "./_markup/footer";
import { renderShellTop } from "./_markup/top";
import "./shop.css";
import "./pages.css";
import "./lot2.css";
import "./lot9.css";
import "./lot10.css";
import "./shop-theme.css";
import "@/components/select-enhancer/select-enhancer.css";
import "./shop-dark.generated.css";
import "@/components/brand-logo/brand-logo.css";
import "@/components/festival/festival.css";

export default async function ShopLayout({ children }: LayoutProps<"/">) {
  const [data, info, extras, catExtras] = await Promise.all([getShopData(), getPublicShopInfo(), getStorefrontExtras(), getCatalogExtras()]);
  // จำนวนเดียวกับ "พบ … รายการ" ในหน้าสินค้าทั้งหมด (สินค้าหลายตัวเลือก = 1 รายการ)
  const productCount = collapseVariants(data.catalog, catExtras.bySlug, catExtras.groupSize).items.length;
  // รูปอื่นของสินค้า (more) ใช้แค่บนการ์ดที่ render จาก server — ไม่ต้องส่งซ้ำในข้อมูลทุกหน้า
  const pub = { ...data, catalog: data.catalog.map((c) => (c.more ? { ...c, more: undefined } : c)) };
  const freeShipMinBaht = info.freeShipMinSatang != null ? info.freeShipMinSatang / 100 : null;
  const hasFaq = extras.faq.length > 0;
  const lineUrl = lineAddUrl(info);
  const lineQrSvg = lineUrl ? await QRCode.toString(lineUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } }) : null;
  // ค่าที่ตะกร้าใช้คำนวณค่าส่งโดยประมาณ (ขั้นค่าส่งชุดเดียวกับที่ server ใช้ตอนสั่งซื้อ)
  const shop = { tiers: info.tiers.map((t) => ({ min: t.minSatang / 100, fee: t.feeSatang / 100 })), freeShipMin: freeShipMinBaht, mega: extras.mega, pairWarn: extras.pairWarn };
  return (
    <>
      {/* ธีมกลางวัน/กลางคืน: ตั้งก่อนวาดหน้า */}
      <script dangerouslySetInnerHTML={{ __html: SHOP_THEME_BOOT }} />
      {/* รูปแบบป้ายบนการ์ดสินค้า (ตั้งค่าร้าน) — ตั้งที่ <html data-badge> ก่อนวาดหน้า ให้ครอบทุกการ์ดแม้ส่วนที่โหลดตามมาทีหลัง */}
      <script dangerouslySetInnerHTML={{ __html: `(function(d){d.dataset.badge=${JSON.stringify(extras.badge)};d.dataset.badgeLayout=${JSON.stringify(extras.badgeLayout)};d.style.setProperty("--bo",${JSON.stringify(String(extras.badgeOpacity))})})(document.documentElement)` }} />
      {!extras.announcement && <style>{":root{--tb-h:0px}"}</style>}
      <TypographyStyle css={extras.typoCss} url={extras.typoUrl} />
      {extras.gradCss && <style data-gradient>{extras.gradCss}</style>}
      {/* display: contents → wrapper ไม่สร้างกล่อง ทำให้ header ยัง sticky ตาม body เหมือนต้นแบบ */}
      <div style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: renderShellTop({ announcement: extras.announcement, freeShipMinBaht, hasFaq, productCount, nav: extras.nav, brand: extras.brand }) }} />
      {children}
      <div style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: renderFooter(info, { hasFaq, lineQrSvg, footer: extras.footer, brand: extras.brand }) }} />
      <script id="mdw-data" type="application/json" dangerouslySetInnerHTML={{ __html: jsonForScript(pub) }} />
      <script id="mdw-shop" type="application/json" dangerouslySetInnerHTML={{ __html: jsonForScript(shop) }} />
      <script
        id="mdw-analytics"
        type="application/json"
        dangerouslySetInnerHTML={{ __html: jsonForScript({ ga4: extras.ga4Id, pixel: extras.metaPixelId }) }}
      />
      <Script src={assetUrl("/js/analytics.js")} strategy="afterInteractive" />
      <Script src={assetUrl("/js/shell.js")} strategy="afterInteractive" />
      {/* ไฮไลท์เทศกาล (หลังบ้าน → ไฮไลท์เทศกาล) — ข้อมูล = เทศกาลที่เปิดและใกล้ถึง (ว่าง = ไม่แสดงอะไร) · ?festpv=1 = ตัวอย่างจากหลังบ้าน */}
      <script id="mdw-fest" type="application/json" dangerouslySetInnerHTML={{ __html: jsonForScript(extras.fest) }} />
      <Script src={assetUrl("/js/festival.js")} strategy="afterInteractive" />
      <SelectEnhancer variant="shop" />
    </>
  );
}
