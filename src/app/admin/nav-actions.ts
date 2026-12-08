"use server";
// เมนูซ้ายหลังบ้าน: เมนู "ใช้บ่อย" ของแต่ละคน (แบบ C) + รูปแบบเมนูของร้าน (เจ้าของร้านเลือกในตั้งค่าร้าน)
import { refresh } from "next/cache";
import { logAdmin } from "@/lib/admin-log";
import { requireAdmin, requireOwner } from "@/lib/auth";
import { menuFor } from "@/lib/admin-menu";
import { NAV_STYLE_LABEL, NAV_STYLES, PIN_MAX, parseNavPins, type NavStyle } from "@/lib/admin-nav";
import { prisma } from "@/lib/prisma";

export type NavResult = { ok?: string; error?: string; fields?: string[] };

/** บันทึกเมนูใช้บ่อยของผู้ใช้ที่ล็อกอินอยู่ — ตรวจคีย์/สิทธิ์ซ้ำที่เซิร์ฟเวอร์ */
export async function saveNavPins(keys: string[]): Promise<NavResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(keys)) return { error: "ข้อมูลไม่ถูกต้อง" };
  if (keys.length > PIN_MAX) return { error: `ปักได้สูงสุด ${PIN_MAX} เมนู` };
  const clean = parseNavPins(keys, menuFor(admin.role === "OWNER"));
  await prisma.admin.update({ where: { id: admin.id }, data: { navPins: clean } });
  return { ok: "บันทึกเมนูใช้บ่อยแล้ว" };
}

export async function saveAdminNavStyle(_prev: NavResult, f: FormData): Promise<NavResult> {
  const admin = await requireOwner();
  const v = String(f.get("adminNavStyle") ?? "");
  if (!(NAV_STYLES as readonly string[]).includes(v)) return { error: "เลือกรูปแบบเมนูก่อนบันทึก", fields: ["adminNavStyle"] };
  const style = v as NavStyle;
  const before = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { adminNavStyle: true } });
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { adminNavStyle: style } });
  if (before?.adminNavStyle !== style) {
    await logAdmin(admin.id, "SETTINGS", `เปลี่ยนรูปแบบเมนูหลังบ้านเป็น ${NAV_STYLE_LABEL[style].name} (${NAV_STYLE_LABEL[style].short})`, {
      diff: { adminNavStyle: [before?.adminNavStyle ?? "classic", style] },
    });
  }
  refresh(); // โครงหลังบ้านโหลดใหม่ → เมนูซ้ายเปลี่ยนทันที
  return { ok: `ใช้เมนู${NAV_STYLE_LABEL[style].name} (${NAV_STYLE_LABEL[style].short}) แล้ว` };
}
