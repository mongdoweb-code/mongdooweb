// ท้ายเว็บ (src/lib/footer.ts): ค่าเริ่มต้น · ตรวจลิงก์ · เรียง/ซ่อน · หมวดเลือกเอง · ข้อความลิงก์ปลอดภัย
import assert from "node:assert/strict";
import { FOOTER_DEFAULT, FOOTER_HELP, copyrightText, footerError, isFooterDefault, linkText, parseFooter, safeFooterHref } from "../../src/lib/footer";

let n = 0;
const ok = (v: unknown, m: string) => { assert.ok(v, m); n++; };
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(parseFooter({}), FOOTER_DEFAULT, "{} = ค่าเดิม");
eq(parseFooter("ผิด"), FOOTER_DEFAULT, "JSON ผิด = ค่าเดิม");
ok(isFooterDefault(parseFooter(null)), "null = ค่าเดิม");
eq(FOOTER_DEFAULT.help.items.filter((h) => h.show).map((h) => h.href), ["/how-to-order", "/track", "/quote", "/faq", "/warranty", "/about", "/contact", "/privacy", "/privacy/request", "/site-map"], "ลิงก์ช่วยเหลือเดิม");
eq([safeFooterHref("/a/b"), safeFooterHref("https://x.co/a"), safeFooterHref("tel:080-884-9597"), safeFooterHref("mailto:a@b.co")], ["/a/b", "https://x.co/a", "tel:080-884-9597", "mailto:a@b.co"], "ลิงก์ที่ใช้ได้");
eq([safeFooterHref("//evil.com"), safeFooterHref("javascript:alert(1)"), safeFooterHref("http://x.co"), safeFooterHref('/a"b')], [null, null, null, null], "ลิงก์อันตราย/ไม่ปลอดภัย");

// เรียง + ซ่อน + เปลี่ยนชื่อ + ลิงก์เอง · ที่ไม่ได้บันทึกต่อท้าย · ลิงก์เองผิด = ตัดทิ้ง
const f = parseFooter({ help: { items: [
  { key: "contact", label: "คุยกับเรา", show: true },
  { key: "track", show: false },
  { key: "c1", label: "Shopee", href: "https://shopee.co.th/mongdoweb", icon: "star" },
  { key: "c2", label: "ผิด", href: "javascript:x" },
  { key: "evil", label: "x", href: "/x" },
] } });
eq(f.help.items.slice(0, 3).map((h) => [h.key, h.label, h.show]), [["contact", "คุยกับเรา", true], ["track", "แจ้งชำระเงิน / ติดตามพัสดุ", false], ["c1", "Shopee", true]], "ลำดับ/ชื่อ/ซ่อน");
eq(f.help.items.find((h) => h.key === "c1")?.newTab, true, "ลิงก์ภายนอก = แท็บใหม่");
eq(f.help.items.length, FOOTER_HELP.length + 1, "ลิงก์ในตัวครบ + ลิงก์เอง 1 · ตัดลิงก์ผิด/ไม่รู้จัก");
eq(footerError({ help: { items: [{ key: "c1", label: "a", href: "javascript:x" }] } })?.field, "help-href-c1", "แจ้งลิงก์ผิด (ไม่ตัดเงียบ)");
eq(footerError({ help: { items: [{ key: "c1", label: "", href: "/x" }] } })?.field, "help-label-c1", "แจ้งชื่อว่าง");
eq(footerError({ cats: { mode: "pick", pick: [] } })?.field, "cats", "เลือกเองต้องมีหมวด");
eq(footerError({ bottom: { links: [{ label: "x", href: "ftp://a" }] } })?.field, "bottom-href-0", "ลิงก์แถบล่างผิด");
eq(footerError(FOOTER_DEFAULT), null, "ค่าเดิมผ่าน");

const c = parseFooter({ cats: { mode: "pick", pick: ["pool-light", "pool-light", "bad slug!", "garden-light"], count: 99 } });
eq([c.cats.mode, c.cats.pick, c.cats.count], ["pick", ["pool-light", "garden-light"], 12], "หมวดเลือกเอง: ไม่ซ้ำ ตัด slug ผิด จำนวนจำกัด 3–12");
eq(parseFooter({ cats: { count: 1 } }).cats.count, 3, "จำนวนต่ำสุด 3");
eq(parseFooter({ bottom: { links: [] } }).bottom.links, [], "ลบลิงก์แถบล่างทั้งหมดได้");
eq(parseFooter({ pay: { items: [{ key: "promptpay", show: true }, { key: "transfer", show: false }] } }).pay.items.map((p) => [p.key, p.show]), [["promptpay", true], ["transfer", false], ["cod", false], ["card", false]], "ช่องทางชำระเงิน: เรียง/ซ่อน");

eq(linkText("ดู [นโยบาย](/privacy) <b>x</b>"), 'ดู <a href="/privacy">นโยบาย</a> &lt;b&gt;x&lt;/b&gt;', "ลิงก์ในข้อความ + escape");
eq(linkText("[คลิก](javascript:alert(1))"), "คลิก)", "ลิงก์อันตรายไม่เป็นลิงก์");
ok(linkText("[Shopee](https://shopee.co.th)").includes('target="_blank" rel="noopener"'), "ลิงก์ภายนอกเปิดแท็บใหม่");
eq(copyrightText("© {year} ร้าน", 2026), "© 2026 ร้าน", "{year}");
console.log(`footer: ผ่าน ${n} ข้อ`);
