// ทำความสะอาด HTML ข้อความสไลด์ฝั่ง server (ก่อนบันทึก) — กฎเดียวกับ cleanSlideHtmlDom ใน src/lib/slide-text.ts
import sanitizeHtml from "sanitize-html";
import { SLIDE_LIMITS, cleanStyle, tidySlideHtml } from "@/lib/slide-text";

export function sanitizeSlideHtml(html: string): string {
  const pre = String(html ?? "")
    .slice(0, SLIDE_LIMITS.html * 2)
    .replace(/\r?\n/g, "<br>") // ขึ้นบรรทัดจากข้อความล้วน
    .replace(/<(div|p)\b[^>]*>/gi, "<br>") // Enter ของเบราว์เซอร์บางตัวสร้าง <div>/<p>
    .replace(/<\/(div|p)>/gi, "");
  const out = sanitizeHtml(pre, {
    allowedTags: ["b", "i", "u", "s", "br", "span"],
    allowedAttributes: { span: ["style"], b: ["style"], i: ["style"], u: ["style"], s: ["style"] },
    transformTags: {
      strong: (_t, a) => ({ tagName: "b", attribs: (cleanStyle(a.style ?? "") ? { style: cleanStyle(a.style ?? "") } : {}) as Record<string, string> }),
      em: (_t, a) => ({ tagName: "i", attribs: (cleanStyle(a.style ?? "") ? { style: cleanStyle(a.style ?? "") } : {}) as Record<string, string> }),
      strike: "s",
      del: "s",
      ins: "u",
      font: (_t, a) => ({ tagName: "span", attribs: (/^#[0-9a-f]{6}$/i.test(a.color ?? "") ? { style: `color:${a.color.toLowerCase()}` } : {}) as Record<string, string> }),
      ...Object.fromEntries(["span", "b", "i", "u", "s"].map((tag) => [tag, (_t: string, a: Record<string, string>) => {
        const st = cleanStyle(a.style ?? "");
        return { tagName: tag, attribs: (st ? { style: st } : {}) as Record<string, string> };
      }])),
    },
    exclusiveFilter: (f) => f.tag === "span" && !f.attribs.style && !f.text.trim(),
    disallowedTagsMode: "discard",
  });
  // span ที่ไม่มีสไตล์ = ไม่มีความหมาย → เอาแท็กออก (เก็บข้อความ)
  return tidySlideHtml(out.replace(/<span>([\s\S]*?)<\/span>/g, "$1")).slice(0, SLIDE_LIMITS.html);
}
