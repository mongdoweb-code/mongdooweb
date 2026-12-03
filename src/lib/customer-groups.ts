// กลุ่มลูกค้าอัตโนมัติ (หน้า /admin/customers) — ฟังก์ชันล้วน ใช้ได้ทั้ง server และทดสอบ
//   vip     = ยอดซื้อรวม ≥ ฿10,000
//   regular = ซื้อ (คำสั่งซื้อที่ชำระแล้ว + ใบเสร็จนอกคำสั่งซื้อ) ≥ 3 ครั้ง
//   new     = เพิ่มเข้าระบบใน 30 วันล่าสุด
//   sleep   = เคยซื้อ แต่ซื้อล่าสุดเกิน 90 วัน
//   owe     = มีใบแจ้งหนี้ค้างชำระ
export const GROUP_RULES = { vipSatang: 10_000_00, regularTimes: 3, newDays: 30, sleepDays: 90 } as const;

export const CUSTOMER_GROUPS = [
  { key: "vip", label: "VIP", short: "VIP", hint: "ซื้อรวม ≥ ฿10,000" },
  { key: "regular", label: "ลูกค้าประจำ", short: "ประจำ", hint: "ซื้อ ≥ 3 ครั้ง" },
  { key: "new", label: "ลูกค้าใหม่", short: "ใหม่", hint: "30 วันล่าสุด" },
  { key: "sleep", label: "ไม่ได้ซื้อนาน", short: "ไม่ได้ซื้อนาน", hint: "เกิน 90 วัน" },
  { key: "owe", label: "ค้างชำระ", short: "ค้างชำระ", hint: "มีใบแจ้งหนี้ค้าง" },
] as const;
export type GroupKey = (typeof CUSTOMER_GROUPS)[number]["key"];
export const isGroupKey = (v: string): v is GroupKey => CUSTOMER_GROUPS.some((g) => g.key === v);

export type GroupInput = { createdAt: Date; stats: { spendSatang: number; orders: number; receipts: number; lastAt: Date | null; oweSatang: number } };

const DAY = 864e5;
export function groupsOf(c: GroupInput, now = Date.now()): GroupKey[] {
  const s = c.stats, out: GroupKey[] = [];
  if (s.spendSatang >= GROUP_RULES.vipSatang) out.push("vip");
  if (s.orders + s.receipts >= GROUP_RULES.regularTimes) out.push("regular");
  if (now - c.createdAt.getTime() <= GROUP_RULES.newDays * DAY) out.push("new");
  if (s.lastAt && now - s.lastAt.getTime() > GROUP_RULES.sleepDays * DAY) out.push("sleep");
  if (s.oweSatang > 0) out.push("owe");
  return out;
}
export const inGroup = (c: GroupInput, g: GroupKey | "", now = Date.now()) => !g || groupsOf(c, now).includes(g);

/** จำนวนวันที่ผ่านมา (ปัดลง) — null = ไม่เคยซื้อ */
export const daysAgo = (d: Date | null, now = Date.now()) => (d ? Math.max(0, Math.floor((now - d.getTime()) / DAY)) : null);
export const agoText = (n: number | null) => (n == null ? "" : n === 0 ? "วันนี้" : n === 1 ? "เมื่อวาน" : n < 60 ? `${n} วันก่อน` : n < 365 ? `${Math.floor(n / 30)} เดือนก่อน` : `${Math.floor(n / 365)} ปีก่อน`);

const PREFIX = /^(บริษัท|บจก\.?|หจก\.?|ห้างหุ้นส่วนจำกัด|ห้างหุ้นส่วน|ร้าน|คุณ|นาย|นางสาว|นาง|น\.ส\.|ดร\.)\s*/;
/** ตัวอักษรในวงกลมรูปย่อ: ตัดคำนำหน้า, สระหน้า (เ แ โ ใ ไ) ให้ติดพยัญชนะถัดไป */
export function initialOf(name: string) {
  let n = name.trim();
  for (let i = 0; i < 3 && PREFIX.test(n); i++) n = n.replace(PREFIX, "").trim();
  if (!n) n = name.trim();
  const ch = [...n];
  if (!ch.length) return "?";
  if (/[เแโใไ]/.test(ch[0]) && ch[1]) return ch[0] + ch[1];
  return /[a-z]/.test(ch[0]) ? ch[0].toUpperCase() : ch[0];
}
/** สีวงกลม 0–5 จาก id (คงที่ต่อลูกค้า) */
export function toneOf(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}
