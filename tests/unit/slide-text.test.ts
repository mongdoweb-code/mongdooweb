// ข้อความสไลด์จัดรูปแบบ: ทำความสะอาด (server) · ข้อความล้วน/บรรทัด · รูปแบบกล่อง → ตัวแปร CSS
import assert from "node:assert/strict";
import { sanitizeSlideHtml } from "../../src/lib/slide-html";
import { SLIDE_STYLE_DEFAULT, cleanStyle, isSlideStyleDefault, parseSlideStyle, slideBtnClass, slideHtmlLines, slideHtmlText, slideStyleClasses, slideStyleVars, tidySlideHtml } from "../../src/lib/slide-text";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(sanitizeSlideHtml("สวน<div>ที่สวย</div>"), "สวน<br>ที่สวย", "Enter ของเบราว์เซอร์ (div) = <br>");
eq(sanitizeSlideHtml("a\nb"), "a<br>b", "ขึ้นบรรทัดจากข้อความล้วน");
eq(sanitizeSlideHtml('<strong>x</strong><em>y</em><strike>z</strike>'), "<b>x</b><i>y</i><s>z</s>", "แปลงแท็ก");
eq(sanitizeSlideHtml('<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:x">ลิงก์</a>'), "ลิงก์", "ตัดสคริปต์/รูป/ลิงก์");
eq(sanitizeSlideHtml('<span style="color: rgb(242, 107, 56); position:absolute; background-image:url(x)">c</span>'), '<span style="color:#f26b38">c</span>', "สไตล์ที่อนุญาตเท่านั้น + rgb→hex");
eq(sanitizeSlideHtml('<span style="font-size:1.25em;font-weight:bold">ใหญ่</span>'), '<span style="font-size:1.25em;font-weight:700">ใหญ่</span>', "ขนาด em + bold→700");
eq(sanitizeSlideHtml('<span style="font-size:40px">x</span>'), "x", "ขนาดเป็น px ไม่อนุญาต");
eq(sanitizeSlideHtml('<font color="#FFD166">ทอง</font>'), '<span style="color:#ffd166">ทอง</span>', "font color");
eq(sanitizeSlideHtml("<br><br>a<br><br><br><br>b<br>"), "a<br><br>b", "ตัด <br> หัวท้าย/ซ้ำเกิน");
eq(sanitizeSlideHtml("<b></b>x<span>y</span>"), "xy", "แท็กว่าง/สแปนไร้สไตล์");
eq(sanitizeSlideHtml('<b style="color: rgb(242, 107, 56); float:left">ส้ม</b>'), '<b style="color:#f26b38">ส้ม</b>', "สีบนแท็กตัวหนา (Chrome)");
eq(cleanStyle("color:#FFF;color:#ffffff;font-style:italic"), "color:#ffffff;font-style:italic", "สีสั้นไม่รับ · ไม่ซ้ำ");
eq(tidySlideHtml("<i></i>a"), "a", "tidy");
eq(slideHtmlText('สวน<br><b>ที่&amp;สวย</b> &lt;ok&gt;'), "สวน ที่&สวย <ok>", "ข้อความล้วน");
eq(slideHtmlLines("a<br>b<br/>c"), 3, "นับบรรทัด");

eq(parseSlideStyle({}), SLIDE_STYLE_DEFAULT, "{} = เดิม");
eq(isSlideStyleDefault(parseSlideStyle(null)), true, "null = เดิม");
eq(slideStyleVars(SLIDE_STYLE_DEFAULT), "", "ค่าเดิมไม่มีตัวแปร");
const s = parseSlideStyle({ titleSize: 999, width: 10, titleColor: "#ffd166", shadow: 3, vAlign: "bottom", eyebrowLine: false, btn1: "white", btn2: "evil", titleWeight: 900, subColor: "red" });
eq([s.titleSize, s.width, s.titleColor, s.subColor, s.btn2], [160, 360, "#FFD166", "", "light"], "จำกัดช่วง/ค่าผิด = เดิม");
const v = slideStyleVars(s);
eq(/^[-\w:;.%#(), ]*$/.test(v), true, "อักขระตัวแปรผ่านการตรวจของ home.js");
eq(v.includes("--st-ts:1.6") && v.includes("--st-w:360px") && v.includes("--st-tc:#FFD166") && v.includes("--st-tw:900"), true, "ตัวแปร");
eq(slideStyleClasses(s), "v-bottom no-eline", "คลาส");
eq([slideBtnClass("primary"), slideBtnClass("light"), slideBtnClass("white"), slideBtnClass("dark")], ["btn-primary", "btn-light", "s-btn-white", "s-btn-dark"], "คลาสปุ่ม");

console.log(`slide-text: ${n} ผ่าน`);
