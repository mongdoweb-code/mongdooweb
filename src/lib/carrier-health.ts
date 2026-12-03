// ตรวจลิงก์ติดตามพัสดุของขนส่งอัตโนมัติ (งานประจำวัน /api/cron/daily + ปุ่ม "ตรวจลิงก์ตอนนี้" ในหลังบ้าน)
// เปิดลิงก์ด้วยเลขพัสดุตัวอย่าง ตาม redirect เอง (สูงสุด 5 ครั้ง) แล้วสรุปผล:
//   ok      = เปิดได้ (2xx/3xx) บนเว็บเดิม
//   moved   = เปิดได้แต่ถูกพาไปเว็บอื่น (โดเมนใหม่) → เสนอแม่แบบลิงก์ใหม่ให้กดใช้ 1 คลิก
//   broken  = ไม่มีเว็บนี้แล้ว (DNS), ปฏิเสธการเชื่อมต่อ, ใบรับรองผิด, 404/410 หรือ 5xx → เสนอลิงก์ใหม่ถ้ารู้
//   unknown = เว็บขนส่งกันบอท (403/429), หมดเวลา หรือการเชื่อมต่อถูกตัด — ไม่แจ้งเตือน (ให้กดทดสอบเอง)
// แจ้งเตือน LINE + กระดิ่งเมื่อ "ย้ายเว็บ" หรือ "เสียติดกัน ≥ 2 ครั้ง" (กันแจ้งผิดตอนเว็บขนส่งล่มชั่วคราว) — แจ้งครั้งเดียวต่อปัญหา
import "server-only";
import { logAdmin } from "@/lib/admin-log";
import {
  ALERT_AFTER, HEALTH_LABEL, KNOWN_MOVES, fillTrackUrl, needsAttention, parseCarriers, parseHealth, sampleOf, suggestTemplate, templateHost,
  type Carrier, type CarrierHealth, type CarrierHealthRow,
} from "@/lib/carriers";
import { notifyShop, siteUrl } from "@/lib/line";
import { prisma } from "@/lib/prisma";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const TIMEOUT_MS = 12_000;

/** โดเมนหลัก (ตัด www. และ subdomain ทั่วไป) — th.kex-express.com กับ kex-express.com ถือเป็นเว็บเดียวกัน */
function siteOf(host: string) {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  if (parts.length <= 2) return parts.join(".");
  const tail2 = parts.slice(-2).join(".");
  // co.th / com.sg / … → เอา 3 ส่วนท้าย
  return /^(co|com|net|org|ac|go|in)\.[a-z]{2}$/.test(tail2) ? parts.slice(-3).join(".") : tail2;
}

const errCode = (e: unknown): string => {
  const x = e as { name?: string; code?: string; cause?: { code?: string; name?: string } };
  return x?.cause?.code ?? x?.code ?? x?.cause?.name ?? x?.name ?? "ERROR";
};

type Probe = { code: number; finalUrl: string; err?: string };

async function probe(url: string): Promise<Probe> {
  let cur = url;
  for (let hop = 0; hop < 6; hop++) {
    let res: Response;
    try {
      res = await fetch(cur, {
        method: "GET", redirect: "manual", cache: "no-store",
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,*/*;q=0.8", "accept-language": "th,en;q=0.8" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      return { code: 0, finalUrl: cur, err: errCode(e) };
    }
    res.body?.cancel().catch(() => {});
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      try {
        cur = new URL(loc, cur).toString();
      } catch {
        return { code: res.status, finalUrl: cur };
      }
      continue;
    }
    return { code: res.status, finalUrl: cur };
  }
  return { code: 310, finalUrl: cur, err: "TOO_MANY_REDIRECTS" };
}

const DEAD_ERRORS = /ENOTFOUND|ECONNREFUSED|CERT|SSL|TLS|ERR_TLS|UNABLE_TO_VERIFY|DEPTH_ZERO|EPROTO|ERR_INVALID_URL/i;

/** ตรวจขนส่งรายเดียว (ไม่บันทึก) */
export async function checkCarrier(c: Carrier, prev?: CarrierHealthRow | null): Promise<CarrierHealthRow> {
  const sample = sampleOf(c);
  const p = await probe(fillTrackUrl(c.url, sample));
  const now = new Date().toISOString();
  const host = templateHost(c.url);
  let status: CarrierHealthRow["status"];
  let note: string;
  if (p.code === 0) {
    if (p.err && DEAD_ERRORS.test(p.err)) {
      status = "broken";
      note = /ENOTFOUND/i.test(p.err) ? `ไม่พบเว็บ ${host} แล้ว (โดเมนอาจถูกยกเลิก/ย้าย)` : `เชื่อมต่อ ${host} ไม่ได้ (${p.err})`;
    } else {
      status = "unknown";
      note = /timeout|abort/i.test(p.err ?? "") ? "เว็บขนส่งตอบช้าเกินไป — ลองกดทดสอบเอง" : `เชื่อมต่อถูกตัด (${p.err}) — เว็บขนส่งอาจกันการตรวจอัตโนมัติ`;
    }
  } else if (p.code === 404 || p.code === 410) {
    status = "broken";
    note = `หน้าติดตามพัสดุไม่มีแล้ว (HTTP ${p.code})`;
  } else if (p.code >= 500) {
    status = "broken";
    note = `เว็บขนส่งขัดข้อง (HTTP ${p.code})`;
  } else if (p.code >= 400) {
    status = "unknown";
    note = `เว็บขนส่งไม่อนุญาตให้ตรวจอัตโนมัติ (HTTP ${p.code}) — ลองกดทดสอบเอง`;
  } else if (p.code >= 300) {
    status = "unknown";
    note = "ถูกพาไปหน้าอื่นหลายทอดเกินไป — ลองกดทดสอบเอง";
  } else {
    let finalHost = "";
    try { finalHost = new URL(p.finalUrl).hostname; } catch { /* ไม่ใช่ URL */ }
    if (finalHost && siteOf(finalHost) !== siteOf(host)) {
      status = "moved";
      note = `เว็บเดิมพาไปที่ ${finalHost.replace(/^www\./, "")}`;
    } else {
      status = "ok";
      note = `เปิดได้ (HTTP ${p.code})`;
    }
  }
  // โดเมนที่รู้แล้วว่าย้าย/เลิกใช้ (เช่น kerryexpress.com) และเปิดไม่ได้ = เสีย แม้เครือข่ายจะตอบแบบกำกวม
  const known = KNOWN_MOVES.find((m) => m.from.test(host));
  if (known && status === "unknown") {
    status = "broken";
    note = `${known.note} — ลิงก์เดิมเปิดไม่ได้แล้ว`;
  }
  const bad = status === "broken" || status === "moved";
  const samePrev = prev && prev.url === c.url ? prev : null;
  const fails = status === "broken" ? (samePrev?.status === "broken" ? samePrev.fails + 1 : 1) : 0;
  const sug = bad ? suggestTemplate(c, { finalUrl: status === "moved" ? p.finalUrl : undefined, sample }) : null;
  return {
    status, code: p.code, at: now, fails, note, url: c.url,
    ...(bad ? { since: samePrev && samePrev.status === status && samePrev.since ? samePrev.since : now } : {}),
    ...(sug ? { suggest: sug.url, suggestWhy: sug.why } : {}),
  };
}

/** ตรวจทุกขนส่ง (หรือเฉพาะ id) แล้วบันทึกผล · แจ้ง LINE เมื่อพบปัญหาใหม่ที่ต้องแก้ */
export async function runCarrierCheck(opts: { ids?: string[]; by?: string | null; notify?: boolean } = {}) {
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { carriers: true, carrierHealth: true } });
  const { list } = parseCarriers(s?.carriers);
  const before = parseHealth(s?.carrierHealth);
  const targets = list.filter((c) => (opts.ids ? opts.ids.includes(c.id) : true));
  const results = await Promise.all(targets.map(async (c) => [c, await checkCarrier(c, before.rows[c.id])] as const));

  const rows: CarrierHealth["rows"] = {};
  for (const c of list) if (before.rows[c.id]) rows[c.id] = before.rows[c.id]; // ตัดผลของขนส่งที่ลบไปแล้ว
  for (const [c, r] of results) rows[c.id] = r;
  const health: CarrierHealth = { checkedAt: opts.ids ? before.checkedAt ?? new Date().toISOString() : new Date().toISOString(), rows };
  await prisma.shopSetting.update({ where: { id: "shop" }, data: { carrierHealth: health } });

  // ปัญหาใหม่ = ตอนนี้ต้องแจ้ง แต่ผลก่อนหน้ายังไม่ถึงเกณฑ์แจ้ง (แจ้งครั้งเดียวต่อปัญหา)
  const fresh = results.filter(([c, r]) => {
    const prev = before.rows[c.id];
    return needsAttention(r, c) && !(prev && prev.url === c.url && needsAttention(prev, c) && prev.status === r.status);
  });
  if (fresh.length && opts.notify !== false) {
    const lines = [
      "🚚 ลิงก์ติดตามพัสดุมีปัญหา",
      ...fresh.map(([c, r]) => `• ${c.name}: ${HEALTH_LABEL[r.status]} — ${r.note}${r.suggest ? `\n  แนะนำลิงก์ใหม่: ${r.suggest}` : ""}`),
      "",
      `ตรวจ/แก้ลิงก์: ${siteUrl()}/admin/settings/carriers`,
    ];
    await notifyShop(lines.join("\n")).catch(() => null);
  }
  const counts = results.reduce<Record<string, number>>((a, [, r]) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
  await logAdmin(
    opts.by ?? null, "CARRIER",
    `ตรวจลิงก์ติดตามพัสดุ ${results.length} ราย: ` +
      Object.entries(counts).map(([k, n]) => `${HEALTH_LABEL[k as keyof typeof HEALTH_LABEL]} ${n}`).join(" · ") +
      (fresh.length ? ` · แจ้งเตือน ${fresh.map(([c]) => c.name).join(", ")}` : ""),
  );
  return { health, results: results.map(([c, r]) => ({ id: c.id, name: c.name, ...r })), alerted: fresh.map(([c]) => c.name), alertAfter: ALERT_AFTER };
}

/** ตรวจวันละครั้งจากงานประจำวัน (ข้ามถ้าตรวจไปแล้วภายใน 20 ชม.) */
export async function dailyCarrierCheck() {
  const s = await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { carrierHealth: true } });
  const h = parseHealth(s?.carrierHealth);
  if (h.checkedAt && Date.now() - new Date(h.checkedAt).getTime() < 20 * 3600e3) return { status: "already-checked" as const };
  const r = await runCarrierCheck({ by: null });
  return { status: "checked" as const, alerted: r.alerted };
}
