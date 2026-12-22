"use server";
// หน้าแรก (A30): ลำดับ/แสดงส่วนต่างๆ · ส่วนความน่าเชื่อถือ (U30): โลโก้ลูกค้า ตัวเลข คะแนนรีวิว · เวลาทำการ (U27)
import { redirect } from "next/navigation";
import type { Prisma } from "../../../../../generated/prisma/client";
import { logAdmin, refreshStorefront } from "@/lib/admin-log";
import { requireAdmin } from "@/lib/auth";
import { HOME_SECTIONS, TRUST_LOGO_RE, parseHomeSections, parseOpeningHours, parseTrust, type HomeSectionKey } from "@/lib/home";
import { LOGO_MAX } from "@/lib/trust-logos";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";
import { parsePopular, safePopularHref } from "@/lib/popular-cats";
import { WHY_IMAGE_MODES, WHY_IMG_RE, WHY_MAX_ITEMS, parseWhyUs, safeWhyHref } from "@/lib/why-us";
import { NAV_CUSTOM_MAX, NAV_VISIBLE_MAX, navMenuToJson, parseNavMenu, safeNavHref } from "@/lib/nav-menu";
import { footerError, isFooterDefault, parseFooter } from "@/lib/footer";
import { isMegaDefault, megaError, parseMegaPromo } from "@/lib/mega-promo";
import { brandError, parseBrand } from "@/lib/brand";
import { FEST_IMG_RE, compactFestivals, festivalError, parseFestivals } from "@/lib/festival";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").normalize("NFC").trim().slice(0, max);
const done = (flag: string, msg = ""): never => redirect(`/admin/home?done=${flag}${msg ? `&msg=${encodeURIComponent(msg.slice(0, 160))}` : ""}`);
const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function saveHomeSections(f: FormData) {
  const admin = await requireAdmin();
  let raw: unknown = [];
  try {
    raw = JSON.parse(String(f.get("sections") ?? "[]"));
  } catch {}
  const sections = parseHomeSections(raw);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { homeSections: json(sections) } });
  await logAdmin(admin.id, "HOME", `จัดลำดับหน้าแรก: ${sections.filter((s) => s.show).map((s) => HOME_SECTIONS[s.key as HomeSectionKey].split(" (")[0]).join(" → ")}`);
  refreshStorefront();
  done("sections");
}

export async function saveTrust(f: FormData) {
  const admin = await requireAdmin();
  // หัวข้อ · คะแนนรีวิว · ตัวเลข — โลโก้ลูกค้าและรูปแบบการแสดงผลจัดการที่ /admin/home/clients (คงค่าเดิมไว้)
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { trust: true } });
  const raw = s?.trust && typeof s.trust === "object" && !Array.isArray(s.trust) ? (s.trust as Record<string, unknown>) : {};
  const stats = [0, 1, 2, 3, 4, 5].map((i) => ({ value: str(f, `statValue${i}`, 20), label: str(f, `statLabel${i}`, 60) })).filter((x) => x.value && x.label);
  const bad = [0, 1, 2, 3, 4, 5].some((i) => !!str(f, `statValue${i}`) !== !!str(f, `statLabel${i}`));
  const trust = parseTrust({ ...raw, title: str(f, "title", 80), showRating: f.get("showRating") === "on", stats });
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { trust: json(trust) } });
  await logAdmin(admin.id, "HOME", `ส่วนความน่าเชื่อถือ: ตัวเลข ${trust.stats.length} · คะแนนรีวิว ${trust.showRating ? "แสดง" : "ซ่อน"}`);
  refreshStorefront();
  done(bad ? "trustPartial" : "trust");
}

export async function saveHours(f: FormData) {
  const admin = await requireAdmin();
  const rows: { day: number; open: string; close: string }[] = [];
  for (let d = 0; d < 7; d++) {
    if (f.get(`on${d}`) !== "on") continue;
    for (const n of [1, 2]) {
      const open = str(f, `open${d}_${n}`, 5);
      const close = str(f, `close${d}_${n}`, 5);
      if (open || close) rows.push({ day: d, open, close });
    }
  }
  const hours = parseOpeningHours(rows);
  if (hours.length !== rows.length) done("hoursErr");
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { openingHours: json(hours) } });
  await logAdmin(admin.id, "HOME", `ตั้งเวลาทำการ ${hours.length} ช่วง`);
  refreshStorefront();
  done("hours");
}

/** หมวดยอดนิยมหน้าแรก: บันทึกการ์ด (หมวด สีพื้น ลิงก์ย่อย ลำดับ) · reset = กลับไปเลือกอัตโนมัติ */
export async function savePopular(f: FormData): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin();
  let raw: unknown = {};
  try {
    raw = JSON.parse(String(f.get("data") ?? "{}"));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { popularCats: json({}) } });
    await logAdmin(admin.id, "HOME", "หมวดยอดนิยมหน้าแรก: กลับไปเลือกอัตโนมัติ");
    refreshStorefront();
    return { ok: "กลับไปเลือกหมวดอัตโนมัติแล้ว" };
  }
  // ลิงก์ที่กรอกไม่ครบ/ผิดรูปแบบ → แจ้งก่อนบันทึก (ไม่ตัดทิ้งเงียบๆ)
  const items = (raw as { items?: { cat?: string; links?: { label?: string; href?: string }[] }[] }).items ?? [];
  for (const it of Array.isArray(items) ? items : []) {
    for (const l of Array.isArray(it?.links) ? it.links : []) {
      const label = String(l?.label ?? "").trim(), href = String(l?.href ?? "").trim();
      if (!label && !href) continue;
      if (!label || !safePopularHref(href)) return { error: `ลิงก์ "${label || href}" ไม่ถูกต้อง — ต้องมีข้อความ และลิงก์ขึ้นต้นด้วย / หรือ https://` };
    }
  }
  const cfg = parsePopular(raw);
  const cats = new Set((await prisma.category.findMany({ select: { slug: true } })).map((c) => c.slug));
  cfg.items = cfg.items.filter((i) => cats.has(i.cat));
  if (!cfg.items.length) return { error: "เพิ่มหมวดอย่างน้อย 1 หมวด (หรือกด “ให้ระบบเลือกอัตโนมัติ”)" };
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { popularCats: json(cfg) } });
  const own = cfg.items.filter((i) => i.img).length;
  await logAdmin(admin.id, "HOME", `หมวดยอดนิยมหน้าแรก: ${cfg.items.length} หมวด (${cfg.items.map((i) => i.cat).join(", ")})${own ? ` · รูปอัปโหลดเอง ${own} การ์ด` : ""}`);
  refreshStorefront();
  return { ok: `บันทึกแล้ว — หน้าแรกแสดง ${cfg.items.length} หมวด` };
}

/** ส่วน "ทำไมต้องมองดูเว็บ" (/admin/home/why) — บันทึก หรือคืนค่าเดิม (intent=reset) */
export async function saveWhyUs(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { whyUs: json({}) } });
    await logAdmin(admin.id, "HOME", "ทำไมต้องมองดูเว็บ: คืนค่าข้อความเดิม");
    refreshStorefront();
    return { ok: "คืนค่าข้อความเดิมแล้ว" };
  }
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(String(f.get("data") ?? "{}"));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  // ตรวจก่อนบันทึก (แจ้งให้แก้ ไม่ตัดทิ้งเงียบๆ)
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  if (!str(raw.title)) return { error: "กรอกหัวข้อ", field: "title" };
  const items = Array.isArray(raw.items) ? (raw.items as { title?: unknown; text?: unknown }[]) : [];
  if (!items.some((i) => str(i?.title))) return { error: "ต้องมีจุดเด่นอย่างน้อย 1 ข้อ", field: "items" };
  const blank = items.findIndex((i) => !str(i?.title) && str(i?.text));
  if (blank >= 0) return { error: `จุดเด่นข้อที่ ${blank + 1}: กรอกหัวข้อ`, field: `item-${blank}` };
  if (items.length > WHY_MAX_ITEMS) return { error: `จุดเด่นได้สูงสุด ${WHY_MAX_ITEMS} ข้อ`, field: "items" };
  if (str(raw.href) && !safeWhyHref(raw.href)) return { error: "ลิงก์ต้องขึ้นต้นด้วย / หรือ https://", field: "href" };
  if (raw.imageMode === "upload" && !(typeof raw.imageKey === "string" && WHY_IMG_RE.test(raw.imageKey))) return { error: "อัปโหลดรูปก่อน หรือเลือกแบบอื่น", field: "image" };
  const cfg = parseWhyUs(raw);
  const before = parseWhyUs((await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { whyUs: true } }))?.whyUs);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { whyUs: json(cfg) } });
  const changed = (Object.keys(cfg) as (keyof typeof cfg)[]).filter((k) => JSON.stringify(cfg[k]) !== JSON.stringify(before[k]));
  const NAMES: Record<string, string> = { eyebrow: "หัวข้อเล็ก", title: "หัวข้อ", items: "จุดเด่น", imageMode: "รูป", imageKey: "รูป", capTitle: "คำบรรยายรูป", capSub: "คำบรรยายรูป", href: "ลิงก์", clear: "กล่องรูปโปร่งใส", colors: "สีข้อความ" };
  await logAdmin(admin.id, "HOME", `ทำไมต้องมองดูเว็บ: ${changed.length ? [...new Set(changed.map((k) => NAMES[k]))].join(", ") : "บันทึก (ไม่มีการเปลี่ยนแปลง)"} · จุดเด่น ${cfg.items.length} ข้อ · ${WHY_IMAGE_MODES[cfg.imageMode]}${cfg.clear ? " (โปร่งใส)" : ""}`);
  refreshStorefront();
  return { ok: "บันทึกแล้ว — หน้าแรกเปลี่ยนตามทันที" };
}

/** เมนูหลักหน้าร้าน (Navbar): ซ่อน/แสดง · เรียงลำดับ · เปลี่ยนชื่อ · ลิงก์เพิ่มเอง · ไอคอนด้านขวา — intent=reset = กลับเป็นเมนูเดิม */
export async function saveNavMenu(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { navMenu: json({}) } });
    await logAdmin(admin.id, "HOME", "เมนูหน้าร้าน: คืนค่าเมนูเดิม");
    refreshStorefront();
    return { ok: "คืนค่าเมนูเดิมแล้ว" };
  }
  let raw: { items?: unknown; icons?: unknown } = {};
  try {
    raw = JSON.parse(String(f.get("data") ?? "{}"));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const items = Array.isArray(raw.items) ? (raw.items as Record<string, unknown>[]) : [];
  // ตรวจก่อนบันทึก (แจ้งให้แก้ ไม่ตัดทิ้งเงียบ ๆ)
  const customs = items.filter((i) => typeof i?.key === "string" && /^c\d+$/.test(i.key as string));
  if (customs.length > NAV_CUSTOM_MAX) return { error: `ลิงก์เพิ่มเองได้สูงสุด ${NAV_CUSTOM_MAX} รายการ` };
  for (const c of customs) {
    if (!String(c.label ?? "").trim()) return { error: "กรอกชื่อเมนูของลิงก์ที่เพิ่มเอง", field: `label-${c.key}` };
    if (!safeNavHref(c.href)) return { error: `ลิงก์ “${String(c.label).slice(0, 30)}” ต้องขึ้นต้นด้วย / (หน้าในเว็บ) หรือ https://`, field: `href-${c.key}` };
  }
  const shown = items.filter((i) => i?.show !== false).length;
  if (!shown) return { error: "ต้องแสดงอย่างน้อย 1 เมนู" };
  if (shown > NAV_VISIBLE_MAX) return { error: `แสดงบนแถบเมนูได้สูงสุด ${NAV_VISIBLE_MAX} รายการ (ตอนนี้ ${shown}) — ซ่อนบางเมนูก่อน` };
  const cfg = parseNavMenu(raw);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { navMenu: json(navMenuToJson(cfg)) } });
  const on = cfg.items.filter((i) => i.show).map((i) => i.label);
  const icons = (Object.keys(cfg.icons) as (keyof typeof cfg.icons)[]).filter((k) => !cfg.icons[k]);
  await logAdmin(admin.id, "HOME", `เมนูหน้าร้าน: ${on.join(" · ")}${icons.length ? ` · ซ่อนไอคอน ${icons.join(", ")}` : ""}`.slice(0, 900));
  refreshStorefront();
  return { ok: "บันทึกเมนูหน้าร้านแล้ว — หน้าร้านเปลี่ยนทันที" };
}

/** ท้ายเว็บ (Footer): ตรวจลิงก์/ข้อความก่อนบันทึก · ค่าเหมือนเดิมทุกอย่าง = เก็บ {} · คืนค่าเดิม = {} */
export async function saveFooter(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { footer: json({}) } });
    await logAdmin(admin.id, "HOME", "ท้ายเว็บ: คืนค่าเดิม");
    refreshStorefront();
    return { ok: "คืนค่าท้ายเว็บเดิมแล้ว" };
  }
  const rawText = String(f.get("data") ?? "{}");
  if (rawText.length > 30000) return { error: "ข้อมูลยาวเกินไป" };
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const bad = footerError(raw);
  if (bad) return { error: bad.msg, field: bad.field };
  const cfg = parseFooter(raw);
  if (cfg.cats.mode === "pick") {
    const ok = await prisma.category.findMany({ where: { slug: { in: cfg.cats.pick }, isActive: true }, select: { slug: true } });
    const set = new Set(ok.map((c) => c.slug));
    cfg.cats.pick = cfg.cats.pick.filter((s) => set.has(s));
    if (!cfg.cats.pick.length) return { error: "หมวดที่เลือกถูกปิดหรือลบไปแล้ว — เลือกใหม่", field: "cats" };
  }
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { footer: json(isFooterDefault(cfg) ? {} : cfg) } });
  const help = cfg.help.items.filter((h) => h.show).map((h) => h.label);
  await logAdmin(admin.id, "HOME", `ท้ายเว็บ: หมวด ${cfg.cats.mode === "pick" ? cfg.cats.pick.join(", ") : `อัตโนมัติ ${cfg.cats.count}`} · ช่วยเหลือ ${help.length} ลิงก์ · นโยบายย่อ ${cfg.privacy.show ? "แสดง" : "ซ่อน"}`.slice(0, 900));
  refreshStorefront();
  return { ok: "บันทึกท้ายเว็บแล้ว — หน้าร้านเปลี่ยนทันที" };
}

/** กล่องแนะนำในเมนูหมวดสินค้า (Mega menu): ตัวช่วยเลือกไฟ + สินค้าแนะนำ · ค่าเหมือนเดิมทุกอย่าง = เก็บ {} */
export async function saveMegaPromo(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { megaPromo: json({}) } });
    await logAdmin(admin.id, "HOME", "เมนูหมวดสินค้า: คืนค่ากล่องแนะนำเดิม");
    refreshStorefront();
    return { ok: "คืนค่ากล่องแนะนำเดิมแล้ว" };
  }
  const rawText = String(f.get("data") ?? "{}");
  if (rawText.length > 5000) return { error: "ข้อมูลยาวเกินไป" };
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const bad = megaError(raw);
  if (bad) return { error: bad.msg, field: bad.field };
  const cfg = parseMegaPromo(raw);
  let pickName = "";
  if (cfg.best.show && cfg.best.mode === "pick") {
    const p = await prisma.product.findFirst({ where: { slug: cfg.best.pick, isActive: true, isService: false, category: { isActive: true } }, select: { name: true } });
    if (!p) return { error: "สินค้าที่เลือกถูกปิดขายหรือลบไปแล้ว — เลือกใหม่", field: "best-pick" };
    pickName = p.name;
  }
  if (!cfg.best.show || cfg.best.mode === "auto") cfg.best.pick = "";
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { megaPromo: json(isMegaDefault(cfg) ? {} : cfg) } });
  const fin = cfg.finder.show ? `ตัวช่วยเลือกไฟ “${cfg.finder.title}” → ${cfg.finder.href}` : "ซ่อนตัวช่วยเลือกไฟ";
  const best = !cfg.best.show ? "ซ่อนสินค้าแนะนำ" : cfg.best.mode === "pick" ? `สินค้าแนะนำ: ${pickName}` : "สินค้าแนะนำ: อัตโนมัติ";
  await logAdmin(admin.id, "HOME", `เมนูหมวดสินค้า: ${fin} · ${best}`.slice(0, 900));
  refreshStorefront();
  return { ok: "บันทึกกล่องแนะนำแล้ว — หน้าร้านเปลี่ยนทันที" };
}

/** โลโก้และชื่อร้าน (/admin/home/brand) — บันทึก หรือคืนค่าเดิม (intent=reset) · รูปอัปโหลดไว้ก่อนแล้วผ่าน /admin/home/brand/upload */
export async function saveBrand(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  if (f.get("intent") === "reset") {
    await prisma.shopSetting.update({ where: { id: "shop" }, data: { brand: json({}) } });
    await logAdmin(admin.id, "HOME", "โลโก้และชื่อร้าน: คืนค่าเดิม (จุดส้ม + มองดูเว็บ)");
    refreshStorefront();
    return { ok: "คืนค่าโลโก้และชื่อร้านเดิมแล้ว" };
  }
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(String(f.get("data") ?? "{}"));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const bad = brandError(raw);
  if (bad) return { error: bad, field: /สีชื่อร้าน/.test(bad) ? "name-fill" : /สีบรรทัดเล็ก/.test(bad) ? "sub-fill" : /favicon/.test(bad) ? "fav" : /สี/.test(bad) ? "color" : /รูป/.test(bad) ? "logo" : /บรรทัดเล็ก/.test(bad) ? "sub" : "name" };
  const b = parseBrand(raw);
  const before = parseBrand((await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { brand: true } }))?.brand);
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { brand: json(b) } });
  const NAMES: Record<string, string> = { name: "ชื่อร้าน", sub: "บรรทัดเล็ก", mark: "สัญลักษณ์", logoKey: "รูปโลโก้", darkKey: "โลโก้พื้นเข้ม", logoH: "ความสูงโลโก้", showText: "ชื่อข้างโลโก้",
    markColor: "สีสัญลักษณ์", icShape: "พื้นหลังไอคอน", icColor: "สีพื้นหลังไอคอน", icPad: "ขนาดพื้นหลังไอคอน", icFx: "เอฟเฟกต์", icLoop: "เล่นเอฟเฟกต์วน",
    layout: "ตำแหน่งไอคอน", footStack: "ท้ายเว็บไอคอนบนชื่อ", gap: "ระยะห่าง", nameSize: "ขนาดชื่อ", nameWeight: "ความหนาชื่อ", subSize: "ขนาดบรรทัดเล็ก", subPos: "ตำแหน่งบรรทัดเล็ก",
    fav: "favicon", favKey: "รูป favicon", favBg: "พื้น favicon", favShape: "รูปทรง favicon", favPad: "ขอบ favicon", nameFill: "สีชื่อร้าน", subFill: "สีบรรทัดเล็ก" };
  const changed = (Object.keys(b) as (keyof typeof b)[]).filter((k) => JSON.stringify(b[k]) !== JSON.stringify(before[k])).map((k) => NAMES[k]);
  await logAdmin(admin.id, "HOME", `โลโก้และชื่อร้าน: ${changed.length ? [...new Set(changed)].join(", ") : "บันทึก (ไม่มีการเปลี่ยนแปลง)"} · "${b.name}"`);
  refreshStorefront();
  return { ok: "บันทึกโลโก้และชื่อร้านแล้ว — หน้าร้านอัปเดตทันที" };
}

/** โลโก้ลูกค้าองค์กร (/admin/home/clients): ลำดับ ชื่อ ลิงก์ แสดง/ซ่อน + รูปแบบการแสดงผล · รูปที่ลบออกถูกลบจากที่เก็บไฟล์ด้วย */
export async function saveTrustLogos(f: FormData): Promise<{ ok?: string; error?: string; field?: string }> {
  const admin = await requireAdmin();
  let raw: { logos?: unknown; style?: unknown; drop?: unknown } = {};
  try {
    raw = JSON.parse(String(f.get("data") ?? "{}"));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const list = Array.isArray(raw.logos) ? (raw.logos as Record<string, unknown>[]) : [];
  if (list.length > LOGO_MAX) return { error: `โลโก้ได้สูงสุด ${LOGO_MAX} รายการ` };
  for (let i = 0; i < list.length; i++) {
    const l = list[i] ?? {};
    if (typeof l.key !== "string" || !TRUST_LOGO_RE.test(l.key)) return { error: `โลโก้ลำดับที่ ${i + 1}: รูปไม่ถูกต้อง ลองอัปโหลดใหม่`, field: `logo-${i}` };
    const href = typeof l.href === "string" ? l.href.trim() : "";
    if (href && !/^(\/(?!\/)|https?:\/\/)[^\s"'<>]*$/i.test(href)) return { error: `โลโก้ลำดับที่ ${i + 1}: ลิงก์ต้องขึ้นต้นด้วย / หรือ https://`, field: `href-${i}` };
  }
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { trust: true } });
  const old = parseTrust(s?.trust);
  const next = parseTrust({ ...(s?.trust && typeof s.trust === "object" ? (s.trust as object) : {}), logos: list, logoStyle: raw.style });
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { trust: json(next) } });
  const keep = new Set(next.logos.map((l) => l.key));
  // ลบไฟล์: โลโก้เดิมที่เอาออก + รูปที่อัปโหลดรอบนี้แต่ไม่ได้ใช้ (ลบ/เปลี่ยนก่อนบันทึก) — เฉพาะ trust/… ที่ไม่มีใครใช้อยู่
  const removed = old.logos.filter((l) => !keep.has(l.key)).map((l) => l.key);
  const drop = (Array.isArray(raw.drop) ? raw.drop : []).filter((k): k is string => typeof k === "string" && TRUST_LOGO_RE.test(k) && !keep.has(k) && !removed.includes(k)).slice(0, LOGO_MAX);
  await Promise.all([...removed, ...drop].flatMap((k) => [k, k.replace(/\.webp$/, "-sm.webp")]).map((k) => storage().delete(k).catch(() => {})));
  const added = next.logos.filter((l) => !old.logos.some((o) => o.key === l.key)).length;
  const hidden = next.logos.filter((l) => !l.show).length;
  await logAdmin(admin.id, "HOME", `โลโก้ลูกค้าองค์กร: ${next.logos.length} รายการ (ซ่อน ${hidden})${added ? ` · เพิ่ม ${added}` : ""}${removed.length ? ` · ลบ ${removed.length}` : ""} · ${next.logoStyle.layout === "grid" ? "ตาราง" : `เลื่อน ${next.logoStyle.rows} แถว`} · ขนาด ${next.logoStyle.size.toUpperCase()}`);
  refreshStorefront();
  return { ok: "บันทึกโลโก้ลูกค้าองค์กรแล้ว — หน้าแรกอัปเดตทันที" };
}

/** ไฮไลท์เทศกาล (/admin/home/festivals) — บันทึกทั้ง 12 เทศกาล · รูปการ์ตูนอัปโหลดไว้ก่อนแล้วผ่าน /admin/home/festivals/upload
 *  drop = รูปที่อัปโหลดในรอบนี้แต่ไม่ได้ใช้ → ลบทิ้ง · รูปเดิมที่ถูกเปลี่ยน/เอาออก → ลบทิ้ง */
export async function saveFestivals(f: FormData): Promise<{ ok?: string; error?: string; field?: string; key?: string }> {
  const admin = await requireAdmin();
  const rawText = String(f.get("data") ?? "{}");
  if (rawText.length > 60000) return { error: "ข้อมูลยาวเกินไป" };
  let raw: unknown, drop: unknown;
  try {
    raw = JSON.parse(rawText);
    drop = JSON.parse(String(f.get("drop") ?? "[]"));
  } catch {
    return { error: "ข้อมูลไม่ถูกต้อง ลองโหลดหน้าใหม่" };
  }
  const bad = festivalError(raw);
  if (bad) return { error: bad.msg, field: bad.field, key: bad.key };
  const now = Date.now();
  const cfg = parseFestivals(raw, now);
  const codes = [...new Set(cfg.list.filter((x) => x.on && x.code).map((x) => x.code))];
  if (codes.length) {
    const found = await prisma.coupon.findMany({ where: { code: { in: codes } }, select: { code: true } });
    const miss = codes.find((c) => !found.some((x) => x.code === c));
    if (miss) {
      const fe = cfg.list.find((x) => x.code === miss)!;
      return { error: `${fe.name}: ไม่พบคูปอง ${miss} — สร้างที่เมนูคูปองก่อน หรือเลือก "ไม่ใช้โค้ด"`, field: "fe-code", key: fe.key };
    }
  }
  const old = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { festivals: true } });
  const oldImgs = parseFestivals(old?.festivals, now).list.map((x) => x.img).filter(Boolean);
  const keep = new Set(cfg.list.map((x) => x.img).filter(Boolean));
  const dropped = Array.isArray(drop) ? drop.filter((k): k is string => typeof k === "string" && FEST_IMG_RE.test(k) && !keep.has(k)) : [];
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { festivals: json(compactFestivals(cfg, now)) } });
  const gone = [...oldImgs.filter((k) => !keep.has(k)), ...dropped];
  await Promise.all(gone.flatMap((k) => [k, k.replace(/\.webp$/, "-sm.webp")]).map((k) => storage().delete(k).catch(() => {})));
  const on = cfg.list.filter((x) => x.on);
  await logAdmin(admin.id, "HOME", `ไฮไลท์เทศกาล: ${on.length ? on.map((x) => `${x.name} ${x.start.replace("T", " ")}–${x.end.replace("T", " ")}${x.code ? ` (${x.code})` : ""}`).join(" · ") : "ปิดทุกเทศกาล"}`.slice(0, 900));
  refreshStorefront();
  return { ok: on.length ? `บันทึกแล้ว — เปิดใช้ ${on.length} เทศกาล ระบบจะแสดงเองตามวันที่ตั้งไว้` : "บันทึกแล้ว — ปิดทุกเทศกาล" };
}
