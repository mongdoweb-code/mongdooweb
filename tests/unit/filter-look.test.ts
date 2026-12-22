// หน้าตาตัวกรองสินค้า "โชว์รูมแสงไฟ" (src/lib/filter-look.ts): วงแสงตามสีไฟ · ไอคอนสเปก · ช่วงราคาพิมพ์เอง · กราฟราคา
import assert from "node:assert/strict";
import { binInRange, glowOf, inPriceBounds, ipBadge, isColorSpec, priceHistogram, readPriceBound, specIcon } from "../../src/lib/filter-look";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(glowOf("แสงขาว (6000–6500K)"), "white", "แสงขาว");
eq(glowOf("วอร์มไวท์ (3000–3500K)"), "warm", "วอร์ม");
eq(glowOf("เนเชอรัลไวท์ (4000K)"), "neutral", "เนเชอรัล");
eq(glowOf("RGB เปลี่ยนสี"), "rgb", "RGB");
eq(glowOf("สีเดียว (แดง/เขียว/น้ำเงิน)"), "mono", "สีเดียว");
eq(glowOf("แสงขาว"), "white", "ตัวกรองร้าน");
eq(glowOf("อื่นๆ"), null, "ไม่รู้จัก");
eq(specIcon("ip", "ระดับกันน้ำ"), "shield", "ip");
eq(specIcon("l9ip", "กันน้ำทดสอบ"), "shield", "ชื่อไทย");
eq(specIcon("voltage"), "bolt", "แรงดัน");
eq(specIcon("watt", "กำลังไฟ"), "gauge", "วัตต์");
eq(specIcon("material", "วัสดุ"), "cube", "วัสดุ");
eq(specIcon("xyz", "อะไรก็ได้"), "spec", "ทั่วไป");
eq(isColorSpec("cct", "x"), true, "cct");
eq(isColorSpec("color2", "สีแสง / อุณหภูมิสี"), true, "ชื่อสีแสง");
eq(isColorSpec("ip", "ระดับกันน้ำ"), false, "ไม่ใช่สี");
eq(ipBadge("IP68"), "68", "IP68");
eq(ipBadge("ip 65"), "65", "ip 65");
eq(ipBadge("DC12V"), null, "ไม่ใช่ IP");
eq(readPriceBound("1500"), 1500, "ตัวเลข");
eq(readPriceBound(" 0 "), 0, "ศูนย์");
for (const bad of [undefined, "", "-5", "1.5", "abc", "12345678"]) eq(readPriceBound(bad), null, `ผิด ${bad}`);
eq(inPriceBounds(500, 200, 1500), true, "ในช่วง");
eq(inPriceBounds(1500, 200, 1500), true, "รวมขอบบน");
eq(inPriceBounds(1501, 200, 1500), false, "เกิน");
eq(inPriceBounds(0, null, 1500), false, "สอบถามราคาไม่นับ");
eq(inPriceBounds(0, null, null), true, "ไม่กรอง");
const h = priceHistogram([0, 100, 200, 900, 1000, 5000, 99999], 10)!;
eq(h.counts.reduce((a, b) => a + b, 0), 6, "ไม่นับราคา 0");
eq(h.cap % 500, 0, "เพดานปัด 500");
eq(h.counts[h.counts.length - 1] >= 1, true, "แพงสุดอยู่ช่องสุดท้าย");
eq(priceHistogram([0, 0]), null, "ไม่มีราคา");
eq(binInRange(0, 100, null, null), true, "ไม่ได้เลือก = ทุกช่อง");
eq(binInRange(4, 100, 500, 1000), false, "ช่อง 400–500 ไม่อยู่ใน 500–1000");
eq(binInRange(5, 100, 500, 1000), true, "ช่อง 500–600");
eq(binInRange(10, 100, 500, 1000), false, "ช่อง 1000– ไม่อยู่");
eq(binInRange(30, 100, 3000, null), true, "ไม่มีเพดาน");

console.log(`filter-look: ${n} ผ่าน`);
