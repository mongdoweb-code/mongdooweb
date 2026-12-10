// แท็บหมวดของหน้าตั้งค่าร้าน — ใช้ร่วมกันระหว่างหน้า server (เลือกแท็บจาก ?tab=) และตัวสลับแท็บฝั่งเบราว์เซอร์
// แต่ละกล่องในหน้าใส่ data-set-tab="<key>" (หลายแท็บคั่นด้วยช่องว่าง) — กล่องที่ไม่ตรงแท็บถูกซ่อนด้วย CSS
export const SET_TABS = [
  { key: "shop", label: "ร้านค้า", desc: "ชื่อร้าน ที่อยู่ เบอร์โทร LINE และโซเชียล" },
  { key: "pay", label: "ชำระเงิน", desc: "บัญชีรับโอน พร้อมเพย์ การตรวจสลิป และเก็บเงินปลายทาง" },
  { key: "ship", label: "จัดส่ง", desc: "ค่าส่งตามยอด น้ำหนัก พื้นที่ห่างไกล และรับที่ร้าน" },
  { key: "front", label: "หน้าร้าน", desc: "แถบประกาศ ป้ายบนการ์ด Data Sheet ลายน้ำ ฟอนต์ และสี" },
  { key: "docs", label: "เอกสารขาย", desc: "ภาษี โลโก้ เลขที่ เงื่อนไข ลายเซ็น และหน้าตาเอกสาร" },
  { key: "notify", label: "แจ้งเตือน", desc: "งานอัตโนมัติ LINE และรหัสวิเคราะห์ GA4 / Pixel" },
  { key: "email", label: "อีเมล", desc: "อีเมลแจ้งลูกค้า ส่งทดสอบ และประวัติการส่ง" },
  { key: "admin", label: "หลังบ้าน", desc: "เมนูด้านซ้าย หน้าเข้าสู่ระบบ ผู้ใช้ และสถานะระบบ" },
] as const;

export type SetTab = (typeof SET_TABS)[number]["key"] | "all";

export const SET_TAB_DEFAULT: SetTab = "shop";

export function parseSetTab(v: unknown): SetTab {
  const s = typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : "";
  return s === "all" || SET_TABS.some((t) => t.key === s) ? (s as SetTab) : SET_TAB_DEFAULT;
}
