// /manifest.webmanifest — ติดตั้งเว็บเป็นแอปบนมือถือได้ (Add to Home Screen)
// ชื่อสั้น + ไอคอนตาม หลังบ้าน → โลโก้และชื่อร้าน (ไอคอนเดิมสร้างจากโลโก้ร้านด้วย scripts/make-icons.ts → /api/brand-icon ส่งไฟล์เดิมให้)
import type { MetadataRoute } from "next";
import { getStorefrontExtras } from "@/lib/shop-public";

/** สีหลักของร้าน (ปุ่มส้ม --c-orange ใน shop.css) */
export const THEME_COLOR = "#F26B38";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { brand } = await getStorefrontExtras().catch(() => ({ brand: null }));
  const short = brand?.name || "มองดูเว็บ";
  return {
    id: "/",
    name: "มองดูเว็บ — ไฟ LED ใต้น้ำ สระว่ายน้ำ น้ำพุ และไฟสวน",
    short_name: short,
    description: "ร้านมองดูเว็บ จำหน่ายไฟ LED ใต้น้ำ ไฟสระว่ายน้ำ ไฟส่องน้ำพุ ไฟสวน และไฟส่องอาคาร",
    lang: "th",
    dir: "ltr",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: THEME_COLOR,
    categories: ["shopping"],
    icons: [
      { src: "/api/brand-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/api/brand-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/api/brand-icon/512?m=1", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "สินค้าทั้งหมด", url: "/products" },
      { name: "ติดตามคำสั่งซื้อ", url: "/track" },
    ],
  };
}
