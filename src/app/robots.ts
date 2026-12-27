// /robots.txt — ให้ค้นหาได้เฉพาะหน้าร้าน (ไม่ให้เก็บหลังบ้าน, API, ตะกร้า/ชำระเงิน, ผลค้นหา)
import type { MetadataRoute } from "next";
import { BLOCKED_BOTS } from "@/lib/blocked-bots";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        // ตัวกรอง/การเรียง (?use=&color=&sort=…) รวมกันได้ไม่รู้จบ → ไม่ให้บอทไล่เปิด (หน้าจริงใช้ canonical เดียวอยู่แล้ว) · เลขหน้า ?page= ยังเปิดได้
        allow: ["/", "/products?page=", "/category/*?page="],
        disallow: ["/admin", "/api/", "/checkout", "/track", "/search", "/media/slips/", "/products?", "/category/*?"],
      },
      // บอทเก็บ backlink ที่ยิงหน้าตัวกรองวันละกว่า 20,000 ครั้ง (ธ.ค. 2026) — src/lib/blocked-bots.ts ตอบ 403 ด้วย
      { userAgent: BLOCKED_BOTS, disallow: "/" },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
