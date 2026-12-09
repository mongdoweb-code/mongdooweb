// ชื่อเว็บไซต์ในบรรทัดล่างสุดของเอกสาร (cleanDocFootWeb / docFootWebOf / footHtml ใน src/lib/doc-render.ts)
import assert from "node:assert/strict";
import { cleanDocFootWeb, cleanDocFootWebHide, DOC_FOOT_WEB, docFootWebOf, footHtml } from "../../src/lib/doc-render";

assert.equal(cleanDocFootWeb(""), null);
assert.equal(cleanDocFootWeb(`  ${DOC_FOOT_WEB} `), null);
assert.equal(cleanDocFootWeb("https://www.mongdoweb.com/ |  http://shop.example.com//"), "www.mongdoweb.com | shop.example.com");
assert.equal(cleanDocFootWeb("a.com||  |b.com"), "a.com | b.com");
assert.equal(cleanDocFootWeb("x".repeat(200))!.length, 80);
// ค่าเริ่มต้น: เก็บ 3 เว็บ แสดงเฉพาะ www.mongdooweb.com
assert.equal(docFootWebOf({ docFootWeb: null, docFootWebOn: true }), "www.mongdooweb.com");
assert.equal(docFootWebOf({ docFootWeb: null, docFootWebOn: true, docFootWebHide: "" }), DOC_FOOT_WEB);
assert.equal(docFootWebOf({ docFootWeb: null, docFootWebOn: true, docFootWebHide: "WWW.MONGDOOWEB.COM" }), "www.mongdoweb.com | www.มองดูเว็บ.com");
assert.equal(docFootWebOf({ docFootWeb: "a.com | b.com", docFootWebOn: true, docFootWebHide: null }), "a.com | b.com");
assert.equal(cleanDocFootWebHide("www.mongdoweb.com | www.มองดูเว็บ.com", null), null);
assert.equal(cleanDocFootWebHide("", null), "");
assert.equal(cleanDocFootWebHide("x.com | b.com", "a.com | b.com"), "b.com");
assert.equal(docFootWebOf({ docFootWeb: "a.com", docFootWebOn: false }), "");
const h = footHtml("QT1 · พิมพ์เมื่อ x", "a.com | <b>");
assert.match(h, /<span class="sh-fi">QT1 · พิมพ์เมื่อ x<\/span><i class="sh-fs" aria-hidden="true">\|<\/i><span class="sh-fw" data-foot-web>a\.com<i/);
assert.ok(h.includes("&lt;b&gt;") && !h.includes("<b>"));
assert.ok(!footHtml("QT1", "").includes("data-foot-web"));
assert.ok(footHtml("QT1", undefined).includes("www.mongdooweb.com") && !footHtml("QT1", undefined).includes("www.mongdoweb.com"));
console.log("doc-foot-web: ok");
