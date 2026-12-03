// รูปหน้ารายการค่าส่ง (SKU "Shipping") ในเอกสารขายและคำสั่งซื้อเว็บ
// ตั้งค่าร้าน ShopSetting.shipLineImg: null = รูปรถขนส่งเริ่มต้น · "" = ไม่แสดงทั้งร้าน · storage key = รูปที่อัปโหลดเอง
// แต่ละรายการในเอกสาร: ไม่ได้เลือกรูป (image = null) และสินค้าค่าส่งไม่มีรูป → ใช้รูปนี้ · "ไม่แสดงรูป" (image = "") ลบเฉพาะใบนั้น
export const SHIP_LINE_IMG = "/img/doc-truck.png";
export const isShipSku = (sku: string | null | undefined) => /^shipping$/i.test((sku ?? "").trim());
/** ลิงก์รูปค่าส่งของร้าน ("" = ปิด) — mediaUrl ส่งเข้ามาเพื่อให้ไฟล์นี้ใช้ฝั่ง client ได้ */
export function shipImgUrl(v: string | null | undefined, mediaUrl: (key: string) => string | null): string {
  if (v == null) return SHIP_LINE_IMG;
  if (v === "") return "";
  return mediaUrl(v) ?? SHIP_LINE_IMG;
}
export type ShipImgMode = "truck" | "custom" | "off";
export const shipImgMode = (v: string | null | undefined): ShipImgMode => (v == null ? "truck" : v === "" ? "off" : "custom");
