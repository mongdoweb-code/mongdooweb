"use server";
// เนื้อหาหน้า (Page CMS) + คำถามที่พบบ่อย (FAQ): บันทึก, กลับไปใช้ค่าเริ่มต้น, ย้อนเวอร์ชัน, ตัวอย่างสด
// ทุกการบันทึกเก็บสำเนา ContentVersion (kind PAGES = ทุกหน้า + FAQ) และล้างแคชหน้าร้านทันที
import { redirect } from "next/navigation";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireAdmin } from "@/lib/auth";
import { PAGE_TITLES, isPageSlug, renderBody } from "@/lib/content";
import { asPagesSnapshot, baseline, restorePages, snapshot, type FaqItem } from "@/lib/content-version";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { pageVars } from "./vars";
import { isWaDefault, parseWarrantyLayout, safeWaHref } from "@/lib/warranty-layout";

export type PageState = { ok?: string; error?: string; fields?: string[] };
const MAX_BODY = 30_000;
const MAX_FAQ = 60;

/** ตัวอย่างสดของตัวแก้ไข — ใช้ตัวแปลงเดียวกับหน้าร้าน (escape ทุกอย่าง ไม่มี HTML จากผู้แก้หลุดออกไป) */
export async function previewBody(body: string) {
  await requireAdmin();
  const s = await getSettings();
  return renderBody(String(body ?? "").slice(0, MAX_BODY), pageVars(s));
}

export async function savePage(_prev: PageState, f: FormData): Promise<PageState> {
  const admin = await requireAdmin();
  const slug = String(f.get("slug") ?? "");
  if (!isPageSlug(slug)) return { error: "ไม่พบหน้านี้" };
  const title = String(f.get("title") ?? "").trim().slice(0, 120);
  const body = String(f.get("body") ?? "").replace(/\r\n?/g, "\n").trimEnd();
  if (title.length < 2) return { error: "กรอกชื่อหน้า", fields: ["title"] };
  if (!body.trim()) return { error: "เนื้อหาว่าง — ถ้าต้องการใช้ข้อความเริ่มต้นของระบบ กด \"กลับไปใช้ค่าเริ่มต้น\"", fields: ["body"] };
  if (body.length > MAX_BODY) return { error: `เนื้อหายาวเกิน ${MAX_BODY.toLocaleString()} ตัวอักษร`, fields: ["body"] };
  await baseline("PAGES", admin.displayName);
  await prisma.page.upsert({ where: { slug }, create: { slug, title, body, updatedBy: admin.displayName }, update: { title, body, updatedBy: admin.displayName } });
  await snapshot("PAGES", admin.displayName);
  await logAdmin(admin.id, "PAGES", `แก้หน้า "${title}" (/${slug}, ${body.length} ตัวอักษร)`);
  refreshStorefront();
  redirect(`/admin/pages?p=${slug}&saved=1`);
}

export async function resetPage(f: FormData) {
  const admin = await requireAdmin();
  const slug = String(f.get("slug") ?? "");
  if (!isPageSlug(slug)) redirect("/admin/pages");
  await baseline("PAGES", admin.displayName);
  await prisma.page.deleteMany({ where: { slug } });
  await snapshot("PAGES", admin.displayName);
  await logAdmin(admin.id, "PAGES", `กลับไปใช้เนื้อหาเริ่มต้นของหน้า "${PAGE_TITLES[slug]}"`);
  refreshStorefront();
  redirect(`/admin/pages?p=${slug}&reset=1`);
}

export async function saveFaq(_prev: PageState, f: FormData): Promise<PageState> {
  const admin = await requireAdmin();
  let raw: unknown;
  try {
    raw = JSON.parse(String(f.get("faq") ?? "[]").slice(0, 200_000));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง" };
  }
  if (!Array.isArray(raw)) return { error: "ข้อมูลไม่ถูกต้อง" };
  const items: FaqItem[] = raw.map((x) => ({ q: String(x?.q ?? "").trim().slice(0, 300), a: String(x?.a ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 3000) }));
  const bad = items.map((x, i) => (!x.q || !x.a ? i : -1)).filter((i) => i >= 0);
  if (bad.length) return { error: `กรอกทั้งคำถามและคำตอบ (ข้อที่ ${bad.map((i) => i + 1).join(", ")})`, fields: bad.map((i) => `faq-${i}`) };
  if (items.length > MAX_FAQ) return { error: `ใส่ได้ไม่เกิน ${MAX_FAQ} ข้อ` };
  await baseline("PAGES", admin.displayName);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { faq: items } });
  await snapshot("PAGES", admin.displayName);
  await logAdmin(admin.id, "FAQ", `บันทึกคำถามที่พบบ่อย ${items.length} ข้อ`);
  refreshStorefront();
  redirect(`/admin/pages?p=faq&saved=${items.length}`);
}

export async function rollbackPages(f: FormData) {
  const admin = await requireAdmin();
  const back = String(f.get("back") ?? "privacy").slice(0, 20);
  const v = await prisma.contentVersion.findUnique({ where: { id: String(f.get("id") ?? "").slice(0, 40) } });
  const snap = v?.kind === "PAGES" ? asPagesSnapshot(v.snapshot) : null;
  if (!v || !snap) redirect(`/admin/pages?p=${back}`);
  await restorePages(snap, admin.displayName);
  await snapshot("PAGES", `${admin.displayName} (ย้อนเวอร์ชัน)`);
  await logAdmin(admin.id, "CONTENT_ROLLBACK", `ย้อนหน้าเนื้อหา/FAQ เป็นเวอร์ชัน ${v.publishedAt.toISOString()}`);
  refreshStorefront();
  redirect(`/admin/pages?p=${back}&rolled=1`);
}

/** หน้ารับประกันแบบ A: การ์ดสรุป · สี/ไอคอนต่อหัวข้อ · แถบติดต่อ (ค่าเหมือนค่าเริ่มต้น = เก็บ {}) */
export async function saveWarrantyLayout(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { warrantyLayout: {} } });
    await logAdmin(admin.id, "PAGES", "หน้ารับประกัน: คืนค่ารูปแบบเริ่มต้น");
    refreshStorefront();
    return { ok: "คืนค่ารูปแบบหน้ารับประกันแล้ว" };
  }
  const text = String(f.get("data") ?? "{}");
  if (text.length > 20000) return { error: "ข้อมูลยาวเกินไป" };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  // แจ้งให้แก้ (ไม่ตัดทิ้งเงียบ ๆ): การ์ดสรุปต้องมีตัวเลข/คำเด่น · ปุ่มต้องมีชื่อและลิงก์ที่ใช้ได้
  const cards = Array.isArray(raw.cards) ? (raw.cards as Record<string, unknown>[]) : [];
  for (const [i, c] of cards.entries()) if (!String(c?.value ?? "").trim()) return { error: `การ์ดสรุปใบที่ ${i + 1}: ใส่ตัวเลข/คำเด่น (เช่น 1 ปี)`, field: `card-${i}` };
  const btns = Array.isArray((raw.cta as Record<string, unknown>)?.buttons) ? ((raw.cta as Record<string, unknown>).buttons as Record<string, unknown>[]) : [];
  for (const [i, b] of btns.entries()) {
    if (!String(b?.label ?? "").trim()) return { error: `ปุ่มที่ ${i + 1}: ใส่ข้อความบนปุ่ม`, field: `btn-${i}` };
    if (!safeWaHref(b?.href)) return { error: `ปุ่ม “${String(b.label).slice(0, 30)}”: ลิงก์ต้องเป็น line, /หน้าในเว็บ, https://, tel: หรือ mailto:`, field: `btn-${i}` };
  }
  const layout = parseWarrantyLayout(raw);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { warrantyLayout: isWaDefault(layout) ? {} : (layout as unknown as object) } });
  await logAdmin(admin.id, "PAGES", `หน้ารับประกัน: การ์ดสรุป ${layout.cards.map((c) => c.value).join(" · ") || "ไม่แสดง"} · ปรับสีหัวข้อ ${Object.keys(layout.sections).length} หัวข้อ · แถบติดต่อ ${layout.cta.show ? "แสดง" : "ซ่อน"}`.slice(0, 900));
  refreshStorefront();
  return { ok: "บันทึกรูปแบบหน้ารับประกันแล้ว — หน้าร้านเปลี่ยนทันที" };
}
