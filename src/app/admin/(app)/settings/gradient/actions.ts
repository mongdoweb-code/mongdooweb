"use server";
// บันทึกสีไล่ระดับ (เจ้าของร้านเท่านั้น) → ShopSetting.gradient · ตรวจซ้ำด้วย parseGradient (สี #RRGGBB 2–4 สี มุม 0–359) · ปิดทั้งสองส่วน = เก็บ {} (หน้าตาเดิม)
import { refresh } from "next/cache";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isGradientOff, parseGradient, type GradientSet } from "@/lib/gradient";

export type GradState = { ok?: string; error?: string; at?: number };

const brief = (g: GradientSet) =>
  isGradientOff(g)
    ? "ปิด"
    : [g.text.on ? `หัวข้อ ${g.text.stops.join("→")} ${g.text.angle}°` : "", g.button.on ? `ปุ่ม ${g.button.stops.join("→")} ${g.button.angle}°` : ""].filter(Boolean).join(" · ");

export async function saveGradient(_: GradState, f: FormData): Promise<GradState> {
  const admin = await requireOwner();
  const raw = String(f.get("gradient") ?? "");
  if (raw.length > 4000) return { error: "ข้อมูลยาวเกินไป" };
  const g = parseGradient(raw);
  const before = parseGradient((await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { gradient: true } }))?.gradient);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { gradient: isGradientOff(g) ? {} : g } });
  await logAdmin(admin.id, "SETTINGS", `สีไล่ระดับ: ${brief(before)} → ${brief(g)}`);
  refreshStorefront();
  refresh();
  return { ok: isGradientOff(g) ? "ปิดสีไล่ระดับแล้ว — หน้าร้านกลับเป็นหน้าตาเดิม" : "บันทึกสีไล่ระดับแล้ว — หน้าร้านใช้ค่าใหม่ทันที", at: Date.now() };
}
