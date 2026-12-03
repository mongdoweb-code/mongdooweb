// รูปเริ่มต้นของรายการค่าส่ง (SKU "Shipping") ในเอกสารขาย = รูปรถขนส่ง
// ใช้เมื่อรายการยังไม่ได้เลือกรูป (image = null) และสินค้าค่าส่งไม่มีรูปของตัวเอง · ลบได้ด้วย "ไม่แสดงรูป" (image = "")
export const SHIP_LINE_IMG = "/img/doc-truck.png";
export const isShipSku = (sku: string | null | undefined) => /^shipping$/i.test((sku ?? "").trim());
