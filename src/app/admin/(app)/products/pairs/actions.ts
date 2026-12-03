"use server";
// บันทึกตั้งค่า "ซื้อคู่กัน" ทั้งร้าน (ShopSetting.pairs) → หน้าร้านเปลี่ยนทันที
import { redirect } from "next/navigation";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireAdmin } from "@/lib/auth";
import { diffOf } from "@/lib/log-diff";
import { PAIR_SOURCES, parsePairSettings } from "@/lib/pairs";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../../../../generated/prisma/client";

export async function savePairSettings(f: FormData) {
  const admin = await requireAdmin();
  const on = (k: string) => f.get(k) === "on";
  const next = parsePairSettings({
    on: on("on"),
    title: String(f.get("title") ?? ""),
    sub: String(f.get("sub") ?? ""),
    max: String(f.get("max") ?? ""),
    src: Object.fromEntries(PAIR_SOURCES.map((k) => [k, on(`src_${k}`)])),
    minCobuy: String(f.get("minCobuy") ?? ""),
    warn: on("warn"),
    related: { on: on("rel_on"), title: String(f.get("rel_title") ?? ""), n: String(f.get("rel_n") ?? ""), sort: String(f.get("rel_sort") ?? "") },
  });
  const before = parsePairSettings((await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { pairs: true } }))?.pairs);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { pairs: next as unknown as Prisma.InputJsonValue } });
  await logAdmin(admin.id, "SETTINGS", `ตั้งค่าซื้อคู่กัน${next.on ? "" : " (ปิดทั้งร้าน)"}`, { diff: diffOf({ pairs: JSON.stringify(before) }, { pairs: JSON.stringify(next) }) });
  refreshStorefront();
  redirect("/admin/products/pairs?saved=1");
}
