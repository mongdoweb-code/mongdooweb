// รูปแบบเมนูซ้ายหลังบ้าน (เลือกได้ใน ตั้งค่าร้าน → ShopSetting.adminNavStyle) — ไม่มี import ฝั่ง server ใช้ได้ทั้ง server/client
// classic   = รายการยาวแบบเดิม (หัวข้อกลุ่มสี)
// accordion = แบบ A: 9 กลุ่มพับได้ + ช่องค้นหาเมนู + ย่อเหลือไอคอน (ชี้แล้วเมนูย่อยเด้งออก)
// rail      = แบบ B: แถบไอคอนหมวดแคบ + แผงเมนูย่อยแบ่งหัวข้อ (ซ่อนแผงได้)
// pinned    = แบบ C: "ใช้บ่อย" ที่แต่ละคนปักเอง + กลุ่มพับ + หน้ารวม (ปรับแต่งหน้าร้าน / ตั้งค่า & ระบบ) ที่ /admin/hub/<id>
// เมนูทุกตัวมาจาก ADMIN_MENU (src/lib/admin-menu.ts) — ที่นี่แค่จัดกลุ่มด้วย key; key ที่ไม่ได้จัดกลุ่มไปอยู่กลุ่ม "อื่น ๆ" (ไม่มีเมนูหาย)
import type { AdminMenuItem } from "./admin-menu";

export const NAV_STYLES = ["classic", "accordion", "rail", "pinned"] as const;
export type NavStyle = (typeof NAV_STYLES)[number];
export const NAV_STYLE_LABEL: Record<NavStyle, { name: string; short: string; desc: string }> = {
  classic: { name: "แบบเดิม", short: "รายการยาว", desc: "ทุกเมนูเรียงยาวพร้อมหัวข้อกลุ่มสี (เหมือนที่ใช้อยู่)" },
  accordion: { name: "แบบ A", short: "กลุ่มพับได้", desc: "เหลือ 9 หัวข้อ กดเพื่อกาง · ค้นหาเมนู · ย่อแถบเหลือแต่ไอคอนได้" },
  rail: { name: "แบบ B", short: "แถบไอคอน + แผงย่อย", desc: "ไอคอนหมวดด้านซ้าย + แผงเมนูของหมวดที่เลือก แบ่งหัวข้อย่อย · ซ่อนแผงได้" },
  pinned: { name: "แบบ C", short: "ใช้บ่อย + หน้ารวม", desc: "ปักเมนูที่ใช้บ่อยไว้บนสุด (แต่ละคนเลือกเอง) · ตั้งค่า/ตกแต่งหน้าร้านไปอยู่หน้ารวม" },
};
export const parseNavStyle = (v: unknown): NavStyle => (NAV_STYLES as readonly string[]).includes(String(v)) ? (v as NavStyle) : "classic";

export type HubId = "front" | "settings";
type SecDef = {
  id: string;
  label: string;
  /** ชื่อสั้นใต้ไอคอนในแบบ B */
  short: string;
  icon: string;
  color: string;
  /** แบบ C: กลุ่มนี้เปิดเป็นหน้ารวม /admin/hub/<hub> แทนการกางในแถบ */
  hub?: HubId;
  /** อยู่ส่วนล่างของแถบ (หลังเส้นคั่น) */
  bottom?: boolean;
  /** [key, หัวข้อย่อย] */
  items: [string, string][];
};

export const NAV_SECTION_DEFS: SecDef[] = [
  { id: "dashboard", label: "ภาพรวม", short: "ภาพรวม", icon: "dash", color: "#F26B38", items: [["dashboard", ""]] },
  {
    id: "orders", label: "คำสั่งซื้อ", short: "คำสั่งซื้อ", icon: "orders", color: "#F26B38",
    items: [["orders", "งานขาย"], ["inquiries", "งานขาย"], ["claims", "หลังการขาย"], ["tasks", "หลังการขาย"]],
  },
  {
    id: "products", label: "สินค้า", short: "สินค้า", icon: "products", color: "#2EBD7A",
    items: [
      ["products", "จัดการสินค้า"], ["categories", "จัดการสินค้า"], ["specs", "จัดการสินค้า"],
      ["product-pairs", "ขายและแนะนำ"], ["product-order", "ขายและแนะนำ"], ["notices", "ขายและแนะนำ"],
      ["reviews", "ความเห็นลูกค้า"], ["stock-alerts", "ความเห็นลูกค้า"], ["media", "รูปภาพ"],
    ],
  },
  {
    id: "stock", label: "สต็อก & จัดซื้อ", short: "สต็อก", icon: "stock", color: "#14A38B",
    items: [["stock", "สต็อก"], ["stock-count", "สต็อก"], ["po", "จัดซื้อ"], ["suppliers", "จัดซื้อ"]],
  },
  {
    id: "docs", label: "เอกสารขาย", short: "เอกสาร", icon: "qt", color: "#A78BFA",
    items: [["quotes", "เอกสาร"], ["invoices", "เอกสาร"], ["receipts", "เอกสาร"], ["credit-notes", "เอกสาร"], ["deliveries", "เอกสาร"], ["doc-slips", "รับชำระ"]],
  },
  {
    id: "customers", label: "ลูกค้า & การตลาด", short: "ลูกค้า", icon: "cust", color: "#E0408A",
    items: [["customers", "ลูกค้า"], ["coupons", "การตลาด"]],
  },
  {
    id: "front", label: "หน้าร้าน & เนื้อหา", short: "หน้าร้าน", icon: "home", color: "#4C9AFF", hub: "front",
    items: [
      ["slides", "หน้าแรก"], ["home", "หน้าแรก"], ["home-clients", "หน้าแรก"], ["home-popular", "หน้าแรก"], ["home-why", "หน้าแรก"], ["home-festivals", "หน้าแรก"],
      ["home-brand", "เมนูและท้ายเว็บ"], ["home-nav", "เมนูและท้ายเว็บ"], ["home-mega", "เมนูและท้ายเว็บ"], ["home-footer", "เมนูและท้ายเว็บ"],
      ["pages", "เนื้อหา"], ["projects", "เนื้อหา"], ["videos", "เนื้อหา"], ["posts", "เนื้อหา"],
      ["search", "ค้นหาและ SEO"], ["redirects", "ค้นหาและ SEO"], ["seo", "ค้นหาและ SEO"],
    ],
  },
  {
    id: "reports", label: "รายงาน & บัญชี", short: "รายงาน", icon: "report", color: "#F5B731",
    items: [["reports", "รายงาน"], ["daily", "รายงาน"], ["receivables", "บัญชี"], ["expenses", "บัญชี"], ["wht", "บัญชี"]],
  },
  {
    id: "settings", label: "ตั้งค่า & ระบบ", short: "ตั้งค่า", icon: "settings", color: "#8FA3B8", hub: "settings", bottom: true,
    items: [
      ["settings", "ร้าน"], ["carriers", "ร้าน"], ["login-page", "ร้าน"],
      ["users", "ผู้ใช้และความปลอดภัย"], ["log", "ผู้ใช้และความปลอดภัย"], ["data-requests", "ผู้ใช้และความปลอดภัย"],
      ["line", "ระบบ"], ["system", "ระบบ"], ["backups", "ระบบ"],
    ],
  },
  { id: "help", label: "คู่มือการใช้งาน", short: "คู่มือ", icon: "help", color: "#8FA3B8", bottom: true, items: [["help", ""]] },
  { id: "account", label: "บัญชีของฉัน", short: "บัญชี", icon: "users", color: "#8FA3B8", bottom: true, items: [["account", ""]] },
  { id: "shop", label: "ดูหน้าร้าน", short: "หน้าร้าน↗", icon: "shop", color: "#8FA3B8", bottom: true, items: [["shop", ""]] },
];

/** คำอธิบายสั้นบนการ์ดในหน้ารวม (แบบ C) */
export const HUB_DESC: Record<string, string> = {
  slides: "รูปสไลด์ใหญ่ด้านบนหน้าแรก ข้อความ ปุ่ม ตั้งเวลา",
  home: "ลำดับส่วนต่าง ๆ ของหน้าแรก โลโก้ลูกค้า ตัวเลขความน่าเชื่อถือ",
  "home-clients": "โลโก้ลูกค้าองค์กร ลำดับ ขนาด และเอฟเฟกต์",
  "home-popular": "การ์ดหมวดยอดนิยมบนหน้าแรก",
  "home-why": "ส่วน \"ทำไมต้องมองดูเว็บ\" ข้อความและรูป",
  "home-festivals": "โปรประจำเทศกาล ปีใหม่ สงกรานต์ ลอยกระทง คริสต์มาส ฯลฯ เปิด/ปิดเองตามวัน",
  "home-brand": "โลโก้ร้าน ชื่อร้าน และบรรทัดเล็กใต้ชื่อ",
  "home-nav": "เมนูด้านบนของหน้าร้าน",
  "home-mega": "กล่องแนะนำในเมนูหมวดสินค้า",
  "home-footer": "ลิงก์ ช่องทางติดต่อ และข้อความท้ายเว็บ",
  pages: "หน้าเกี่ยวกับเรา การรับประกัน ความเป็นส่วนตัว และคำถามที่พบบ่อย",
  projects: "ผลงานติดตั้งจริง พร้อมรูปและสินค้าที่ใช้",
  videos: "วิดีโอสินค้าและงานติดตั้ง",
  posts: "บทความ ความรู้ และข่าวสาร",
  search: "คำพ้องความหมาย และสิ่งที่ลูกค้าค้นหา",
  redirects: "ลิงก์เปลี่ยนเส้นทาง และหน้าที่ลูกค้าเปิดไม่เจอ",
  seo: "หัวข้อบน Google รูปและข้อความตอนแชร์ลิงก์ รหัสยืนยันเว็บ",
  settings: "ข้อมูลร้าน บัญชีธนาคาร ค่าส่ง เอกสารขาย รูปแบบเมนู",
  carriers: "บริษัทขนส่ง และลิงก์ติดตามพัสดุ",
  "login-page": "หน้าตาหน้าเข้าสู่ระบบหลังบ้าน",
  users: "เพิ่ม/ปิดบัญชีพนักงาน และสิทธิ์การใช้งาน",
  log: "ใครทำอะไร เมื่อไร ในหลังบ้าน",
  "data-requests": "คำขอดู/ลบข้อมูลส่วนบุคคลของลูกค้า (PDPA)",
  line: "ผู้รับแจ้งเตือนทาง LINE และข้อความทดสอบ",
  system: "สถานะเซิร์ฟเวอร์ ฐานข้อมูล และที่เก็บไฟล์",
  backups: "สำรองข้อมูลรายวัน และดาวน์โหลดไฟล์สำรอง",
};

export type NavLink = AdminMenuItem & { sec: string };
export type NavSection = Omit<SecDef, "items"> & { items: NavLink[] };

/** จัดเมนูที่ผู้ใช้คนนี้เห็น (menuFor) เป็นกลุ่ม — กลุ่มที่ไม่มีเมนูเหลือถูกตัดออก · key ที่ยังไม่ได้จัดอยู่กลุ่ม "อื่น ๆ" */
export function navSections(menu: AdminMenuItem[]): NavSection[] {
  const byKey = new Map(menu.map((m) => [m.key, m]));
  const used = new Set<string>();
  const out: NavSection[] = [];
  for (const d of NAV_SECTION_DEFS) {
    const items: NavLink[] = [];
    for (const [k, sec] of d.items) {
      const m = byKey.get(k);
      if (m) { items.push({ ...m, sec }); used.add(k); }
    }
    if (items.length) out.push({ ...d, items });
  }
  const rest = menu.filter((m) => !used.has(m.key));
  if (rest.length) {
    const i = out.findIndex((s) => s.bottom);
    const other: NavSection = { id: "other", label: "อื่น ๆ", short: "อื่น ๆ", icon: "pages", color: "#8FA3B8", items: rest.map((m) => ({ ...m, sec: "" })) };
    out.splice(i < 0 ? out.length : i, 0, other);
  }
  return out;
}

/** เมนูที่ตรงกับหน้าปัจจุบันที่สุด (href ยาวสุดที่ path ขึ้นต้นด้วย) — /admin ตรงเฉพาะ /admin */
export function activeHref(path: string, hrefs: string[]): string {
  const hit = (h: string) => (h === "/admin" ? path === "/admin" : path === h || path.startsWith(h + "/"));
  return hrefs.filter(hit).reduce((a, h) => (h.length > a.length ? h : a), "");
}

/** แบบ C: เมนูใช้บ่อยเริ่มต้น */
export const PIN_DEFAULT = ["orders", "products", "stock", "quotes", "receipts"];
export const PIN_MAX = 12;
/** null/ไม่ใช่ array = ค่าเริ่มต้น · ตัด key ที่ไม่รู้จัก/ไม่มีสิทธิ์/ซ้ำ/เมนูภายนอก · ≤ PIN_MAX */
export function parseNavPins(raw: unknown, menu: AdminMenuItem[]): string[] {
  const ok = new Set(menu.filter((m) => !m.external).map((m) => m.key));
  const src = Array.isArray(raw) ? raw : PIN_DEFAULT;
  const out: string[] = [];
  for (const k of src) {
    if (typeof k === "string" && ok.has(k) && !out.includes(k)) out.push(k);
    if (out.length >= PIN_MAX) break;
  }
  return out;
}

/** สถานะที่จำในคุกกี้ mdw_admin_nav (ต่อเครื่อง): m1 = แบบ A ย่อเหลือไอคอน · p0 = แบบ B ซ่อนแผงย่อย */
export const NAV_COOKIE = "mdw_admin_nav";
export const parseNavUi = (v: string | undefined) => ({ mini: !!v?.includes("m1"), panel: !v?.includes("p0") });
export const navUiCookie = (ui: { mini: boolean; panel: boolean }) => `${ui.mini ? "m1" : "m0"}${ui.panel ? "p1" : "p0"}`;
