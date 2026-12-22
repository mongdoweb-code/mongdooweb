// หน้าตาตัวกรองสินค้า "โชว์รูมแสงไฟ" (แบบ C) — ฟังก์ชันล้วน ใช้ได้ทั้ง server/client
// ไอคอน, วงแสงตามสีไฟ, กราฟแท่งราคา, ช่วงราคากำหนดเอง (?pmin=&pmax=)

/** path ของไอคอน (viewBox 24, stroke) */
export const FILTER_ICON = {
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12 4 7.5"/>',
  truck: '<rect x="2" y="6" width="12" height="10" rx="1"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  pool: '<path d="M3 17c2 0 2-1.5 4.5-1.5S9.5 17 12 17s2.5-1.5 4.5-1.5S19 17 21 17"/><path d="M8 14V5a2 2 0 0 1 4 0M14 14V5a2 2 0 0 1 4 0M8 9h6"/>',
  fish: '<path d="M3 12c3-4 8-5 12-3l4-3v12l-4-3c-4 2-9 1-12-3z"/><circle cx="8" cy="11" r=".8"/>',
  fountain: '<path d="M12 21v-9M12 12c-1-4-4-6-7-6M12 12c1-4 4-6 7-6M12 12V4"/><path d="M5 21h14"/>',
  leaf: '<path d="M12 21v-7M12 14c-4 0-6-3-6-6 3 0 6 2 6 6zM12 14c4 0 6-3 6-6-3 0-6 2-6 6z"/><path d="M6 21h12"/>',
  beam: '<path d="M12 4v4M5 20l7-12 7 12"/><path d="M8 20h8"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  spec: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
} as const;
export type FilterIcon = keyof typeof FILTER_ICON;

/** ไอคอนของตัวเลือกการใช้งาน */
export const USE_ICON: Record<string, FilterIcon> = { pool: "pool", pond: "fish", fountain: "fountain", garden: "leaf" };

/** ไอคอนของสเปกตามรหัส/ชื่อ (สเปกที่ร้านเพิ่มเองได้ไอคอนทั่วไป) */
export function specIcon(code: string, label = ""): FilterIcon {
  const s = `${code} ${label}`.toLowerCase();
  if (/\bip\b|กันน้ำ/.test(s)) return "shield";
  if (/volt|แรงดัน/.test(s)) return "bolt";
  if (/watt|กำลังไฟ|วัตต์/.test(s)) return "gauge";
  if (/material|วัสดุ/.test(s)) return "cube";
  if (/beam|มุมแสง/.test(s)) return "beam";
  if (/cct|สีแสง|อุณหภูมิสี/.test(s)) return "sun";
  if (/size|length|ขนาด|ยาว/.test(s)) return "ruler";
  return "spec";
}

/** สเปกที่เป็นเรื่อง "สีแสง" — รวมไว้แท็บเดียวกับตัวกรองสีแสงของร้าน (ไม่ให้มีสองแท็บซ้ำกัน) */
export const isColorSpec = (code: string, label: string) => code === "cct" || /สีแสง|อุณหภูมิสี/.test(label);

export type Glow = "white" | "warm" | "neutral" | "rgb" | "mono";
/** วงแสงตามชื่อสีไฟ — ไม่รู้จัก = null (ใช้ไอคอนแทน) */
export function glowOf(label: string): Glow | null {
  const s = label.toLowerCase();
  if (/rgb|เปลี่ยนสี/.test(s)) return "rgb";
  if (/วอร์ม|warm|2700|3000|3500/.test(s)) return "warm";
  if (/เนเชอรัล|natural|neutral|4000/.test(s)) return "neutral";
  if (/สีเดียว|แดง|เขียว|น้ำเงิน|mono/.test(s)) return "mono";
  if (/ขาว|white|6000|6500|daylight/.test(s)) return "white";
  return null;
}

/** ตัวเลขบนโล่กันน้ำ: "IP68" → "68" */
export const ipBadge = (v: string) => /^ip\s*(\d{2})/i.exec(v.trim())?.[1] ?? null;

/** ขอบเขตราคาที่ลูกค้าพิมพ์เอง (บาท, จำนวนเต็ม 0–9,999,999) — อื่นๆ = null */
export function readPriceBound(v: string | undefined): number | null {
  if (!v || !/^\d{1,7}$/.test(v.trim())) return null;
  return Number(v.trim());
}

/** ราคาอยู่ในช่วงที่พิมพ์เอง (สินค้า "สอบถามราคา" = ราคา 0 ไม่นับ) */
export function inPriceBounds(price: number, min: number | null, max: number | null) {
  if (min == null && max == null) return true;
  if (!(price > 0)) return false;
  return (min == null || price >= min) && (max == null || price <= max);
}

/** กราฟแท่งราคา: แบ่ง 0 → เพดาน (ปัด 500 ของ percentile 95) เป็น bins ช่อง · ช่องสุดท้ายรวมที่แพงกว่าเพดาน */
export function priceHistogram(prices: number[], bins = 24) {
  const ps = prices.filter((p) => p > 0).sort((a, b) => a - b);
  if (!ps.length) return null;
  const p95 = ps[Math.min(ps.length - 1, Math.floor(ps.length * 0.95))];
  const cap = Math.max(500, Math.ceil(p95 / 500) * 500);
  const step = cap / bins;
  const counts = Array.from({ length: bins }, () => 0);
  for (const p of ps) counts[Math.min(bins - 1, Math.floor(p / step))]++;
  return { counts, step, cap, peak: Math.max(...counts) };
}

/** ช่องกราฟที่อยู่ในช่วงราคาที่เลือก [lo, hi) — ไม่ได้เลือก = ทุกช่อง */
export function binInRange(i: number, step: number, lo: number | null, hi: number | null) {
  if (lo == null && hi == null) return true;
  const a = i * step;
  const b = a + step;
  return (hi == null || a < hi) && (lo == null || b > lo);
}
