"use server";
// หมวดหมู่สินค้า: เพิ่ม/แก้ไข/เรียงลำดับ/ลบ + ย้อนกลับเวอร์ชัน
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { CategoryGroup } from "../../../../../generated/prisma/client";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireAdmin, requireOwner } from "@/lib/auth";
import { baseline, snapshot } from "@/lib/content-version";
import { htmlToText, sanitizeDescription } from "@/lib/html";
import { ICON_KEYS } from "@/lib/icons";
import { MediaError, saveIcon, saveImage } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { recordSlugChange } from "@/lib/redirects";
import { CAT_SORT_LABEL, isCatSortKey, sortCategories } from "./sort";

export type CatState = { error?: string; fields?: string[]; ok?: string };
const GROUPS: CategoryGroup[] = ["WATER", "OUTDOOR", "BUILDING", "DECO"];
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function saveCategory(_prev: CatState, f: FormData): Promise<CatState> {
  const admin = await requireAdmin();
  await baseline("CATEGORIES", admin.displayName);
  const id = str(f, "id", 40);
  const bad: string[] = [];
  const nameTh = str(f, "nameTh", 80);
  const nameEn = str(f, "nameEn", 80);
  const slug = str(f, "slug", 80).toLowerCase();
  if (nameTh.length < 2) bad.push("nameTh");
  if (!nameEn) bad.push("nameEn");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) bad.push("slug");
  if (await prisma.category.findFirst({ where: { slug, NOT: id ? { id } : undefined } })) bad.push("slug");
  const legacySlug = str(f, "legacySlug", 300).replace(/^.*\/product-category\//, "").replace(/\/+$/, "").split("/").pop() || null;
  if (legacySlug && (await prisma.category.findFirst({ where: { legacySlug, NOT: id ? { id } : undefined } }))) bad.push("legacySlug");
  if (bad.length) return { error: bad.includes("slug") ? "ลิงก์หมวด (slug) ซ้ำหรือรูปแบบไม่ถูกต้อง" : "กรุณาตรวจช่องที่มีกรอบสีแดง", fields: bad };
  // รูปหมวด: อัปโหลดใหม่ / เอาออก (กลับไปใช้รูปสินค้า) / ไม่แตะ
  let imageKey: string | null | undefined = undefined;
  const file = f.get("image");
  if (file instanceof File && file.size > 0) {
    try {
      imageKey = await saveImage(Buffer.from(await file.arrayBuffer()), "categories", { full: 1200, thumb: 480 });
    } catch (e) {
      return { error: e instanceof MediaError ? e.message : "อัปโหลดรูปไม่สำเร็จ", fields: ["image"] };
    }
  } else if (f.get("clearImage") === "on") imageKey = null;
  // ไอคอนที่อัปโหลดเอง: อัปโหลดใหม่ / เอาออก (กลับไปใช้ไอคอนเส้น) / ไม่แตะ
  let iconKey: string | null | undefined = undefined;
  const iconFile = f.get("iconFile");
  if (iconFile instanceof File && iconFile.size > 0) {
    try {
      iconKey = await saveIcon(Buffer.from(await iconFile.arrayBuffer()), "categories");
    } catch (e) {
      return { error: e instanceof MediaError ? `ไอคอน: ${e.message}` : "อัปโหลดไอคอนไม่สำเร็จ", fields: ["iconFile"] };
    }
  } else if (f.get("clearIcon") === "on") iconKey = null;
  const popular = str(f, "popular", 400).split(/[,\n]/).map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 4);
  const data = {
    nameTh,
    nameEn,
    slug,
    legacySlug,
    icon: ICON_KEYS.includes(str(f, "icon")) ? str(f, "icon") : "deco",
    group: GROUPS.includes(str(f, "group") as CategoryGroup) ? (str(f, "group") as CategoryGroup) : "DECO",
    popular,
    description: cleanCatDesc(str(f, "description", 60000)),
    descOn: f.get("descOn") === "on",
    showOnHome: f.get("showOnHome") === "on",
    isActive: f.get("isActive") === "on",
    ...(imageKey !== undefined ? { imageKey } : {}),
    ...(iconKey !== undefined ? { iconKey } : {}),
  };
  if (id) {
    const prev = await prisma.category.findUnique({ where: { id }, select: { slug: true } });
    await prisma.category.update({ where: { id }, data });
    if (prev && prev.slug !== slug) await recordSlugChange(`/category/${prev.slug}`, `/category/${slug}`); // ลิงก์เดิม → 301 อัตโนมัติ
  }  else {
    const last = await prisma.category.aggregate({ _max: { sortOrder: true } });
    await prisma.category.create({ data: { ...data, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  }
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CATEGORY", `${id ? "แก้ไข" : "เพิ่ม"}หมวด ${nameTh}${imageKey ? " · อัปโหลดรูปหมวด" : imageKey === null ? " · เอารูปหมวดออก" : ""}${iconKey ? " · อัปโหลดไอคอน" : iconKey === null ? " · เอาไอคอนที่อัปโหลดออก" : ""}`);
  refreshStorefront();
  if (!id) redirect("/admin/categories?saved=1");
  refresh();
  return { ok: "บันทึกหมวดแล้ว" };
}

export async function moveCategory(f: FormData) {
  const admin = await requireAdmin();
  await baseline("CATEGORIES", admin.displayName);
  const id = str(f, "id", 40);
  const dir = str(f, "dir", 10);
  const list = await prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } });
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) return;
  // ขึ้น/ลง 1 ตำแหน่ง · ไปบนสุด/ล่างสุด
  const j = dir === "top" ? 0 : dir === "bottom" ? list.length - 1 : i + (dir === "up" ? -1 : 1);
  if (j < 0 || j >= list.length || j === i) return;
  const [moved] = list.splice(i, 1);
  list.splice(j, 0, moved);
  await prisma.$transaction(list.map((c, k) => prisma.category.update({ where: { id: c.id }, data: { sortOrder: k + 1 } })));
  await snapshot("CATEGORIES", admin.displayName);
  refreshStorefront();
  refresh();
}

/** ลากวางในตาราง: ids = ลำดับใหม่ของหมวดทั้งหมด */
export async function saveCategoryOrder(ids: string[]): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin();
  const all = await prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } });
  if (!Array.isArray(ids) || ids.length !== all.length || new Set(ids).size !== ids.length || !all.every((c) => ids.includes(c.id)))
    return { error: "รายการหมวดเปลี่ยนไประหว่างลาก — รีเฟรชหน้าแล้วลองใหม่" };
  if (ids.join() === all.map((c) => c.id).join()) return { ok: "บันทึกลำดับแล้ว" };
  await baseline("CATEGORIES", admin.displayName);
  await prisma.$transaction(ids.map((id, k) => prisma.category.update({ where: { id }, data: { sortOrder: k + 1 } })));
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CATEGORY", "จัดลำดับหมวดหมู่ใหม่ (ลากวาง)");
  refreshStorefront();
  return { ok: "บันทึกลำดับแล้ว — เมนูและการ์ดหมวดหน้าแรกเรียงตามนี้" };
}

/** ใช้ลำดับที่เรียงไว้ในตาราง (ชื่อ / กลุ่ม / จำนวนสินค้า) เป็นลำดับหน้าร้าน — คำนวณลำดับใหม่ที่เซิร์ฟเวอร์ด้วยกติกาเดียวกับตาราง */
export async function applyCategorySort(f: FormData) {
  const admin = await requireAdmin();
  const key = str(f, "sort", 10);
  const desc = str(f, "dir", 4) === "desc";
  if (!isCatSortKey(key) || key === "order") redirect("/admin/categories");
  await baseline("CATEGORIES", admin.displayName);
  const cats = await prisma.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: { where: { isActive: true } } } } } });
  const sorted = sortCategories(cats, key, desc);
  await prisma.$transaction(sorted.map((c, k) => prisma.category.update({ where: { id: c.id }, data: { sortOrder: k + 1 } })));
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CATEGORY", `เรียงหมวดหมู่ใหม่ตาม${CAT_SORT_LABEL[key]} (${desc ? "มาก→น้อย" : "น้อย→มาก"})`);
  refreshStorefront();
  redirect("/admin/categories?sorted=1");
}

export async function deleteCategory(f: FormData) {
  const admin = await requireOwner();
  await baseline("CATEGORIES", admin.displayName);
  const id = str(f, "id", 40);
  const c = await prisma.category.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!c) redirect("/admin/categories");
  if (c._count.products) redirect(`/admin/categories?edit=${id}&err=has-products`);
  await prisma.category.delete({ where: { id } });
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CATEGORY", `ลบหมวด ${c.nameTh}`);
  refreshStorefront();
  redirect("/admin/categories?deleted=1");
}

/** ย้อนกลับ: คืนค่าชื่อ/ไอคอน/กลุ่ม/ลำดับ/การแสดงผล ของหมวดที่ยังมีอยู่ ตามสำเนาที่เลือก */
export async function rollbackCategories(f: FormData) {
  const admin = await requireAdmin();
  const v = await prisma.contentVersion.findUnique({ where: { id: str(f, "versionId", 40) } });
  if (!v || v.kind !== "CATEGORIES" || !Array.isArray(v.snapshot)) redirect("/admin/categories");
  const rows = v.snapshot as { id: string; nameTh: string; nameEn: string; icon: string | null; group: CategoryGroup; popular: string[]; sortOrder: number; isActive: boolean; showOnHome?: boolean; description?: string | null; descOn?: boolean; imageKey?: string | null; iconKey?: string | null }[];
  const existing = new Set((await prisma.category.findMany({ select: { id: true } })).map((c) => c.id));
  await prisma.$transaction(
    rows.filter((r) => existing.has(r.id)).map((r) =>
      prisma.category.update({
        where: { id: r.id },
        data: { nameTh: r.nameTh, nameEn: r.nameEn, icon: r.icon, group: r.group, popular: r.popular, sortOrder: r.sortOrder, isActive: r.isActive, showOnHome: r.showOnHome ?? true, description: r.description ?? null, descOn: r.descOn ?? true, ...(r.imageKey !== undefined ? { imageKey: r.imageKey } : {}), ...(r.iconKey !== undefined ? { iconKey: r.iconKey } : {}) },
      }),
    ),
  );
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CONTENT_ROLLBACK", `ย้อนหมวดหมู่เป็นเวอร์ชัน ${v.publishedAt.toISOString()}`);
  refreshStorefront();
  redirect("/admin/categories?rolledback=1");
}

// ---------------------------------------------------------------------------
// จัดการรวดเร็วจากตาราง: สวิตช์ เปิดหมวด / แสดงหน้าแรก และแผงแก้ไขด่วน
// ---------------------------------------------------------------------------

/** สวิตช์ในตาราง: flag = isActive (เปิดหมวด) | showOnHome (แสดงหน้าแรก) */
/** คำอธิบายหมวดจากตัวแก้ไขข้อความ: ล้าง HTML · ไม่มีตัวหนังสือ/รูป = ว่าง */
function cleanCatDesc(raw: string) {
  const html = sanitizeDescription(raw);
  return htmlToText(html).trim() || /<img\b/i.test(html) ? html : null;
}

export async function toggleCategoryFlag(f: FormData) {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const k = str(f, "flag", 20);
  const flag = k === "showOnHome" ? "showOnHome" : k === "descOn" ? "descOn" : "isActive";
  const c = await prisma.category.findUnique({ where: { id }, select: { nameTh: true, isActive: true, showOnHome: true, descOn: true } });
  if (!c) return;
  await baseline("CATEGORIES", admin.displayName);
  await prisma.category.update({ where: { id }, data: { [flag]: !c[flag] } });
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CATEGORY", `${flag === "isActive" ? (c.isActive ? "ปิดหมวด" : "เปิดหมวด") : flag === "descOn" ? (c.descOn ? "ซ่อนคำอธิบายหมวด" : "แสดงคำอธิบายหมวด") : c.showOnHome ? "เอาออกจากหน้าแรก" : "แสดงที่หน้าแรก"} ${c.nameTh}`);
  refreshStorefront();
  refresh();
}

/** แผงแก้ไขด่วน: ชื่อไทย/อังกฤษ กลุ่ม คำยอดนิยม การแสดงผล (ลิงก์ slug แก้ที่ฟอร์มเต็ม) */
export async function quickSaveCategory(f: FormData): Promise<CatState> {
  const admin = await requireAdmin();
  const id = str(f, "id", 40);
  const old = await prisma.category.findUnique({ where: { id } });
  if (!old) return { error: "ไม่พบหมวด (อาจถูกลบไปแล้ว)" };
  const nameTh = str(f, "nameTh", 80);
  const nameEn = str(f, "nameEn", 80);
  const bad = [...(nameTh.length < 2 ? ["nameTh"] : []), ...(!nameEn ? ["nameEn"] : [])];
  if (bad.length) return { error: "กรุณาตรวจช่องที่มีกรอบสีแดง", fields: bad };
  await baseline("CATEGORIES", admin.displayName);
  await prisma.category.update({
    where: { id },
    data: {
      nameTh,
      nameEn,
      group: GROUPS.includes(str(f, "group") as CategoryGroup) ? (str(f, "group") as CategoryGroup) : old.group,
      popular: str(f, "popular", 400).split(/[,\n]/).map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 4),
      showOnHome: f.get("showOnHome") === "on",
      isActive: f.get("isActive") === "on",
    },
  });
  await snapshot("CATEGORIES", admin.displayName);
  await logAdmin(admin.id, "CATEGORY", `แก้ไขด่วนหมวด ${nameTh}`);
  refreshStorefront();
  refresh();
  return { ok: "บันทึกแล้ว" };
}
