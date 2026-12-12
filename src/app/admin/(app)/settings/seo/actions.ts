"use server";
// บันทึก SEO และการแชร์ลิงก์ (เจ้าของร้านเท่านั้น) → ShopSetting.seo · ตรวจด้วย seoError/parseSeo · ค่าเท่าค่าเริ่มต้น = เก็บ {}
// เปลี่ยนรูปแชร์ → ลบไฟล์รูปเดิมจากที่เก็บไฟล์ · ล้างแคชหน้าร้าน (หัวข้อ/รูปแชร์ใหม่มีผลทันที — Facebook/LINE อาจจำรูปเดิมไว้สักพัก)
import { refresh } from "next/cache";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";
import { SEO_DEFAULT, SEO_KEY_RE, isSeoDefault, parseSeo, seoError, type SeoSettings } from "@/lib/seo-settings";

export type SeoResult = { ok?: string; error?: string; field?: string };

const LABEL: Record<keyof SeoSettings, string> = {
  siteName: "ชื่อเว็บ", homeTitle: "หัวข้อหน้าแรก", homeDesc: "คำอธิบายหน้าแรก", shareTitle: "หัวข้อตอนแชร์", shareDesc: "คำอธิบายตอนแชร์",
  ogKey: "รูปแชร์", ogAlt: "คำอธิบายรูปแชร์", siteTitle: "หัวข้อสำรอง", siteDesc: "คำอธิบายสำรอง", googleVerify: "รหัส Google", bingVerify: "รหัส Bing",
};

export async function saveSeo(fd: FormData): Promise<SeoResult> {
  const admin = await requireOwner();
  const rawText = String(fd.get("data") ?? "");
  if (rawText.length > 8000) return { error: "ข้อมูลยาวเกินไป" };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const bad = seoError(raw);
  if (bad) return { error: bad.message, field: bad.field };
  const reset = raw.reset === true;
  const next = reset ? { ...SEO_DEFAULT } : parseSeo(raw);
  const row = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { seo: true } });
  const before = parseSeo(row?.seo);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { seo: isSeoDefault(next) ? {} : next } });
  // ไฟล์รูปที่ไม่ได้ใช้แล้ว: รูปเดิม + รูปที่อัปโหลดรอบนี้แต่ไม่ได้เลือก
  const drop = new Set<string>();
  if (before.ogKey && before.ogKey !== next.ogKey) drop.add(before.ogKey);
  for (const k of Array.isArray(raw.drop) ? raw.drop : []) if (typeof k === "string" && SEO_KEY_RE.test(k) && k !== next.ogKey) drop.add(k);
  await Promise.all([...drop].flatMap((k) => [k, k.replace(/\.webp$/, "-sm.webp")]).map((k) => storage().delete(k).catch(() => {})));
  const changed = (Object.keys(LABEL) as (keyof SeoSettings)[]).filter((k) => before[k] !== next[k]).map((k) => LABEL[k]);
  await logAdmin(admin.id, "SETTINGS", reset ? "SEO และการแชร์ลิงก์: กลับเป็นค่าเดิม" : `SEO และการแชร์ลิงก์: ${changed.length ? changed.join(", ") : "ไม่มีการเปลี่ยนแปลง"}`);
  refreshStorefront();
  refresh();
  return { ok: reset ? "กลับเป็นข้อความเดิมแล้ว" : "บันทึกแล้ว — หน้าร้านใช้หัวข้อ คำอธิบาย และรูปแชร์ใหม่ทันที" };
}
