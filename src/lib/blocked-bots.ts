// บอทที่ไม่ได้ช่วยให้ลูกค้าเจอร้าน แต่ยิงเว็บหนักจนหน่วง → proxy ตอบ 403 ทันที (ไม่ต้องสร้างหน้า/อ่านฐานข้อมูล)
// ใส่เฉพาะชื่อที่ตรวจจาก log แล้ว — ห้ามใส่บอทค้นหา/แชร์ลิงก์ (Google, Bing, Facebook, LINE)
export const BLOCKED_BOTS = ["SERankingBacklinksBot"];

export function isBlockedBot(userAgent: string | null | undefined) {
  const ua = (userAgent ?? "").toLowerCase();
  return BLOCKED_BOTS.some((b) => ua.includes(b.toLowerCase()));
}
