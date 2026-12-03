"use server";
// ขนส่ง + ลิงก์ติดตามพัสดุ (เจ้าของร้านเท่านั้น) → ShopSetting.carriers
// บันทึก: ตรวจด้วย carriersError/parseCarriers · เปลี่ยนชื่อแล้วชื่อเดิมกลายเป็นชื่อเรียกอื่น (คำสั่งซื้อเก่ายังมีลิงก์) · บันทึกประวัติก่อน/หลัง
// ตรวจลิงก์ตอนนี้: runCarrierCheck (ไม่ส่ง LINE — คนกดเห็นผลบนจออยู่แล้ว)
import { refresh } from "next/cache";
import { logAdmin } from "@/lib/admin-log";
import { requireOwner } from "@/lib/auth";
import { runCarrierCheck } from "@/lib/carrier-health";
import { carriersError, keepOldNames, parseCarriers, parseHealth, type CarrierHealth } from "@/lib/carriers";
import { prisma } from "@/lib/prisma";

export type CarrierRes = { ok?: string; error?: string; health?: CarrierHealth };

const brief = (list: { name: string; url: string; on: boolean }[]) => list.map((c) => `${c.on ? "" : "(ปิด) "}${c.name} ${c.url}`).join("\n");

export async function saveCarriers(f: FormData): Promise<CarrierRes> {
  const admin = await requireOwner();
  const raw = String(f.get("data") ?? "");
  if (raw.length > 30_000) return { error: "ข้อมูลยาวเกินไป" };
  const intent = String(f.get("intent") ?? "");
  const row = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { carriers: true, carrierHealth: true } });
  const before = parseCarriers(row?.carriers).list;
  if (intent === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { carriers: {} } });
    await logAdmin(admin.id, "CARRIER", "คืนค่ารายการขนส่งเริ่มต้น", { diff: { carriers: [brief(before), brief(parseCarriers({}).list)] } });
    refresh();
    return { ok: "คืนค่ารายการขนส่งเริ่มต้นแล้ว" };
  }
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { error: "ข้อมูลไม่ถูกต้อง" }; }
  const err = carriersError(data);
  if (err) return { error: err };
  const list = keepOldNames(before, parseCarriers(data).list);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { carriers: { list } } });
  const b = brief(before), a = brief(list);
  if (b !== a) await logAdmin(admin.id, "CARRIER", `บันทึกขนส่ง ${list.length} ราย (เปิดใช้ ${list.filter((c) => c.on).length})`, { diff: { carriers: [b, a] } });
  refresh();
  return { ok: "บันทึกขนส่งและลิงก์ติดตามแล้ว — ใช้กับคำสั่งซื้อทุกรายการทันที", health: parseHealth(row?.carrierHealth) };
}

export async function checkCarriersNow(ids?: string[]): Promise<CarrierRes> {
  const admin = await requireOwner();
  const r = await runCarrierCheck({ ids: ids?.length ? ids.slice(0, 20) : undefined, by: admin.id, notify: false });
  refresh();
  const bad = r.results.filter((x) => x.status === "broken" || x.status === "moved").length;
  return { ok: bad ? `ตรวจแล้ว ${r.results.length} ราย — พบปัญหา ${bad} ราย` : `ตรวจแล้ว ${r.results.length} ราย — ไม่พบลิงก์เสีย`, health: r.health };
}
