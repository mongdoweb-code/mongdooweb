// ท้ายเว็บ (Footer) ที่ตั้งค่าได้จากหลังบ้าน (/admin/home/footer) — ฟังก์ชันล้วน ใช้ทั้งหน้าร้าน (renderFooter) และตัวแก้ไข (ตัวอย่างสด)
// ค่าเก็บใน ShopSetting.footer · {} หรือค่าผิดรูปแบบ = หน้าตาเดิมทุกอย่าง (ท้ายเว็บต้องแสดงได้เสมอ)
// ข้อมูลติดต่อ (LINE/โทร/อีเมล/เวลาทำการ/ที่อยู่/โซเชียล/เว็บไซต์) ยังแก้ที่ "ตั้งค่าร้าน" เหมือนเดิม — ที่นี่เลือกได้ว่าจะแสดงแถวไหน
// ทุกข้อความ escape ตอนแสดง · ลิงก์รับเฉพาะ / (หน้าในเว็บ), https://, tel:, mailto: · ข้อความนโยบายใช้ [ข้อความ](ลิงก์) ได้

export const FOOTER_HELP: { key: string; label: string; href: string; icon: string; show: boolean }[] = [
  { key: "how-to-order", label: "วิธีสั่งซื้อและชำระเงิน", href: "/how-to-order", icon: "list", show: true },
  { key: "track", label: "แจ้งชำระเงิน / ติดตามพัสดุ", href: "/track", icon: "truck", show: true },
  { key: "quote", label: "ขอใบเสนอราคา", href: "/quote", icon: "file", show: true },
  { key: "faq", label: "คำถามที่พบบ่อย", href: "/faq", icon: "help", show: true },
  { key: "warranty", label: "การรับประกันและเคลม", href: "/warranty", icon: "shield", show: true },
  { key: "about", label: "เกี่ยวกับเรา", href: "/about", icon: "info", show: true },
  { key: "contact", label: "ติดต่อเรา", href: "/contact", icon: "chat", show: true },
  { key: "privacy", label: "นโยบายความเป็นส่วนตัว", href: "/privacy", icon: "lock", show: true },
  { key: "privacy-request", label: "คำขอข้อมูลส่วนบุคคล (PDPA)", href: "/privacy/request", icon: "user", show: true },
  { key: "site-map", label: "แผนผังเว็บไซต์", href: "/site-map", icon: "list", show: true },
  { key: "claim", label: "แจ้งเคลมสินค้า", href: "/claim", icon: "shield", show: false },
  { key: "projects", label: "ผลงานติดตั้ง", href: "/projects", icon: "grid", show: false },
  { key: "blog", label: "บทความ", href: "/blog", icon: "file", show: false },
  { key: "videos", label: "วิดีโอสินค้า", href: "/videos", icon: "play", show: false },
  { key: "psu", label: "คำนวณหม้อแปลงไฟ", href: "/tools/psu-calculator", icon: "bolt", show: false },
];
export const FOOTER_PAY: { key: string; label: string; icon: string; show: boolean }[] = [
  { key: "transfer", label: "โอนผ่านธนาคาร", icon: "bank", show: true },
  { key: "promptpay", label: "QR PromptPay", icon: "qr", show: true },
  { key: "cod", label: "เก็บเงินปลายทาง", icon: "truck", show: false },
  { key: "card", label: "บัตรเครดิต / เดบิต", icon: "card", show: false },
];
export const FOOTER_CONTACT = [
  { key: "line", label: "LINE" },
  { key: "phone", label: "โทร" },
  { key: "email", label: "อีเมล" },
  { key: "hours", label: "เวลาทำการ" },
  { key: "address", label: "ที่อยู่" },
  { key: "taxId", label: "เลขผู้เสียภาษี" },
] as const;
export type ContactKey = (typeof FOOTER_CONTACT)[number]["key"];
/** ไอคอนที่เลือกได้สำหรับลิงก์เพิ่มเอง */
export const FOOTER_ICONS = ["list", "file", "info", "chat", "help", "shield", "truck", "grid", "play", "bolt", "user", "lock", "star", "link"] as const;

export type FooterLink = { key: string; label: string; href: string; icon: string; show: boolean; custom: boolean; newTab: boolean };
export type FooterPay = { key: string; label: string; icon: string; show: boolean };
export type Footer = {
  about: string;
  qr: { show: boolean; title: string; sub: string };
  social: boolean;
  cats: { title: string; mode: "auto" | "pick"; count: number; pick: string[]; more: boolean; moreLabel: string };
  pay: { show: boolean; title: string; items: FooterPay[] };
  help: { title: string; items: FooterLink[] };
  contact: { title: string; rows: Record<ContactKey, boolean> };
  lineBox: { show: boolean; title: string; sub: string; button: string };
  privacy: { show: boolean; title: string; text: string; cookieButton: boolean };
  bottom: { copyright: string; links: { label: string; href: string }[]; showSite: boolean };
};

export const FOOTER_PRIVACY_TEXT =
  "ร้านเก็บข้อมูลชื่อ ที่อยู่ เบอร์โทร และสลิปการโอน เพื่อจัดส่งสินค้าและยืนยันการชำระเงินเท่านั้น ไม่ขายหรือเปิดเผยข้อมูลแก่บุคคลภายนอก คุณขอดู แก้ไข หรือลบข้อมูลได้ที่ [แบบฟอร์มคำขอข้อมูลส่วนบุคคล](/privacy/request) หรือทาง LINE ของร้าน ตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 [อ่านฉบับเต็ม](/privacy)";

export const FOOTER_DEFAULT: Footer = {
  about: "ร้านจำหน่ายไฟ LED สำหรับงานใต้น้ำ สระว่ายน้ำ น้ำพุ สวน และอาคาร คัดสรรสินค้ากันน้ำ ทนทาน พร้อมรับประกัน",
  qr: { show: true, title: "สแกนเพิ่มเพื่อน", sub: "สอบถามสินค้า ขอใบเสนอราคา ตอบไว" },
  social: true,
  cats: { title: "หมวดยอดนิยม", mode: "auto", count: 6, pick: [], more: true, moreLabel: "ดูสินค้าทั้งหมด" },
  pay: { show: true, title: "ช่องทางชำระเงิน", items: FOOTER_PAY.map((p) => ({ ...p })) },
  help: { title: "ช่วยเหลือ", items: FOOTER_HELP.map((h) => ({ ...h, custom: false, newTab: false })) },
  contact: { title: "ติดต่อเรา", rows: { line: true, phone: true, email: true, hours: true, address: true, taxId: true } },
  lineBox: { show: true, title: "เพิ่มเพื่อนทาง LINE", sub: "รับโปรและปรึกษาฟรี", button: "เพิ่มเพื่อน" },
  privacy: { show: true, title: "นโยบายความเป็นส่วนตัว (ฉบับย่อ)", text: FOOTER_PRIVACY_TEXT, cookieButton: true },
  bottom: {
    copyright: "© {year} มองดูเว็บ (MongdoWeb). สงวนลิขสิทธิ์",
    links: [{ label: "ความเป็นส่วนตัว", href: "/privacy" }, { label: "การรับประกัน", href: "/warranty" }, { label: "วิธีสั่งซื้อ", href: "/how-to-order" }],
    showSite: true,
  },
};

export const FOOTER_LIMITS = {
  about: 400, title: 40, label: 60, sub: 80, text: 800, copyright: 140, help: 20, custom: 6, pay: 6, bottomLinks: 6, cats: [3, 12] as const, pick: 12,
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number, d: string) => {
  if (typeof v !== "string") return d;
  const s = v.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return s;
};
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** ลิงก์ที่ยอมรับ: หน้าในเว็บ (/…), https://, tel:, mailto: */
export function safeFooterHref(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, 300);
  return /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+|tel:\+?[\d-]{3,20}|mailto:[^\s"'<>@]+@[^\s"'<>]+)$/i.test(s) ? s : null;
}
const slug = (v: unknown) => (typeof v === "string" && /^[\w-]{1,80}$/.test(v) ? v : null);

export function parseFooter(raw: unknown): Footer {
  const o = obj(typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw);
  const D = FOOTER_DEFAULT, L = FOOTER_LIMITS;
  const qr = obj(o.qr), cats = obj(o.cats), pay = obj(o.pay), help = obj(o.help), contact = obj(o.contact), lineBox = obj(o.lineBox), privacy = obj(o.privacy), bottom = obj(o.bottom);

  // ช่วยเหลือ: ลิงก์ในตัวตามลำดับที่บันทึก (ที่ไม่ได้บันทึกต่อท้ายตามค่าเริ่มต้น) + ลิงก์เพิ่มเอง
  const helpItems: FooterLink[] = [];
  const seen = new Set<string>();
  let customs = 0;
  for (const x of arr(help.items)) {
    const r = obj(x);
    const key = typeof r.key === "string" ? r.key : "";
    if (!key || seen.has(key)) continue;
    const b = FOOTER_HELP.find((h) => h.key === key);
    if (b) {
      seen.add(key);
      helpItems.push({ key, label: text(r.label, L.label, "") || b.label, href: b.href, icon: b.icon, show: bool(r.show, b.show), custom: false, newTab: false });
    } else if (/^c\d{1,3}$/.test(key) && customs < L.custom) {
      const label = text(r.label, L.label, ""), href = safeFooterHref(r.href);
      if (!label || !href) continue;
      seen.add(key);
      customs++;
      helpItems.push({ key, label, href, icon: (FOOTER_ICONS as readonly string[]).includes(r.icon as string) ? (r.icon as string) : "link", show: bool(r.show, true), custom: true, newTab: bool(r.newTab, /^https:/i.test(href)) });
    }
    if (helpItems.length >= L.help) break;
  }
  for (const b of FOOTER_HELP) if (!seen.has(b.key)) helpItems.push({ ...b, custom: false, newTab: false });

  const payItems: FooterPay[] = [];
  const payRaw = arr(pay.items);
  if (payRaw.length) {
    for (const x of payRaw) {
      const r = obj(x);
      const b = FOOTER_PAY.find((p) => p.key === r.key);
      const label = text(r.label, L.label, "") || b?.label || "";
      if (!label || payItems.some((p) => p.key === r.key)) continue;
      const key = b ? b.key : typeof r.key === "string" && /^p\d{1,3}$/.test(r.key) ? r.key : "";
      if (!key) continue;
      payItems.push({ key, label, icon: b?.icon ?? ((["bank", "qr", "truck", "card", "link"] as string[]).includes(r.icon as string) ? (r.icon as string) : "card"), show: bool(r.show, true) });
      if (payItems.length >= L.pay) break;
    }
    for (const b of FOOTER_PAY) if (!payItems.some((p) => p.key === b.key) && payItems.length < L.pay + FOOTER_PAY.length) payItems.push({ ...b, show: false });
  }

  const rows = obj(contact.rows);
  const bLinks: { label: string; href: string }[] = [];
  if (Array.isArray(bottom.links)) {
    for (const x of bottom.links) {
      const r = obj(x);
      const label = text(r.label, L.label, ""), href = safeFooterHref(r.href);
      if (label && href) bLinks.push({ label, href });
      if (bLinks.length >= L.bottomLinks) break;
    }
  }
  const count = Number(cats.count);
  return {
    about: text(o.about, L.about, D.about),
    qr: { show: bool(qr.show, true), title: text(qr.title, L.title, D.qr.title) || D.qr.title, sub: text(qr.sub, L.sub, D.qr.sub) },
    social: bool(o.social, true),
    cats: {
      title: text(cats.title, L.title, D.cats.title) || D.cats.title,
      mode: cats.mode === "pick" ? "pick" : "auto",
      count: Number.isFinite(count) ? Math.min(L.cats[1], Math.max(L.cats[0], Math.round(count))) : D.cats.count,
      pick: [...new Set(arr(cats.pick).map(slug).filter((s): s is string => !!s))].slice(0, L.pick),
      more: bool(cats.more, true),
      moreLabel: text(cats.moreLabel, L.title, D.cats.moreLabel) || D.cats.moreLabel,
    },
    pay: { show: bool(pay.show, true), title: text(pay.title, L.title, D.pay.title) || D.pay.title, items: payRaw.length ? payItems : D.pay.items.map((p) => ({ ...p })) },
    help: { title: text(help.title, L.title, D.help.title) || D.help.title, items: helpItems },
    contact: {
      title: text(contact.title, L.title, D.contact.title) || D.contact.title,
      rows: Object.fromEntries(FOOTER_CONTACT.map((c) => [c.key, bool(rows[c.key], true)])) as Record<ContactKey, boolean>,
    },
    lineBox: {
      show: bool(lineBox.show, true), title: text(lineBox.title, L.title, D.lineBox.title) || D.lineBox.title,
      sub: text(lineBox.sub, L.sub, D.lineBox.sub), button: text(lineBox.button, 24, D.lineBox.button) || D.lineBox.button,
    },
    privacy: {
      show: bool(privacy.show, true), title: text(privacy.title, L.label, D.privacy.title) || D.privacy.title,
      text: text(privacy.text, L.text, D.privacy.text) || D.privacy.text, cookieButton: bool(privacy.cookieButton, true),
    },
    bottom: {
      copyright: text(bottom.copyright, L.copyright, D.bottom.copyright),
      links: Array.isArray(bottom.links) ? bLinks : D.bottom.links.map((l) => ({ ...l })),
      showSite: bool(bottom.showSite, true),
    },
  };
}

export const isFooterDefault = (f: Footer) => JSON.stringify(f) === JSON.stringify(parseFooter({}));

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** ข้อความที่มี [ข้อความ](ลิงก์) → HTML (escape ทุกอย่าง · ลิงก์ไม่ปลอดภัย = แสดงเป็นข้อความธรรมดา) */
export function linkText(s: string): string {
  let out = "", last = 0;
  for (const m of s.matchAll(/\[([^\]\n]{1,80})\]\(([^)\s]{1,300})\)/g)) {
    out += esc(s.slice(last, m.index));
    const href = safeFooterHref(m[2]);
    out += href ? `<a href="${esc(href)}"${/^https:/i.test(href) ? ' target="_blank" rel="noopener"' : ""}>${esc(m[1])}</a>` : esc(m[1]);
    last = (m.index ?? 0) + m[0].length;
  }
  return out + esc(s.slice(last));
}
/** {year} → ปี ค.ศ. ปัจจุบัน */
export const copyrightText = (s: string, year: number) => s.replace(/\{year\}/g, String(year));

/** ข้อผิดพลาดที่ต้องแก้ก่อนบันทึก (ตรวจจากค่าที่ส่งมาก่อนทำความสะอาด เพื่อไม่ตัดทิ้งเงียบ ๆ) */
export function footerError(raw: unknown): { field: string; msg: string } | null {
  const o = obj(raw);
  const help = arr(obj(o.help).items).map(obj).filter((r) => typeof r.key === "string" && /^c\d+$/.test(r.key as string));
  if (help.length > FOOTER_LIMITS.custom) return { field: "help", msg: `ลิงก์เพิ่มเองได้สูงสุด ${FOOTER_LIMITS.custom} รายการ` };
  for (const r of help) {
    if (!text(r.label, FOOTER_LIMITS.label, "")) return { field: `help-label-${r.key}`, msg: "กรอกชื่อลิงก์ที่เพิ่มเอง" };
    if (!safeFooterHref(r.href)) return { field: `help-href-${r.key}`, msg: `ลิงก์ “${String(r.label).slice(0, 30)}” ต้องขึ้นต้นด้วย / (หน้าในเว็บ) https:// tel: หรือ mailto:` };
  }
  for (const [i, x] of arr(obj(o.bottom).links).map(obj).entries()) {
    if (!text(x.label, FOOTER_LIMITS.label, "")) return { field: `bottom-label-${i}`, msg: "กรอกชื่อลิงก์แถบล่าง" };
    if (!safeFooterHref(x.href)) return { field: `bottom-href-${i}`, msg: `ลิงก์แถบล่าง “${String(x.label).slice(0, 30)}” ไม่ถูกต้อง` };
  }
  const cats = obj(o.cats);
  if (cats.mode === "pick" && !arr(cats.pick).length) return { field: "cats", msg: "เลือกหมวดที่จะแสดงอย่างน้อย 1 หมวด (หรือเลือก “อัตโนมัติ”)" };
  return null;
}
