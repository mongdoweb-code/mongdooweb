// SEO และการแชร์ลิงก์: ค่าเริ่มต้น · ตัดช่องว่าง/ความยาว · รหัสยืนยันจากแท็ก meta · คีย์รูป · ตรวจก่อนบันทึก · คำแนะนำความยาว
import { SEO_DEFAULT, SEO_DEFAULT_OG, isSeoDefault, lengthHint, parseSeo, seoError, seoOgUrl, verifyCode } from "../../src/lib/seo-settings";

let n = 0;
const ok = (c: unknown, m: string) => { if (!c) throw new Error(`✗ ${m}`); n++; };
const eq = (a: unknown, b: unknown, m: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

eq(parseSeo({}), SEO_DEFAULT, "{} = ค่าเดิม");
eq(parseSeo("not json"), SEO_DEFAULT, "ข้อความผิด = ค่าเดิม");
ok(isSeoDefault(parseSeo(null)), "null = ค่าเริ่มต้น");
eq(parseSeo({ homeTitle: "   " }).homeTitle, SEO_DEFAULT.homeTitle, "หัวข้อว่าง = ค่าเดิม");
eq(parseSeo({ homeTitle: " ร้าน\n  ไฟ  LED " }).homeTitle, "ร้าน ไฟ LED", "ตัดบรรทัด/ช่องว่างซ้ำ");
eq(parseSeo({ shareTitle: "" }).shareTitle, "", "หัวข้อแชร์ว่างได้ (ใช้ของ Google)");
eq(parseSeo({ homeTitle: "ก".repeat(200) }).homeTitle.length, 90, "จำกัดความยาว");
eq(verifyCode('<meta name="google-site-verification" content="abcDEF_123-xyz" />'), "abcDEF_123-xyz", "ดึงรหัสจากแท็ก meta");
eq(parseSeo({ bingVerify: '<meta name="msvalidate.01" content="1234567890ABCDEF" />' }).bingVerify, "1234567890ABCDEF", "รหัส Bing");
eq(parseSeo({ googleVerify: "" }).googleVerify, "", "ลบรหัส Google ได้");
eq(parseSeo({ googleVerify: "bad code!" }).googleVerify, "", "รหัสผิด = ไม่ใส่");
eq(parseSeo({ ogKey: "seo/2026/12/abc123.webp" }).ogKey, "seo/2026/12/abc123.webp", "คีย์รูปที่อัปโหลด");
eq(parseSeo({ ogKey: "https://evil.example/x.webp" }).ogKey, null, "URL ภายนอกไม่รับ");
eq(seoOgUrl(SEO_DEFAULT), SEO_DEFAULT_OG, "ไม่มีรูป = รูปเดิม");
eq(seoOgUrl(parseSeo({ ogKey: "seo/2026/12/abc.webp" })), "/media/seo/2026/12/abc.webp", "URL รูปแชร์");
eq(seoError({ homeTitle: "ก".repeat(91) })?.field, "homeTitle", "หัวข้อยาวเกิน = error");
eq(seoError({ googleVerify: "มีอักษรไทย" })?.field, "googleVerify", "รหัสยืนยันผิด = error");
eq(seoError({ ogKey: "../etc" })?.field, "ogImg", "คีย์รูปผิด = error");
eq(seoError({ homeTitle: "ร้านไฟ", googleVerify: '<meta content="abcdefgh12">' }), null, "ค่าถูก = ไม่มี error");
eq(lengthHint("", "title").tone, "empty", "ว่าง");
eq(lengthHint("สั้น", "title").tone, "short", "สั้น");
eq(lengthHint("ก".repeat(40), "title").tone, "ok", "พอดี");
eq(lengthHint("ก".repeat(70), "title").tone, "long", "ยาว");
eq(lengthHint("ก".repeat(100), "desc").tone, "ok", "คำอธิบายพอดี");
console.log(`seo-settings: ผ่าน ${n} ข้อ`);
