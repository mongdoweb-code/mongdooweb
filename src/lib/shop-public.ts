// ค่าตั้งร้านส่วนหน้าร้านรอบ 2: แถบประกาศ, รหัส Analytics (โหลดเมื่อลูกค้ายินยอมเท่านั้น), คำถามที่พบบ่อย
// แคชไว้ ล้างด้วย tag storefront เมื่อหลังบ้านบันทึกตั้งค่า — ค่าว่าง/ผิดรูปแบบ = ปิดส่วนนั้นอย่างนุ่มนวล
import "server-only";
import { gradientCss, parseGradient } from "@/lib/gradient";
import { parseFooter } from "@/lib/footer";
import { parseMegaPromo } from "@/lib/mega-promo";
import { parseWarrantyLayout } from "@/lib/warranty-layout";
import { cacheLife, cacheTag } from "next/cache";
import { STOREFRONT_TAG, getSettings } from "@/lib/settings";
import { parseNavMenu } from "@/lib/nav-menu";
import { cleanOpacity, isBadgeLayout } from "@/lib/badges";
import { googleFontsUrl, parseTypography, typographyCss } from "@/lib/typography";
import { parsePairSettings } from "@/lib/pairs";
import { parseBrand } from "@/lib/brand";
import { parseSeo } from "@/lib/seo-settings";
import { festivalPayload, parseFestivals } from "@/lib/festival";
import { mediaUrl } from "@/lib/media";

export type FaqItem = { q: string; a: string };

/** ลิงก์จากหลังบ้าน: เฉพาะ /path (ไม่ใช่ //), #, https://, tel:, mailto: */
export const safeHref = (h: string | null | undefined) => {
  const s = (h ?? "").trim();
  return /^(\/(?!\/)|#|https?:\/\/|tel:|mailto:)[^\s"'<>]*$/i.test(s) ? s : null;
};

/** GA4 measurement ID "G-XXXXXXX" */
export const validGa4 = (v: string | null | undefined) => {
  const s = (v ?? "").trim().toUpperCase();
  return /^G-[A-Z0-9]{4,20}$/.test(s) ? s : null;
};
/** Meta Pixel ID ตัวเลข 10–20 หลัก */
export const validPixel = (v: string | null | undefined) => {
  const s = (v ?? "").trim();
  return /^\d{10,20}$/.test(s) ? s : null;
};

/** ShopSetting.faq = [{ q, a }] — ข้ามรายการที่ไม่มีคำถามหรือคำตอบ */
export function parseFaq(v: unknown): FaqItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x))
    .map((x) => ({ q: String(x.q ?? "").trim().slice(0, 300), a: String(x.a ?? "").trim().slice(0, 4000) }))
    .filter((x) => x.q && x.a)
    .slice(0, 100);
}

export async function getStorefrontExtras() {
  "use cache";
  cacheLife("hours");
  cacheTag(STOREFRONT_TAG);
  const s = await getSettings();
  const text = s.announcementText.trim().slice(0, 200);
  const typo = parseTypography(s.typography).shop;
  return {
    /** ตัวอักษรที่ตั้งจากหลังร้าน (ตั้งค่า → ตัวอักษร → หน้าร้าน) · "" = หน้าตาเดิม */
    typoCss: typographyCss(typo, "shop"),
    typoUrl: googleFontsUrl([typo]),
    /** สีไล่ระดับหัวข้อ/ปุ่ม (ตั้งค่าร้าน → สีไล่ระดับ) · "" = ปิด */
    gradCss: gradientCss(parseGradient(s.gradient)),
    /** ท้ายเว็บ (หน้าแรกและความน่าเชื่อถือ → ท้ายเว็บ) */
    footer: parseFooter(s.footer),
    /** รีวิวจากผู้ซื้อแสดงหน้าร้าน (หลังบ้าน → รีวิวสินค้า → สวิตช์) — ปิด = ไม่แสดงส่วนรีวิว/คะแนน/เรียงตามคะแนน และไม่รับรีวิวใหม่ */
    reviewsOn: s.reviewsOn,
    /** หน้ารับประกันแบบ A: การ์ดสรุป · สี/ไอคอนต่อหัวข้อ · แถบติดต่อ */
    warranty: parseWarrantyLayout(s.warrantyLayout),
    announcement: s.announcementEnabled && text ? { text, href: safeHref(s.announcementHref) } : null,
    ga4Id: validGa4(s.ga4Id),
    metaPixelId: validPixel(s.metaPixelId),
    faq: parseFaq(s.faq),
    nav: parseNavMenu(s.navMenu),
    /** โลโก้และชื่อร้าน (หน้าแรกและความน่าเชื่อถือ → โลโก้และชื่อร้าน) */
    brand: parseBrand(s.brand),
    /** SEO และการแชร์ลิงก์ (หลังบ้าน → SEO และการแชร์ลิงก์) — หัวข้อ/คำอธิบายหน้าแรก รูปแชร์ ชื่อเว็บ รหัสยืนยัน Google/Bing */
    seo: parseSeo(s.seo),
    /** กล่องตัวช่วยเลือกไฟ + สินค้าแนะนำ ในเมนูหมวดสินค้า (หน้าแรกและความน่าเชื่อถือ → เมนูหมวดสินค้า) */
    mega: parseMegaPromo(s.megaPromo),
    /** ไฮไลท์เทศกาล (หน้าร้าน → ไฮไลท์เทศกาล) — เทศกาลที่เปิดและใกล้ถึง/กำลังแสดง · public/js/festival.js เลือกตามเวลาของเครื่องลูกค้า */
    fest: (() => { const now = Date.now(); return festivalPayload(parseFestivals(s.festivals, now), now, (k) => mediaUrl(k) ?? ""); })(),
    /** ซื้อคู่กัน: เตือนในตะกร้า/หน้าชำระเงินเมื่อโคมยังไม่มีหม้อแปลงแรงดันเดียวกัน */
    pairWarn: (() => { const x = parsePairSettings(s.pairs); return x.on && x.warn; })(),
    /** รูปแบบป้ายบนการ์ดสินค้า a | b | c */
    /** การจัดวางเมื่อมีหลายป้าย 1|2|3 และความทึบของพื้นป้าย (0.7–1) */
    badgeLayout: isBadgeLayout(s.cardBadgeLayout) ? s.cardBadgeLayout : "1",
    badgeOpacity: cleanOpacity(s.cardBadgeOpacity) / 100,
    badge: ((["A", "B", "C"].includes(s.cardBadgeStyle) ? s.cardBadgeStyle : "A").toLowerCase()) as "a" | "b" | "c",
  };
}
