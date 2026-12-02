// ข้อความสไลด์หน้าแรกแบบจัดรูปแบบได้ — ฟังก์ชันล้วน ใช้ได้ทั้ง server, ตัวแก้ไขหลังบ้าน และตัวอย่างสด
// 1) ข้อความแต่ละช่อง (ข้อความเล็ก/หัวข้อ/คำบรรยาย) เก็บเป็น HTML แบบจำกัด: <b> <i> <u> <s> <br> <span> (b/i/u/s/span มี style ได้)
//    สไตล์ที่ยอมให้มีเท่านั้น (SLIDE_STYLE_RULES) — server ทำความสะอาดด้วย sanitize-html (src/lib/slide-html.ts),
//    เบราว์เซอร์ (ตัวอย่างหลังบ้าน + public/js/home.js) ใช้ cleanSlideHtmlDom ที่กฎเดียวกัน
// 2) รูปแบบทั้งกล่อง (SlideStyle): ขนาด/น้ำหนัก/ระยะบรรทัด/สีเริ่มต้น/เงา/ความกว้าง/ตำแหน่งแนวตั้ง/แบบปุ่ม/ขนาดบนมือถือ
//    → ตัวแปร CSS บน .slide (slideStyleVars) · {} หรือ null = หน้าตาเดิมทุกอย่าง

export const SLIDE_TAGS = ["b", "i", "u", "s", "br", "span"] as const;
const HEX = /^#[0-9a-f]{6}$/i;
/** สไตล์ที่ยอมให้อยู่ใน <span style> (ตรงกับตัวเลือกในแถบเครื่องมือ) */
export const SLIDE_STYLE_RULES: Record<string, RegExp> = {
  color: /^#[0-9a-f]{6}$/i,
  "background-color": /^#[0-9a-f]{6}$/i,
  "font-size": /^(0\.[6-9]|1(\.\d{1,2})?|2)em$/,
  "font-weight": /^(400|500|600|700|800|900)$/,
  "font-style": /^(italic|normal)$/,
  "text-decoration": /^(underline|line-through)$/,
  "letter-spacing": /^-?0?\.\d{1,2}em$/,
};
/** ขนาดในแถบเครื่องมือ (em เทียบกับขนาดของช่องนั้น) */
export const SLIDE_SIZES = [
  { em: "0.75em", label: "เล็ก" },
  { em: "1em", label: "ปกติ" },
  { em: "1.25em", label: "ใหญ่" },
  { em: "1.5em", label: "ใหญ่มาก" },
] as const;
export const SLIDE_LIMITS = { eyebrow: 60, title: 120, subtitle: 240, html: 4000, lines: { eyebrow: 2, title: 4, subtitle: 6 } } as const;
export type SlideField = "eyebrow" | "title" | "subtitle";

/** แปลง CSS แบบ "a:b;c:d" → เก็บเฉพาะที่อยู่ในกฎ (ตัวพิมพ์เล็ก, rgb() → #hex) */
export function cleanStyle(style: string): string {
  const out: string[] = [];
  for (const part of style.split(";")) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    let v = part.slice(i + 1).trim().toLowerCase().replace(/\s*!important$/, "");
    const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*1(?:\.0+)?\s*)?\)$/.exec(v);
    if (rgb) v = `#${[rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
    if (k === "font-weight" && v === "bold") v = "700";
    if (k === "font-weight" && v === "normal") v = "400";
    const rule = SLIDE_STYLE_RULES[k];
    if (rule && rule.test(v) && !out.some((x) => x.startsWith(`${k}:`))) out.push(`${k}:${v}`);
  }
  return out.join(";");
}

/** ข้อความล้วนจาก HTML ของช่อง (นับตัวอักษร/ใช้เป็นชื่อสไลด์ในรายการ ชื่อปุ่มจุด และ SEO) — <br> = เว้นวรรค */
export function slideHtmlText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
export const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** ข้อความล้วน → HTML ของช่อง (ใช้กับสไลด์เดิมที่ยังไม่เคยจัดรูปแบบ) */
export const plainToSlideHtml = (s: string) => escHtml(s);
/** จำนวนบรรทัด (นับ <br>) */
export const slideHtmlLines = (html: string) => (html.match(/<br\s*\/?>/gi)?.length ?? 0) + 1;

/**
 * ทำความสะอาด HTML ด้วย DOM ของเบราว์เซอร์ (กฎเดียวกับ server) — ใช้ในตัวอย่างหลังบ้าน
 * (public/js/home.js มีตัวเดียวกันแบบ JS ล้วน) · แท็ก strong/em/strike ถูกแปลงเป็น b/i/s · <div>/<p> จากการกด Enter ของเบราว์เซอร์ = <br>
 */
export function cleanSlideHtmlDom(html: string, doc: Document): string {
  const box = doc.createElement("div");
  box.innerHTML = html;
  const walk = (node: Node): string => {
    let out = "";
    node.childNodes.forEach((n, idx) => {
      if (n.nodeType === 3) { out += escHtml(n.textContent ?? "").replace(/\r?\n/g, "<br>"); return; }
      if (n.nodeType !== 1) return;
      const el = n as HTMLElement;
      let tag = el.tagName.toLowerCase();
      tag = ({ strong: "b", em: "i", strike: "s", del: "s", ins: "u" } as Record<string, string>)[tag] ?? tag;
      if (tag === "br") { out += "<br>"; return; }
      const inner = walk(el);
      if (tag === "div" || tag === "p") { out += (idx > 0 && out && !out.endsWith("<br>") ? "<br>" : "") + inner; return; }
      if (tag === "font") {
        const c = el.getAttribute("color") ?? "";
        out += HEX.test(c) ? `<span style="color:${c.toLowerCase()}">${inner}</span>` : inner;
        return;
      }
      if (tag === "span") {
        const st = cleanStyle(el.getAttribute("style") ?? "");
        out += st ? `<span style="${st}">${inner}</span>` : inner;
        return;
      }
      if (tag === "b" || tag === "i" || tag === "u" || tag === "s") {
        // Chrome ใส่สีลงบนแท็กตัวหนาเดิมโดยตรง (<b style="color:…">) → เก็บสไตล์ที่อนุญาตไว้
        const st = cleanStyle(el.getAttribute("style") ?? "");
        out += inner ? `<${tag}${st ? ` style="${st}"` : ""}>${inner}</${tag}>` : "";
        return;
      }
      out += inner; // แท็กอื่น: เก็บเฉพาะข้อความข้างใน
    });
    return out;
  };
  return tidySlideHtml(walk(box));
}

/** เก็บกวาดหลังทำความสะอาด: ตัด <br> หัว/ท้าย, <br> ติดกันเกิน 2, แท็กว่าง */
export function tidySlideHtml(html: string): string {
  let s = html.replace(/<br\s*\/?>/gi, "<br>");
  for (let k = 0; k < 3; k++) s = s.replace(/<(b|i|u|s)( style="[^"]*")?><\/\1>/g, "").replace(/<span style="[^"]*"><\/span>/g, "");
  s = s.replace(/(<br>\s*){3,}/g, "<br><br>").replace(/^(\s|<br>|&nbsp;)+|(\s|<br>|&nbsp;)+$/g, "");
  return s.trim();
}

// ---------------------------------------------------------------------------
// รูปแบบทั้งกล่องข้อความ
// ---------------------------------------------------------------------------

export type SlideBtn = "primary" | "light" | "white" | "dark";
export const SLIDE_BTNS: Record<SlideBtn, string> = { primary: "ส้ม (เด่น)", light: "ขอบขาวโปร่ง", white: "พื้นขาว", dark: "พื้นดำ" };
export type SlideStyle = {
  vAlign: "top" | "middle" | "bottom";
  width: number; // ความกว้างกล่องข้อความ px (360–900)
  titleSize: number; // % ของขนาดเดิม (60–160)
  titleWeight: 600 | 700 | 800 | 900;
  lineHeight: number; // ระยะบรรทัดหัวข้อ ×100 (110–170)
  subSize: number; // % (80–140)
  eyebrowSize: number; // % (80–160)
  mobileSize: number; // ขนาดหัวข้อบนมือถือ % (70–130)
  titleColor: string; // "" = ขาว (เดิม)
  subColor: string;
  eyebrowColor: string; // "" = ส้มอ่อน (เดิม)
  eyebrowLine: boolean; // เส้นสีส้มหน้าข้อความเล็ก
  shadow: 0 | 1 | 2 | 3; // เงาตัวอักษร: ไม่มี / อ่อน / ปกติ (เดิม) / เข้ม
  btn1: SlideBtn;
  btn2: SlideBtn;
};
export const SLIDE_STYLE_DEFAULT: SlideStyle = {
  vAlign: "middle", width: 620, titleSize: 100, titleWeight: 800, lineHeight: 130, subSize: 100, eyebrowSize: 100, mobileSize: 100,
  titleColor: "", subColor: "", eyebrowColor: "", eyebrowLine: true, shadow: 2, btn1: "primary", btn2: "light",
};
export const SLIDE_RANGES = {
  width: [360, 900], titleSize: [60, 160], lineHeight: [110, 170], subSize: [80, 140], eyebrowSize: [80, 160], mobileSize: [70, 130],
} as const;
const SHADOWS = ["none", "0 1px 8px rgba(0,0,0,.28)", "0 2px 20px rgba(0,0,0,.35)", "0 2px 6px rgba(0,0,0,.55),0 4px 28px rgba(0,0,0,.55)"];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, [a, b]: readonly [number, number], d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : d);
const pick = <T extends string | number>(v: unknown, list: readonly T[], d: T) => (list.includes(v as T) ? (v as T) : d);
const color = (v: unknown) => (typeof v === "string" && HEX.test(v) ? v.toUpperCase() : "");

export function parseSlideStyle(raw: unknown): SlideStyle {
  const r = obj(raw), D = SLIDE_STYLE_DEFAULT, R = SLIDE_RANGES;
  const btns = Object.keys(SLIDE_BTNS) as SlideBtn[];
  return {
    vAlign: pick(r.vAlign, ["top", "middle", "bottom"] as const, D.vAlign),
    width: num(r.width, R.width, D.width),
    titleSize: num(r.titleSize, R.titleSize, D.titleSize),
    titleWeight: pick(r.titleWeight, [600, 700, 800, 900] as const, D.titleWeight),
    lineHeight: num(r.lineHeight, R.lineHeight, D.lineHeight),
    subSize: num(r.subSize, R.subSize, D.subSize),
    eyebrowSize: num(r.eyebrowSize, R.eyebrowSize, D.eyebrowSize),
    mobileSize: num(r.mobileSize, R.mobileSize, D.mobileSize),
    titleColor: color(r.titleColor),
    subColor: color(r.subColor),
    eyebrowColor: color(r.eyebrowColor),
    eyebrowLine: typeof r.eyebrowLine === "boolean" ? r.eyebrowLine : D.eyebrowLine,
    shadow: pick(r.shadow, [0, 1, 2, 3] as const, D.shadow),
    btn1: pick(r.btn1, btns, D.btn1),
    btn2: pick(r.btn2, btns, D.btn2),
  };
}
export const isSlideStyleDefault = (s: SlideStyle) => JSON.stringify(s) === JSON.stringify(SLIDE_STYLE_DEFAULT);

/** ตัวแปร CSS บน .slide (เฉพาะค่าที่ต่างจากเดิม) — อักขระที่ใช้ได้: [-\w:;.%#(), ] (home.js ตรวจซ้ำ) */
export function slideStyleVars(s: SlideStyle): string {
  const D = SLIDE_STYLE_DEFAULT, v: string[] = [];
  if (s.width !== D.width) v.push(`--st-w:${s.width}px`);
  if (s.titleSize !== D.titleSize) v.push(`--st-ts:${s.titleSize / 100}`);
  if (s.titleWeight !== D.titleWeight) v.push(`--st-tw:${s.titleWeight}`);
  if (s.lineHeight !== D.lineHeight) v.push(`--st-lh:${s.lineHeight / 100}`);
  if (s.subSize !== D.subSize) v.push(`--st-ss:${s.subSize / 100}`);
  if (s.eyebrowSize !== D.eyebrowSize) v.push(`--st-es:${s.eyebrowSize / 100}`);
  if (s.mobileSize !== D.mobileSize) v.push(`--st-tsm:${s.mobileSize / 100}`);
  if (s.titleColor) v.push(`--st-tc:${s.titleColor}`);
  if (s.subColor) v.push(`--st-sc:${s.subColor}`);
  if (s.eyebrowColor) v.push(`--st-ec:${s.eyebrowColor}`);
  if (s.shadow !== D.shadow) v.push(`--st-sh:${SHADOWS[s.shadow]}`);
  return v.join(";");
}
/** คลาสเพิ่มบน .slide: ตำแหน่งแนวตั้ง · ไม่มีเส้นหน้าข้อความเล็ก */
export const slideStyleClasses = (s: SlideStyle) => [s.vAlign !== "middle" ? `v-${s.vAlign}` : "", s.eyebrowLine ? "" : "no-eline"].filter(Boolean).join(" ");
/** คลาสปุ่ม (ร้าน: btn-primary/btn-light + s-btn-white/s-btn-dark ใน shop.css) */
export const slideBtnClass = (b: SlideBtn) => (b === "primary" ? "btn-primary" : b === "light" ? "btn-light" : `s-btn-${b}`);
