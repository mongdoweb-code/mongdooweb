import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

/**
 * รุ่นของสคริปต์หน้าร้าน (public/js/*.js + service worker) = hash ของเนื้อไฟล์ ตอน build (U29/D6)
 * ใช้ต่อท้าย URL (/js/shell.js?v=…) และชื่อแคชของ service worker → deploy ใหม่ที่แก้สคริปต์ = URL ใหม่ ไม่ใช้ไฟล์เก่าในเครื่องลูกค้า
 * คำนวณจากเนื้อไฟล์จึงได้ค่าเดียวกันทุกครั้งที่ build โค้ดชุดเดียวกัน (Railway ไม่ต้องตั้ง env เพิ่ม)
 */
function assetVersion() {
  const h = createHash("sha256");
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.js$/.test(e.name)) h.update(p).update(readFileSync(p));
    }
  };
  try {
    walk(join(process.cwd(), "public", "js"));
    h.update(readFileSync(join(process.cwd(), "public", "sw.js")));
  } catch {
    h.update(String(Date.now()));
  }
  return h.digest("hex").slice(0, 10);
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  // แคชหน้าเว็บที่รองรับลิงก์ภาษาไทยยาว ๆ (ดูเหตุผลใน cache-handler.js)
  cacheHandler: join(process.cwd(), "cache-handler.js"),
  env: { MDW_ASSET_V: assetVersion() },
  partialPrefetching: true,
  experimental: {
    // อัปโหลดรูปสินค้า/สไลด์/โลโก้จากหลังบ้าน (หลายรูปต่อครั้ง รูปละไม่เกิน 10 MB)
    serverActions: { bodySizeLimit: "40mb" },
    proxyClientMaxBodySize: "40mb",
    // build บน Railway: จำกัดจำนวน worker + จำนวนหน้าที่สร้างพร้อมกัน (แต่ละ worker เปิด connection ฐานข้อมูลเอง
    // เครื่อง build มีหลาย core → connection รวมเกิน max_connections ของ Postgres ได้) · หน้าที่สร้างไม่สำเร็จลองใหม่ 2 ครั้งก่อนให้ build ล้ม
    cpus: 4,
    staticGenerationMaxConcurrency: 4,
    staticGenerationRetryCount: 2,
  },
  // header ความปลอดภัยพื้นฐานทุกหน้า: กันฝังเว็บในเฟรม (clickjacking), กันเดาชนิดไฟล์, บังคับ https, จำกัดสิทธิ์อุปกรณ์
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
    ];
    return [
      { source: "/:path*", headers: common },
      // หลังบ้าน/หน้าพิมพ์: ห้ามเก็บแคชและห้ามค้นหา
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  // URL เดิมของเว็บ WooCommerce ที่ไม่ได้ผูกกับสินค้า/หมวด (สินค้า/หมวดจัดการใน route ของตัวเอง)
  async redirects() {
    return [
      { source: "/shop", destination: "/products", permanent: true },
      { source: "/shop/:path*", destination: "/products", permanent: true },
      { source: "/cart", destination: "/#cart", permanent: false },
      { source: "/checkout/:path+", destination: "/checkout", permanent: false },
      { source: "/my-account/:path*", destination: "/track", permanent: false },
      // ---- URL เดิมของ WordPress ที่เหลือ → หน้าที่ใกล้ที่สุด (301 ไม่ใช่ 404) ----
      // "/?p=", "/?product=", "/?s=", "/?product_cat=" ... → /api/legacy-wp ค้นจากฐานข้อมูลแล้วส่งต่ออีกทอด
      ...["p", "page_id", "attachment_id", "product", "product_cat", "product_tag", "tag", "cat", "s", "post_type", "add-to-cart"].map(
        (key) => ({ source: "/", has: [{ type: "query" as const, key }], destination: "/api/legacy-wp", statusCode: 301 as const }),
      ),
      // แท็กบทความ/สินค้า → ค้นหาด้วยชื่อแท็ก
      { source: "/tag/:tag/:rest*", destination: "/search?q=:tag", statusCode: 301 },
      { source: "/product-tag/:tag/:rest*", destination: "/search?q=:tag", statusCode: 301 },
      // หน้าแบ่งหน้าของบล็อก/หน้าแรก, ผู้เขียน, คลังรายเดือน
      { source: "/page/:n*", destination: "/", statusCode: 301 },
      { source: "/author/:path*", destination: "/", statusCode: 301 },
      // คลังรายปี/เดือน /2019/05/... → src/proxy.ts (บทความเดิมที่มี legacyPath → /blog/<slug>, ที่เหลือ → หน้าแรก)
      // หมวดบทความแบบซ้อน/แบ่งหน้า → หน้าหมวด (หน้าหมวดส่งต่อหมวดเดิมที่ไม่มีแล้วเอง)
      { source: "/category/:slug/:rest+", destination: "/category/:slug", statusCode: 301 },
      // RSS feed
      { source: "/feed/:path*", destination: "/", statusCode: 301 },
      { source: "/comments/feed/:path*", destination: "/", statusCode: 301 },
      { source: "/product/:slug/feed/:path*", destination: "/product/:slug", statusCode: 301 },
      { source: "/category/:slug/feed/:path*", destination: "/category/:slug", statusCode: 301 },
      // ไฟล์/ระบบของ WordPress
      { source: "/wp-admin/:path*", destination: "/admin/login", statusCode: 301 },
      { source: "/wp-login.php", destination: "/admin/login", statusCode: 301 },
      { source: "/wp-sitemap:rest(.*)", destination: "/sitemap.xml", statusCode: 301 },
      { source: "/sitemap_index.xml", destination: "/sitemap.xml", statusCode: 301 },
      { source: "/xmlrpc.php", destination: "/", statusCode: 301 },
      { source: "/:dir(wp-[^/]+)/:path*", destination: "/", statusCode: 301 },
    ];
  },
};

export default nextConfig;
