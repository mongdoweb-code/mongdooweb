/* =========================================================
   shell.js — ส่วนที่ใช้ทุกหน้าหน้าร้าน: แถบประกาศ, เมนูหมวด, ค้นหา, ตะกร้า, เมนูมือถือ,
   ปุ่มลอย, แบนเนอร์คุกกี้ ย้ายมาจาก prototype/mongdoweb-home.html
   ข้อมูล (หมวด/สินค้า/ตั้งค่า) มาจากฐานข้อมูลผ่าน <script id="mdw-data"> ที่ server ใส่ให้
   ========================================================= */
const MDW_DATA = (() => { try { return JSON.parse(document.getElementById('mdw-data').textContent); } catch (e) { return {}; } })();
const SITE = location.origin + '/';
const LINE_URL = (MDW_DATA.settings && MDW_DATA.settings.lineUrl) || 'https://line.me/R/ti/p/@mongdoweb'; // TODO: ยืนยัน LINE OA ID จริง (ตั้งค่าในหลังบ้าน)
/* ขั้นค่าส่งตามยอดสั่งซื้อ (ชุดเดียวกับที่ server ใช้) — ใช้แสดงค่าส่งโดยประมาณในตะกร้า */
const SHOP_CFG = (() => { try { return JSON.parse(document.getElementById('mdw-shop').textContent) || {}; } catch (e) { return {}; } })();
const SHIP_TIERS = Array.isArray(SHOP_CFG.tiers) ? SHOP_CFG.tiers : [];
const FREE_SHIP = typeof SHOP_CFG.freeShipMin === 'number' && SHOP_CFG.freeShipMin > 0 ? SHOP_CFG.freeShipMin : null;
const tierFee = sub => SHIP_TIERS.reduce((fee, t) => sub >= t.min ? t.fee : fee, SHIP_TIERS[0] ? SHIP_TIERS[0].fee : 0);
/* ส่ง event ให้ analytics.js (โหลดสคริปต์ภายนอกเฉพาะเมื่อลูกค้ายินยอม) */
window.mdwTrack = window.mdwTrack || function(){ (window.mdwQ = window.mdwQ || []).push(arguments); };

// ไอคอนเส้น (stroke) สำหรับแต่ละหมวด
const ICONS = {
  water:   '<path d="M3 15c2 0 2-1.5 4.5-1.5S9.5 15 12 15s2.5-1.5 4.5-1.5S19 15 21 15M3 19c2 0 2-1.5 4.5-1.5S9.5 19 12 19s2.5-1.5 4.5-1.5S19 19 21 19"/><circle cx="12" cy="7" r="3"/>',
  pool:    '<path d="M3 17c2 0 2-1.5 4.5-1.5S9.5 17 12 17s2.5-1.5 4.5-1.5S19 17 21 17"/><path d="M8 14V5a2 2 0 0 1 4 0M14 14V5a2 2 0 0 1 4 0M8 9h6"/>',
  fountain:'<path d="M12 21v-9M12 12c-1-4-4-6-7-6M12 12c1-4 4-6 7-6M12 12V4"/><path d="M5 21h14"/>',
  uplight: '<rect x="7" y="16" width="10" height="4"/><path d="M12 13V3M8 12 5 6M16 12l3-6"/>',
  garden:  '<path d="M12 21v-7M12 14c-4 0-6-3-6-6 3 0 6 2 6 6zM12 14c4 0 6-3 6-6-3 0-6 2-6 6z"/><path d="M6 21h12"/>',
  down:    '<path d="M3 5h18"/><path d="M8 5v3a4 4 0 0 0 8 0V5"/><path d="M9 15l-2 4M12 15v5M15 15l2 4"/>',
  strip:   '<path d="M3 8c3 0 3 8 6 8s3-8 6-8 3 8 6 8"/><circle cx="6" cy="11" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="18" cy="13" r=".8"/>',
  stage:   '<circle cx="8" cy="8" r="3"/><path d="M10 10l9 9M5 21h14"/><path d="M14 4l2-2M17 7l3-1"/>',
  wash:    '<rect x="4" y="3" width="16" height="18"/><path d="M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2"/>',
  spot:    '<path d="M4 10h9v6H4z"/><path d="M13 10l7-4v14l-7-4"/><path d="M8 16v4"/>',
  wall:    '<path d="M4 3v18"/><path d="M4 8h5l3 4-3 4H4"/><path d="M15 12h5M14 8l4-2M14 16l4 2"/>',
  deco:    '<path d="M3 11 12 4l9 7v9H3z"/><path d="M10 20v-5h4v5"/>'
};

const CATEGORY_GROUPS = { water:'งานน้ำ', outdoor:'สวนและภายนอก', building:'อาคารและภายใน', deco:'อุปกรณ์และตกแต่ง' };

/* CATALOG — สินค้าจากฐานข้อมูล (รูปแบบเดียวกับต้นแบบ: id = slug, price เป็นบาท)
   best: โชว์ใน "สินค้าขายดี" · use: พื้นที่ที่เหมาะ (ใช้ในตัวช่วยเลือก)
   color: white | rgb | any · kit: ในชุดมีหม้อแปลงแล้ว · acc: อุปกรณ์เสริม · catId: หมวด */
const CATALOG = Array.isArray(MDW_DATA.catalog) ? MDW_DATA.catalog : [];
const DEFAULT_CATEGORIES = Array.isArray(MDW_DATA.categories) ? MDW_DATA.categories : [];
const byId = id => CATALOG.find(p => p.id === id);
const PRODUCTS = CATALOG.filter(p => p.best);

/* ---------- ล็อต 9: ราคาลดตามช่วงเวลา (U3) + ราคาขายส่ง (U10) ----------
   ข้อมูลหน้าร้านถูกแคชไว้ → คำนวณราคาปัจจุบันจากเวลาเริ่ม/สิ้นสุดของโปรด้วยเวลาจริงของเครื่อง
   sale = { p: ราคาลด, r: ราคาปกติ, w: ราคาขีดฆ่าเมื่อไม่ลด, f/t: เริ่ม/สิ้นสุด (ms) } · tiers = [[จำนวนขั้นต่ำ, ราคา/ชิ้น]]
   ราคาที่คิดเงินจริงคำนวณที่ server เสมอ (ตรวจตะกร้า/บันทึกคำสั่งซื้อ) */
function applySaleClock(now){
  CATALOG.forEach(p => {
    const s = p && p.sale;
    if (!s || typeof s !== 'object' || !(s.p > 0) || !(s.r > 0)) return;
    const on = (!s.f || now >= s.f) && (!s.t || now < s.t);
    p.price = on ? s.p : s.r;
    if (on) p.compareAt = s.r; else if (s.w > s.r) p.compareAt = s.w; else delete p.compareAt;
  });
}
applySaleClock(Date.now());
/* ราคาต่อชิ้นเมื่อมี q ชิ้นในตะกร้า (ต่ำสุดของราคาปัจจุบันกับราคาขายส่งที่ถึงขั้น) */
function unitPrice(p, q){
  let u = p ? p.price : 0;
  if (u > 0 && Array.isArray(p.tiers)) p.tiers.forEach(t => { if (Array.isArray(t) && q >= t[0] && t[1] > 0 && t[1] < u) u = t[1]; });
  return u;
}

/* =========================================================
   HELPERS — storage ปลอดภัย (ห่อ try/catch ทุกครั้ง), escape, URL ที่อนุญาต
   ========================================================= */
const LS = {
  get(k){ try { return window.localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { window.localStorage.setItem(k, v); return true; } catch(e){ return false; } },
  json(k){ const r = LS.get(k); if (r == null) return null; try { return JSON.parse(r); } catch(e){ return null; } }
};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const str = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// ลิงก์จากหลังบ้าน: อนุญาตเฉพาะ #..., /... (ไม่ใช่ //), http(s)://, tel:, mailto:
function safeHref(h){
  const s = typeof h === 'string' ? h.trim() : '';
  if (/^#[^\s]*$/.test(s) || /^\/(?!\/)/.test(s) || /^https?:\/\/[^\s]+$/i.test(s) || /^(tel|mailto):[^\s]+$/i.test(s)) return s;
  return '#';
}
// รูปจากหลังบ้าน: อนุญาตเฉพาะ https://, รูปที่อัปโหลด (/media/...) หรือ data:image/...
function safeImg(u){
  const s = typeof u === 'string' ? u.trim() : '';
  if (/^https:\/\/[^\s"'<>]+$/i.test(s) || /^\/media\/[\w/.-]+$/.test(s) || /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(s)) return s;
  return '';
}
const RM = matchMedia('(prefers-reduced-motion: reduce)');
/** ไอคอนหมวด: รูปที่อัปโหลดเอง → ไอคอนเส้นจากคลัง → ชุดสำรองในไฟล์นี้ */
const catIcon = c => c.iconImg
  ? `<img class="ci-img" src="${esc(c.iconImg)}" alt="" width="24" height="24" loading="lazy" decoding="async">`
  : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${c.iconSvg || ICONS[c.icon] || ICONS.deco}</svg>`;
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ICONS.deco}</svg>`;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const baht = n => '฿' + Number(n).toLocaleString('th-TH', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const phClass = p => 'ph' + (p.acc ? ' acc' : p.color === 'rgb' ? ' rgb' : '');
/* รูปสินค้า (ถ้ามี) หรือภาพแทนแบบต้นแบบ */
/* รูปหลายขนาด (U14): /media/<key>-sm.webp → srcset ของรูปย่อ -w320/-w640 (ตรงกับ src/lib/img-srcset.ts) */
const srcsetOf = u => {
  const m = /^\/media\/(.+?)(-sm)?\.webp$/.exec(u || '');
  return m && !/-w\d+$/.test(m[1]) ? `/media/${m[1]}-w320.webp 320w, /media/${m[1]}-w640.webp 640w` : '';
};
const CARD_SIZES = '(max-width: 640px) 46vw, (max-width: 1024px) 31vw, 280px';
const thumb = (p, tag = 'div') => p.img
  ? `<img src="${esc(p.img)}"${srcsetOf(p.img) ? ` srcset="${esc(srcsetOf(p.img))}" sizes="${CARD_SIZES}"` : ''} alt="" width="480" height="480" loading="lazy" decoding="async">`
  : `<${tag} class="${phClass(p)}"></${tag}>`;
/* ราคา 0 = ต้องสอบถามราคา, สินค้าหมด/ต้องสอบถาม = สั่งออนไลน์ไม่ได้ */
const priceTxt = p => p.price > 0 ? baht(p.price) : 'สอบถามราคา';
const canBuy = p => !!p && p.price > 0 && p.inStock !== false;
/* ซื้อคู่กัน: ป้ายแรงดัน "AC24V"/"DC12V"/"12V" (CATALOG.need = โคมที่ต้องใช้หม้อแปลง, CATALOG.psu = หม้อแปลง) — ตรงกับ src/lib/pairs.ts */
const PAIR_WARN = SHOP_CFG.pairWarn !== false;
const pwOf = s => { const m = /^(AC|DC)?(12|24)V$/.exec(s || ''); return m ? { v: m[2], ac: m[1] ? m[1] === 'AC' : null } : null; };
const samePw = (a, b) => !!a && !!b && a.v === b.v && (a.ac === null || b.ac === null || a.ac === b.ac);
/** โคมในตะกร้าที่ยังไม่มีหม้อแปลงแรงดันเดียวกัน → [{ need, names, psus (ถูกสุด ≤2) }] รวมตามแรงดัน */
function missingPsu(ids){
  const have = ids.map(byId).filter(p => p && p.psu).map(p => pwOf(p.psu));
  const by = {};
  ids.map(byId).filter(p => p && p.need && !have.some(h => samePw(pwOf(p.need), h))).forEach(p => { (by[p.need] = by[p.need] || []).push(p.name); });
  return Object.keys(by).map(need => ({
    need, names: by[need].length > 1 ? `${by[need][0]} และอีก ${by[need].length - 1} รายการ` : by[need][0],
    psus: CATALOG.filter(p => p.psu && samePw(pwOf(need), pwOf(p.psu)) && canBuy(p)).sort((a, b) => a.price - b.price).slice(0, 2),
  }));
}
const maxQty = p => Math.max(0, Math.min(999, p && p.maxQty != null ? p.maxQty : 999));
const FINDER_ACC = MDW_DATA.finderAcc || {};
let lastPointer = 'mouse';
addEventListener('pointerdown', e => { lastPointer = e.pointerType || 'mouse'; }, true);

/* LINE links (placeholder — ตั้งค่า LINE_URL ด้านบน) */
$$('[data-line]').forEach(a => a.href = LINE_URL);

/* =========================================================
   LINE พร้อมบริบท + สถานะร้านเปิด/ปิด (U27)
   - ปุ่ม LINE ลอย: หน้าสินค้า → พิมพ์ชื่อ/รหัสสินค้าไว้ให้, หน้าติดตาม → เลขที่คำสั่งซื้อ (ใช้ oaMessage เมื่อร้านตั้ง LINE ID)
   - เวลาทำการ (ตั้งที่ /admin/home) คำนวณตามเวลาไทยในเบราว์เซอร์ → หน้าที่แคชไว้ยังแสดงสถานะถูกต้อง
   ========================================================= */
const MdwLine = (() => {
  const S = MDW_DATA.settings || {};
  const id = typeof S.lineId === 'string' ? S.lineId.trim() : '';
  const okId = /^@?[\w.-]{2,40}$/.test(id);
  const msgUrl = text => okId ? `https://line.me/R/oaMessage/${encodeURIComponent(id.startsWith('@') ? id : '@' + id)}/?${encodeURIComponent(text)}` : LINE_URL;
  /** ข้อความตามหน้าที่ลูกค้าเปิดอยู่ (null = ไม่มีบริบท ใช้ลิงก์เพิ่มเพื่อนตามเดิม) */
  function context(){
    const own = $('[data-line-context]');
    if (own && own.getAttribute('data-line-context')) return own.getAttribute('data-line-context');
    const pm = /^\/product\/([^/?#]+)/.exec(location.pathname);
    if (pm){
      let slug = pm[1]; try { slug = decodeURIComponent(slug); } catch (e) {}
      const p = byId(slug);
      const name = p ? p.name : (($('h1') || {}).textContent || '').trim();
      if (name) return `สวัสดีครับ/ค่ะ สอบถามสินค้า\n${name}${p && p.sku ? `\nรหัสสินค้า: ${p.sku}` : ''}\n${location.origin}${location.pathname}`;
    }
    if (/^\/track\b/.test(location.pathname)){
      const card = $('.order-card[aria-label]');
      const fromCard = card ? (/(MDW-[\w-]+)/i.exec(card.getAttribute('aria-label')) || [])[1] : '';
      const input = $('#orderNo');
      const no = fromCard || (input && /^MDW-[\w-]{4,30}$/i.test(input.value.trim()) ? input.value.trim().toUpperCase() : '') || new URLSearchParams(location.search).get('no') || '';
      if (no) return `สวัสดีครับ/ค่ะ สอบถามคำสั่งซื้อเลขที่ ${no.slice(0, 40)}`;
    }
    return null;
  }
  // ตั้งลิงก์ตอนกด (ข้อมูลบางอย่าง เช่น เลขคำสั่งซื้อ เพิ่งมาหลังโหลดหน้า)
  const sync = a => { const t = context(); a.href = t ? msgUrl(t) : LINE_URL; };
  $$('.float-line').forEach(a => { sync(a); ['pointerdown', 'focus', 'click'].forEach(ev => a.addEventListener(ev, () => sync(a))); });

  // ---------- เวลาทำการ ----------
  const DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const HM = /^([01]\d|2[0-4]):[0-5]\d$/;
  const hours = (Array.isArray(S.hours) ? S.hours : []).filter(h => h && Number.isInteger(h.day) && HM.test(h.open) && HM.test(h.close) && h.open < h.close);
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  /** วันในสัปดาห์และนาทีของวัน ตามเวลาไทย (Asia/Bangkok = UTC+7 ไม่มีเวลาออมแสง) */
  function bkkNow(){ const d = new Date(Date.now() + 7 * 3600e3); return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
  function status(){
    if (!hours.length) return null;
    const n = bkkNow();
    const today = hours.filter(h => h.day === n.day);
    const cur = today.find(h => mins(h.open) <= n.min && n.min < mins(h.close));
    if (cur) return { open: true, text: `ร้านเปิดอยู่ · ปิด ${cur.close} น.` };
    for (let k = 0; k < 8; k++){
      const day = (n.day + k) % 7;
      const next = hours.filter(h => h.day === day && (k > 0 || mins(h.open) > n.min)).sort((a, b) => mins(a.open) - mins(b.open))[0];
      if (next) return { open: false, text: `ปิดแล้ว · เปิดอีกครั้ง${k === 0 ? 'วันนี้' : k === 1 ? 'พรุ่งนี้' : 'วัน' + DAYS[day]} ${next.open} น.` };
    }
    return { open: false, text: 'ปิดแล้ว' };
  }
  function paint(){
    const st = status();
    $$('[data-open-status]').forEach(el => { el.textContent = st ? st.text : ''; el.classList.toggle('is-open', !!(st && st.open)); el.classList.toggle('is-closed', !!(st && !st.open)); });
    $$('.float-line').forEach(a => {
      let b = $('.fl-st', a);
      if (!st){ if (b) b.remove(); return; }
      if (!b){ b = document.createElement('span'); b.className = 'fl-st'; a.appendChild(b); }
      b.className = 'fl-st ' + (st.open ? 'on' : 'off');
      a.title = st.text;
      a.setAttribute('aria-label', `แชทกับร้านทาง LINE — ${st.text}`);
    });
  }
  paint();
  setInterval(paint, 60e3);
  return { context, msgUrl, status };
})();

/* =========================================================
   CATEGORIES (U11–U17) — render จาก mdw_categories
   ========================================================= */
function normCat(c, i){
  if (!c || typeof c !== 'object') return null;
  const th = str(c.th, 80);
  if (!th) return null;
  return {
    id: str(c.id, 64) || ('cat' + i), th, en: str(c.en, 80),
    icon: ICONS[c.icon] ? c.icon : 'deco',
    // ไอคอนจากคลังของเซิร์ฟเวอร์ (src/lib/icons.ts) — รับเฉพาะรูปทรง SVG พื้นฐาน · ไอคอนที่อัปโหลดเอง = ลิงก์รูปใน /media/ เท่านั้น
    iconSvg: typeof c.iconSvg === 'string' && /^(?:<(?:path|circle|rect|ellipse|line|polyline|polygon)\s[^<>]*\/>)+$/.test(c.iconSvg) && !/\son\w+\s*=|javascript:/i.test(c.iconSvg) ? c.iconSvg : '',
    iconImg: typeof c.iconImg === 'string' && /^\/media\/[\w\/.-]+$/.test(c.iconImg) ? c.iconImg : '',
    group: CATEGORY_GROUPS[c.group] ? c.group : 'deco',
    slug: str(c.slug, 600).replace(/^\/+/, ''),
    popular: Array.isArray(c.popular) ? c.popular.map(p => str(p, 40)).filter(Boolean).slice(0, 4) : [],
    visible: !!c.visible, order: num(c.order, i), _i: i,
    count: Math.max(0, Math.floor(num(c.count, 0))),
    // ชิปยอดนิยม: ลิงก์ภายในเว็บเท่านั้น
    tags: Array.isArray(c.tags) ? c.tags.filter(t => t && typeof t.h === 'string' && /^\/(category|search)[/?]/.test(t.h)).map(t => ({ t: str(t.t, 40), h: t.h.slice(0, 300) })).filter(t => t.t).slice(0, 3) : [],
    img: typeof c.img === 'string' && /^\/media\/[\w./-]+$/.test(c.img) ? c.img : ''
  };
}
function getCats(){
  return DEFAULT_CATEGORIES.map(normCat).filter(c => c && c.visible).sort((a, b) => (a.order - b.order) || (a._i - b._i));
}
const catHref = c => '/category/' + encodeURIComponent(c.slug);
let CATS = [];

function renderCats(){
  CATS = getCats();
  const n = CATS.length;
  if ($('#statCats')) $('#statCats').textContent = n;
  if ($('#catCount')) $('#catCount').textContent = n;
  // หัวคอลัมน์ตั้งได้ที่หลังบ้าน (เมนูหมวดสินค้า) — ไม่มี/ผิด = ชื่อเดิม
  const MG = (SHOP_CFG.mega && typeof SHOP_CFG.mega.groups === 'object' && SHOP_CFG.mega.groups) || {};
  const groupLabel = g => (typeof MG[g] === 'string' && MG[g].trim() ? MG[g].trim().slice(0, 30) : CATEGORY_GROUPS[g]);
  const groups = Object.keys(CATEGORY_GROUPS).map(g => ({ g, label: groupLabel(g), items: CATS.filter(c => c.group === g) })).filter(x => x.items.length);

  // การ์ดหมวด: รูปสินค้าจริงของหมวด + ชื่อ + คำค้นยอดนิยม + จำนวนสินค้า
  // ทั้งการ์ดคลิกไปหน้าหมวด (ลิงก์หลักขยายเต็มการ์ด) · ชิปยอดนิยมเป็นลิงก์แยก (ตัวกรองหน้าหมวด หรือผลค้นหา)
  if ($('#catGrid')) $('#catGrid').innerHTML = CATS.map((c, i) => {
    const media = c.img
      ? `<img src="${esc(c.img)}"${srcsetOf(c.img) ? ` srcset="${esc(srcsetOf(c.img))}" sizes="(max-width: 640px) 46vw, (max-width: 900px) 46vw, 160px"` : ''} alt="" width="480" height="480" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async">`
      : `<span class="cat-ph" aria-hidden="true">${catIcon(c)}</span>`;
    const meta = c.count ? `${c.count.toLocaleString('th-TH')} รายการ` : 'สอบถามทางร้าน';
    const chips = c.tags.length
      ? `<span class="cat-tags" aria-label="ยอดนิยมใน${esc(c.th)}">${c.tags.map(t => `<a class="cat-tag" href="${esc(t.h)}">${esc(t.t)}</a>`).join('')}</span>`
      : '';
    return `<article class="cat-card reveal in" data-cat="${esc(c.id)}">
      <span class="cat-media">${media}</span>
      <span class="cat-body">
        <span class="cat-name"><a class="cat-link" href="${esc(catHref(c))}"><b>${esc(c.th)}</b></a><span class="cat-en">${esc(c.en)}</span></span>
        ${chips}
        <span class="cat-foot"><span class="cat-count">${meta}</span><span class="cat-arrow" aria-hidden="true">${ARROW}</span></span>
      </span>
    </article>`;
  }).join('') || '<p class="sec-sub">ยังไม่มีหมวดสินค้าที่เปิดแสดง</p>';

  // Mega panel
  /* กล่องแนะนำด้านขวา — ตั้งค่าที่หลังบ้าน (หน้าแรกและความน่าเชื่อถือ → เมนูหมวดสินค้า) · ไม่มีค่า = แบบเดิม
     สินค้าแนะนำ: เลือกเอง (ถ้ายังสั่งซื้อได้) ไม่งั้นสินค้าขายดีที่ติดป้าย "ขายดี" ตัวแรก (ตรงกับ src/lib/mega-promo.ts) */
  const MEGA = SHOP_CFG.mega && typeof SHOP_CFG.mega === 'object' ? SHOP_CFG.mega : {};
  const MF = Object.assign({ show: true, eyebrow: 'ตัวช่วยเลือกไฟ', title: 'ไม่แน่ใจว่าควรใช้รุ่นไหน?', text: 'ตอบ 3 ข้อ เราแนะนำรุ่นที่เหมาะพร้อมอุปกรณ์ที่ต้องใช้', cta: 'เริ่มเลือกไฟ', href: '/#finder', style: 'dark' }, MEGA.finder || {});
  const MB = Object.assign({ show: true, mode: 'auto', pick: '', label: 'ขายดีอันดับ 1', button: 'ใส่ตะกร้า' }, MEGA.best || {});
  const picked = MB.mode === 'pick' ? byId(MB.pick) : null;
  const best = !MB.show ? null : (canBuy(picked) ? picked : (PRODUCTS.find(p => p.badge === 'ขายดี' && canBuy(p)) || PRODUCTS.find(canBuy)));
  const mfHref = /^(\/(?!\/)|#[\w-]+$|https:\/\/|tel:|mailto:)/.test(MF.href || '') ? MF.href : '/#finder';
  const mfStyle = ['dark', 'orange', 'cream'].includes(MF.style) ? MF.style : 'dark';
  const promo = (MF.show ? `<div class="mp-finder mp-f-${mfStyle}" data-mega-finder>
          ${MF.eyebrow ? `<small>${esc(MF.eyebrow)}</small>` : ''}
          <b>${esc(MF.title)}</b>
          ${MF.text ? `<p>${esc(MF.text)}</p>` : ''}
          <a href="${esc(mfHref)}" data-mega-close>${esc(MF.cta)} <span aria-hidden="true">→</span></a>
        </div>` : '') + (best ? `<div class="mp-best" data-mega-best="${esc(best.id)}">
          <a class="thumb" href="/product/${encodeURIComponent(best.id)}" tabindex="-1" aria-hidden="true" data-mega-close>${thumb(best)}</a>
          <div>${MB.label ? `<small>${esc(MB.label)}</small>` : ''}<b><a href="/product/${encodeURIComponent(best.id)}" data-mega-close>${esc(best.name)}</a></b>
            <div class="row"><span class="pr">${baht(best.price)}</span><button type="button" data-add="${esc(best.id)}" data-mega-close>${esc(MB.button)}</button></div></div>
        </div>` : '');
  const FT = Object.assign({ text: '{n} หมวดสินค้า · ส่งไว 2–3 วัน', link: 'ดูหมวดสินค้าทั้งหมด' }, MEGA.foot || {});
  const footText = String(FT.text || '').slice(0, 80).replace(/\{n\}/g, String(n));
  const footLink = String(FT.link || '').slice(0, 40) || 'ดูหมวดสินค้าทั้งหมด';
  $('#megaPanel').innerHTML = `
    <div class="container mega-in${promo ? '' : ' no-promo'}">
      <div class="mega-cols" style="--cols:${Math.max(1, groups.length)}">
        ${groups.map(g => `<div class="mega-col">
          <p class="mega-gh">${esc(g.label)}</p>
          <ul>${g.items.map(c => `<li><a class="mega-link" href="${esc(catHref(c))}">
            <span class="mi">${catIcon(c)}</span><span><b>${esc(c.th)}</b><small>${esc(c.en)}</small></span></a></li>`).join('')}</ul>
        </div>`).join('')}
      </div>
      ${promo ? `<aside class="mega-promo" aria-label="แนะนำ">
        ${promo}
      </aside>` : ''}
    </div>
    <div class="mega-foot"><div class="container"><span data-mega-foot>${esc(footText)}</span><a href="/categories" data-mega-close data-mega-all>${esc(footLink)} →</a></div></div>`;

  // Drawer accordion (มือถือ)
  $('#drawerCats').innerHTML = groups.map((g, k) => `<div class="acc">
      <button class="acc-btn" type="button" aria-expanded="false" aria-controls="acc-${g.g}" id="accb-${g.g}">
        <span>${esc(g.label)}<span class="n">${g.items.length} หมวด</span></span>${CHEV}
      </button>
      <div class="acc-panel" id="acc-${g.g}" role="region" aria-labelledby="accb-${g.g}"><div>
        ${g.items.map(c => `<a href="${esc(catHref(c))}" data-close><span class="mi">${catIcon(c)}</span><span>${esc(c.th)}<small>${esc(c.en)}</small></span></a>`).join('')}
      </div></div>
    </div>`).join('');

  // ท้ายเว็บ: หมวดที่เลือกในหลังบ้าน (data-pick ตามลำดับ · รวมหมวดที่ไม่แสดงหน้าแรก) หรือ n หมวดแรก (data-n)
  const fc = $('#footerCats');
  if (fc) {
    const pick = String(fc.dataset.pick || '').split(',').filter(Boolean);
    const all = pick.length ? DEFAULT_CATEGORIES.map(normCat).filter(Boolean) : [];
    const list = pick.length ? pick.map(id => all.find(c => c.id === id)).filter(Boolean) : CATS.slice(0, Math.min(12, Math.max(1, Number(fc.dataset.n) || 6)));
    fc.innerHTML = list.map(c => `<li><a href="${esc(catHref(c))}"><span class="f-ic">${catIcon(c)}</span><span>${esc(c.th)}</span></a></li>`).join('');
  }
}
renderCats();

/* ---------- Mega dropdown: hover-intent + keyboard + touch (U12) ---------- */
const Mega = (() => {
  const wrap = $('#navMega'), btn = $('#megaBtn'), panel = $('#megaPanel');
  // ซ่อนเมนู "หมวดสินค้า" ในตั้งค่าเมนูหน้าร้าน → ไม่มีเมนูเลื่อนลง
  if (!wrap || !btn || !panel) return { open() {}, close() {}, isOpen: () => false };
  let tOpen = 0, tClose = 0, openedBy = '', leavePt = null, leaveAt = 0;
  const isOpen = () => wrap.classList.contains('open');
  function open(by){
    clearTimeout(tClose); clearTimeout(tOpen);
    if (isOpen()) return;
    openedBy = by || '';
    const sp = $('#searchPanel'); if (sp.classList.contains('open')){ sp.classList.remove('open'); $('#searchBtn').setAttribute('aria-expanded','false'); $('#suggestWrap').hidden = true; }
    wrap.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    CartPop.hide();
  }
  function close(focusBtn){
    clearTimeout(tClose); clearTimeout(tOpen);
    if (!isOpen()) return;
    wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) btn.focus();
  }
  const links = () => $$('a, button', panel);
  // safe triangle: จุดที่เมาส์ออก → ขอบบนซ้าย/ขวาของ panel
  function inTriangle(x, y){
    if (!leavePt) return false;
    const r = panel.getBoundingClientRect();
    const [ax, ay] = leavePt, bx = r.left, by = r.top, cx = r.right, cy = r.top;
    const s = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
    const d1 = s(x, y, ax, ay, bx, by), d2 = s(x, y, bx, by, cx, cy), d3 = s(x, y, cx, cy, ax, ay);
    return !(((d1 < 0) || (d2 < 0) || (d3 < 0)) && ((d1 > 0) || (d2 > 0) || (d3 > 0)));
  }
  function scheduleClose(){
    clearTimeout(tClose);
    tClose = setTimeout(close, 250);
  }
  wrap.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(tClose);
    if (!isOpen()){ clearTimeout(tOpen); tOpen = setTimeout(() => open('hover'), 120); }
  });
  wrap.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(tOpen);
    leavePt = [e.clientX, e.clientY]; leaveAt = Date.now();
    scheduleClose();
  });
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !isOpen() || !leavePt || wrap.contains(e.target)) return;
    // ยังเคลื่อนเข้าหา panel ในแนวทแยง → ยืดเวลาปิด (สูงสุด 1 วินาที)
    if (inTriangle(e.clientX, e.clientY) && Date.now() - leaveAt < 1000) scheduleClose();
  }, { passive: true });
  // "หมวดสินค้า" เป็นลิงก์ไปหน้าหมวดสินค้าทั้งหมด (/categories): คลิกเมาส์/Enter = ไปหน้านั้น · ชี้เมาส์ = เปิดเมนูเลื่อนลง
  // จอสัมผัส (ไม่มีการชี้ค้าง): แตะครั้งแรก = เปิดเมนู · แตะซ้ำขณะเปิดอยู่ = ไปหน้าหมวดสินค้าทั้งหมด · ปุ่ม ↓ = เปิดเมนูด้วยคีย์บอร์ด
  btn.addEventListener('click', e => {
    if (e.detail !== 0 && lastPointer !== 'mouse' && !isOpen()){ e.preventDefault(); open('click'); }
  });
  btn.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown'){ e.preventDefault(); open('key'); const l = links(); l[0] && l[0].focus(); }
    else if (e.key === 'Escape' && isOpen()){ e.preventDefault(); close(true); }
  });
  panel.addEventListener('keydown', e => {
    const l = links(), i = l.indexOf(document.activeElement);
    if (e.key === 'Escape'){ e.preventDefault(); close(true); return; }
    const cols = $$('.mega-col', panel);
    const colOf = el => cols.findIndex(c => c.contains(el));
    let t = null;
    if (e.key === 'ArrowDown') t = l[(i + 1) % l.length];
    else if (e.key === 'ArrowUp') t = l[(i - 1 + l.length) % l.length];
    else if (e.key === 'Home') t = l[0];
    else if (e.key === 'End') t = l[l.length - 1];
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft'){
      const c = colOf(document.activeElement), dir = e.key === 'ArrowRight' ? 1 : -1;
      if (c >= 0 && cols[c + dir]) t = cols[c + dir].querySelector('a');
      else if (c >= 0 && dir > 0) t = $('.mega-promo a, .mega-promo button', panel);
      else if (c < 0 && dir < 0 && cols.length) t = cols[cols.length - 1].querySelector('a');
    }
    if (t){ e.preventDefault(); t.focus(); }
  });
  wrap.addEventListener('focusout', e => { if (isOpen() && e.relatedTarget && !wrap.contains(e.relatedTarget)) close(); });
  panel.addEventListener('click', e => { if (e.target.closest('a, [data-mega-close]')) close(); });
  document.addEventListener('click', e => { if (isOpen() && !wrap.contains(e.target)) close(); });
  const api = { open, close, isOpen };
  /* เส้นไฟ LED ใต้หัวเว็บตอนเปิดเมนู (แบบ C ที่เจ้าของร้านเลือก 2026-12-22): เส้นบาง + เหลี่ยมชี้ขึ้นกลางปุ่ม "หมวดสินค้า"
     + จุดไฟกะพริบที่ปลายเหลี่ยม + แสงวิ่งออกจากเหลี่ยมไปซ้าย/ขวา · วาดใหม่ทุกครั้งที่เปิด/เปลี่ยนขนาดจอ (ตามตำแหน่งปุ่มจริง)
     อยู่นอก .mega (ที่ overflow:auto ตัดเหลี่ยมทิ้ง) · ลดการเคลื่อนไหว = เส้นนิ่ง */
  const header = $('#header');
  if (header && window.SVGElement){
    const NS = 'http://www.w3.org/2000/svg', led = document.createElement('div');
    led.className = 'mega-led'; led.setAttribute('aria-hidden', 'true'); led.setAttribute('data-mega-led', '');
    header.appendChild(led);
    const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let anims = [];
    const draw = () => {
      anims.forEach(a => a.cancel()); anims = [];
      if (!isOpen()) return;
      const hr = header.getBoundingClientRect(), br = btn.getBoundingClientRect();
      const W = Math.round(hr.width), x = Math.round(br.left - hr.left + br.width / 2), y = 11, h = 10, w = 11;
      if (!W || !br.width) return;
      const left = `M${x} ${y - h} L${x - w} ${y} H0`, right = `M${x} ${y - h} L${x + w} ${y} H${W}`;
      led.innerHTML = `<svg viewBox="0 0 ${W} 22" width="${W}" height="22" xmlns="${NS}">` +
        `<path class="ml-fill" d="M${x - w - 1} ${y + 1.5} L${x} ${y - h + .5} L${x + w + 1} ${y + 1.5} Z"/>` +
        `<path class="ml-base" d="M0 ${y} H${x - w} L${x} ${y - h} L${x + w} ${y} H${W}"/>` +
        `<path class="ml-run" d="${left}"/><path class="ml-run" d="${right}"/>` +
        `<circle class="ml-tip" cx="${x}" cy="${y - h}" r="3"/></svg>`;
      if (still()) return;
      led.querySelectorAll('.ml-run').forEach(p => {
        const L = p.getTotalLength(), seg = 90;
        p.style.strokeDasharray = `${seg} ${L + seg}`;
        if (p.animate) anims.push(p.animate([{ strokeDashoffset: seg }, { strokeDashoffset: -L }], { duration: Math.max(1600, L * 2.4), iterations: Infinity, easing: 'linear' }));
      });
    };
    new MutationObserver(() => { led.classList.toggle('on', isOpen()); if (isOpen()) draw(); else setTimeout(() => { if (!isOpen()) { anims.forEach(a => a.cancel()); anims = []; } }, 250); })
      .observe(wrap, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => { if (isOpen()) draw(); }, { passive: true });
  }
  return api;
})();

/* ---------- Drawer accordion (U16) ---------- */
$('#drawerCats').addEventListener('click', e => {
  const b = e.target.closest('.acc-btn'); if (!b) return;
  const acc = b.parentElement, open = !acc.classList.contains('open');
  acc.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
});

/* =========================================================
   MINI CART
   state: { productId: qty } — จำไว้ใน localStorage (ห่อ try/catch กันเบราว์เซอร์ที่ปิด storage)
   TODO: ย้าย state นี้ไป React (Context/Zustand) ตอนแยก component — server ตรวจราคาซ้ำตอนสั่งซื้อเสมอ
   ========================================================= */
const CART_KEY = 'mdw_cart', SEEN_KEY = 'mdw_cart_seen';
/* ตะกร้าดิบจากเครื่อง { slug: qty } — รวมสินค้าที่ไม่อยู่ในข้อมูลหน้าร้านแล้ว (ให้ server ตรวจและแจ้งลูกค้า) */
function rawCart(){
  const raw = LS.json(CART_KEY), out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw))
    Object.keys(raw).slice(0, 50).forEach(id => { const q = Math.floor(Number(raw[id])); if (q > 0) out[id] = Math.min(q, 999); });
  return out;
}
function loadCart(){
  const raw = rawCart(), out = {};
  Object.keys(raw).forEach(id => { const p = byId(id); if (canBuy(p) && maxQty(p) > 0) out[id] = Math.min(raw[id], maxQty(p)); });
  return out;
}
let cartAtLoad = rawCart();
let cart = loadCart();
/* ราคาที่ลูกค้าเห็นตอนใส่ตะกร้า { slug: บาท } — ใช้แจ้งเมื่อราคาเปลี่ยน */
const seenPrices = () => { const s = LS.json(SEEN_KEY); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; };
/* changed = รายการที่ลูกค้าเพิ่งใส่/แก้จำนวน → ราคาที่เห็นคือราคาต่อชิ้นของจำนวนนั้น (รวมราคาขายส่ง) */
function saveSeen(changed){ const old = seenPrices(), s = {}; Object.keys(cart).forEach(id => { const p = byId(id); s[id] = id !== changed && old[id] != null ? old[id] : unitPrice(p, cart[id]); }); LS.set(SEEN_KEY, JSON.stringify(s)); }
let cartFlags = {};      // { slug: ข้อความแจ้งใต้รายการ } จากการตรวจครั้งล่าสุด
let cartNotes = [];      // ข้อความสรุปด้านบนตะกร้า
let validating = null, validatedAt = 0;

/* U16: ตรวจตะกร้ากับ server — ราคาเปลี่ยน/ปิดขาย/ของหมด/สต็อกไม่พอ → ปรับให้และแจ้งลูกค้า */
function validateCart(force){
  // ครั้งแรกส่งจำนวนดิบจากเครื่อง (ยังไม่ถูกตัดตามข้อมูลที่แคชไว้) ให้ server เป็นผู้ตัดสิน
  const items = Object.assign({}, cart, cartAtLoad || {});
  if (!Object.keys(items).length){ cartAtLoad = null; return Promise.resolve(false); }
  if (validating) return validating;
  if (!force && Date.now() - validatedAt < 3000) return Promise.resolve(false);
  const body = $('#cartBody'); body.setAttribute('aria-busy', 'true');
  validating = fetch('/api/cart/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items, seen: seenPrices() }) })
    .then(r => r.ok ? r.json() : null)
    .then(res => {
      if (!res || !Array.isArray(res.lines)) return false;
      const next = {}, flags = {}, notes = [], seen = seenPrices();
      res.lines.forEach(l => {
        let p = byId(l.id);
        if (l.status !== 'gone'){
          // อัปเดตข้อมูลสินค้าในหน้าให้ตรงกับฐานข้อมูล (ตะกร้า, ป๊อปอัป, ปุ่มซื้อคู่กัน ใช้ชุดเดียวกัน)
          if (!p){ p = { id: l.id, name: l.name, cat: '', catId: '', specs: [], use: [], color: l.color || 'any' }; CATALOG.push(p); }
          // l.price = ราคาต่อชิ้นของจำนวนในบรรทัดนั้น (รวมราคาลด/ราคาขายส่ง) — ข้อมูลในหน้าไม่ตรง → ใช้ราคาจาก server
          if (unitPrice(p, l.qty || l.wanted || 1) !== l.price){ p.price = l.price; delete p.tiers; delete p.sale; }
          p.name = l.name; p.inStock = l.status !== 'out' && l.status !== 'ask';
          if (l.maxQty != null) p.maxQty = l.maxQty; else delete p.maxQty;
          if (l.img) p.img = l.img;
        }
        const nm = l.name || (p && p.name) || '';
        if (l.status === 'gone') notes.push(nm ? `นำ "${nm}" ออกจากตะกร้า เพราะปิดการขายแล้ว` : 'นำสินค้าที่ปิดการขายแล้วออกจากตะกร้า');
        else if (l.status === 'out') notes.push(`นำ "${nm}" ออกจากตะกร้า เพราะสินค้าหมด`);
        else if (l.status === 'ask') notes.push(`นำ "${nm}" ออกจากตะกร้า — สินค้านี้ต้องสอบถามราคาทาง LINE`);
        else if (l.status === 'qty'){ notes.push(`"${nm}" เหลือ ${l.qty} ชิ้น ปรับจำนวนในตะกร้าให้แล้ว`); flags[l.id] = `ปรับเป็น ${l.qty} ชิ้นตามสต็อก`; }
        else if (l.status === 'price'){ notes.push(`"${nm}" ราคาเปลี่ยนจาก ${baht(l.oldPrice)} เป็น ${baht(l.price)}`); flags[l.id] = `ราคาเดิม ${baht(l.oldPrice)}`; }
        if (l.qty > 0){ next[l.id] = l.qty; seen[l.id] = l.price; } else delete seen[l.id];
      });
      cartAtLoad = null;
      const changed = notes.length > 0 || JSON.stringify(next) !== JSON.stringify(cart);
      // ข้อความเดิมยังแสดงอยู่จนกว่าลูกค้าจะแก้ตะกร้า/ปิดตะกร้า (การตรวจซ้ำที่ไม่พบอะไรใหม่ไม่ลบข้อความ)
      cart = next; if (notes.length){ cartFlags = flags; cartNotes = notes; }
      LS.set(CART_KEY, JSON.stringify(cart)); LS.set(SEEN_KEY, JSON.stringify(seen));
      renderCart();
      if (notes.length && !cartEl.classList.contains('open')) toast(notes.length === 1 ? notes[0] : `ตะกร้ามีการเปลี่ยนแปลง ${notes.length} รายการ — เปิดตะกร้าเพื่อดูรายละเอียด`);
      document.dispatchEvent(new CustomEvent('mdw:cart-validated', { detail: { changed, notes } }));
      return changed;
    })
    .catch(() => false)
    .finally(() => { validating = null; validatedAt = Date.now(); body.removeAttribute('aria-busy'); });
  return validating;
}

const cartEl = document.getElementById('cart');
const saveCart = changed => { LS.set(CART_KEY, JSON.stringify(cart)); saveSeen(changed); };
const cartQty = () => Object.values(cart).reduce((a,b) => a + b, 0);
const cartSum = () => Object.entries(cart).reduce((s,[id,q]) => s + unitPrice(byId(id), q) * q, 0);
const capCount = n => n > 99 ? '99+' : String(n);
const cartAria = n => n ? `ตะกร้า ${n} ชิ้น` : 'ตะกร้า ว่าง';

function addToCart(id, qty = 1, mode = 'open'){ // mode: open | toast | silent
  const p = byId(id);
  if (!p) return false;
  if (!canBuy(p)){ toast(p.price > 0 ? `"${p.name}" สินค้าหมดชั่วคราว` : `"${p.name}" กรุณาสอบถามราคาทาง LINE`); return false; }
  const want = (cart[id] || 0) + qty;
  if (want > maxQty(p)) toast(`"${p.name}" มีสินค้าเหลือ ${maxQty(p)} ชิ้น`);
  cart[id] = Math.min(want, maxQty(p));
  if (!cart[id]){ delete cart[id]; return false; }
  saveCart(id); renderCart();
  ['cartCount', 'fabCount'].forEach(k => { const c = document.getElementById(k); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); });
  if (mode === 'open') openCart(); else if (mode === 'toast') toast('เพิ่ม "' + byId(id).name + '" ลงตะกร้าแล้ว');
  window.mdwTrack('add_to_cart', { value: p.price * qty, items: [{ id: p.id, name: p.name, price: p.price, qty }] });
  return true;
}
function setQty(id, q){
  const p = byId(id);
  if (p && q > maxQty(p)) toast(`"${p.name}" มีสินค้าเหลือ ${maxQty(p)} ชิ้น`);
  if (q <= 0 || !p) delete cart[id]; else cart[id] = Math.min(q, maxQty(p));
  delete cartFlags[id]; cartNotes = [];
  saveCart(id); renderCart();
}
function renderBadges(){
  const n = cartQty();
  [['cartCount', 'cartBtn'], ['fabCount', 'fabCart']].forEach(([c, b]) => {
    const el = document.getElementById(c);
    el.textContent = capCount(n); el.hidden = n === 0;
    document.getElementById(b).setAttribute('aria-label', cartAria(n));
  });
  CartPop.render();
  updateFabs();
}
function renderCart(){
  const n = cartQty();
  renderBadges();
  document.getElementById('cartHeadCount').textContent = n ? `(${n} ชิ้น)` : '';
  const sum = cartSum(), fee = n ? tierFee(sum) : 0;
  document.getElementById('cartTotal').textContent = baht(sum);
  document.getElementById('cartShip').innerHTML = !SHIP_TIERS.length ? 'คำนวณตอนชำระเงิน' : fee === 0 ? '<span class="free">ส่งฟรี</span>' : baht(fee);
  document.getElementById('cartGrand').textContent = baht(sum + fee);
  const bar = document.getElementById('cartShipBar');
  bar.hidden = !n || !FREE_SHIP;
  if (n && FREE_SHIP){
    const left = Math.max(0, Math.round((FREE_SHIP - sum) * 100) / 100), pct = Math.min(100, sum / FREE_SHIP * 100);
    bar.classList.toggle('done', left <= 0);
    bar.innerHTML = (left > 0 ? `ซื้อเพิ่มอีก <b>${baht(left)}</b> รับสิทธิ์ส่งฟรี` : '<b>ยอดนี้ได้รับสิทธิ์ส่งฟรี</b>')
      + `<span class="bar" role="progressbar" aria-label="ความคืบหน้าสู่ส่งฟรี" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct.toFixed(1)}%"></i></span>`;
  }
  const note = document.getElementById('cartNotice');
  note.hidden = !cartNotes.length;
  note.innerHTML = cartNotes.length ? `<b>ตะกร้าอัปเดตตามข้อมูลล่าสุดของร้าน</b><ul>${cartNotes.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '';
  document.getElementById('cartFoot').style.display = n ? '' : 'none';
  const body = document.getElementById('cartBody');
  if (!n){
    body.innerHTML = `<div class="cart-empty"><b>ยังไม่มีสินค้าในตะกร้า</b>ลองใช้ตัวช่วยเลือกไฟ เพื่อหารุ่นที่เหมาะกับพื้นที่ของคุณ
      <br><a href="/#finder" class="btn btn-primary" data-cart-close>ช่วยเลือกไฟ</a></div>` + recentHtml();
    return;
  }
  const items = Object.entries(cart).map(([id,q]) => { const p = byId(id), u = unitPrice(p, q); return `
    <div class="ci">
      <a class="ci-thumb" href="/product/${encodeURIComponent(p.id)}" tabindex="-1" aria-hidden="true">${thumb(p)}</a>
      <div>
        <div class="ci-name"><a href="/product/${encodeURIComponent(p.id)}">${esc(p.name)}</a></div>
        <div class="ci-unit">${baht(u)} / ชิ้น${u < p.price ? ` <span class="ci-tier">ราคาขายส่ง (ปกติ ${baht(p.price)})</span>` : ''}</div>${cartFlags[id] ? `<div class="ci-flag">${esc(cartFlags[id])}</div>` : ''}
        <div class="qty">
          <button data-qty="${esc(id)}" data-d="-1" aria-label="ลดจำนวน ${esc(p.name)}">−</button>
          <span aria-label="จำนวน">${q}</span>
          <button data-qty="${esc(id)}" data-d="1" aria-label="เพิ่มจำนวน ${esc(p.name)}">+</button>
        </div>
      </div>
      <div class="ci-right">
        <div class="ci-line">${baht(u * q)}</div>
        <button class="ci-del" data-del="${esc(id)}" aria-label="ลบ ${esc(p.name)} ออกจากตะกร้า">ลบ</button>
      </div>
    </div>`; }).join('');
  // ซื้อคู่กัน: โคมที่ต้องใช้หม้อแปลงแต่ยังไม่มีหม้อแปลงแรงดันเดียวกันในตะกร้า → เตือน + หม้อแปลงตรงรุ่น (ปิดได้ในหลังบ้าน)
  const ids = Object.keys(cart);
  const miss = PAIR_WARN ? missingPsu(ids) : [];
  // แบบเดิม (ปิดการเตือน): แนะนำหม้อแปลงทั่วไปเมื่อมีโคมที่ไม่ใช่ชุดพร้อมใช้ · ท่อหดกันน้ำเสมอ
  const needPsu = !PAIR_WARN && ids.some(id => !byId(id).acc && !byId(id).kit);
  const warnIds = new Set(miss.flatMap(m => m.psus.map(p => p.id)));
  const ups = [needPsu && FINDER_ACC.psu, FINDER_ACC.shrink].map(id => id && byId(id)).filter(p => canBuy(p) && !cart[p.id] && !warnIds.has(p.id));
  body.innerHTML = items + (miss.length ? `
    <div class="pair-warn" data-pair-warn>${miss.map(m => `
      <p><b>⚠️ ${esc(m.names)} ต้องใช้หม้อแปลง ${esc(m.need)}</b> — ยังไม่มีในตะกร้า</p>${m.psus.map(p => `
      <div class="up-item"><div><b>${esc(p.name)}</b><small>${baht(unitPrice(p, 1))}</small></div>
      <button data-up="${esc(p.id)}" aria-label="เพิ่ม ${esc(p.name)}">+ เพิ่ม</button></div>`).join('') || '<small>สอบถามรุ่นหม้อแปลงที่เหมาะได้ทาง LINE</small>'}`).join('')}
    </div>` : '') + (ups.length ? `
    <div class="upsell"><h3>มักซื้อคู่กัน</h3>${ups.map(p => `
      <div class="up-item"><div><b>${esc(p.name)}</b><small>${baht(p.price)}</small></div>
      <button data-up="${esc(p.id)}" aria-label="เพิ่ม ${esc(p.name)}">+ เพิ่ม</button></div>`).join('')}
    </div>` : '');
}

/* U9: สินค้าที่ดูล่าสุด (localStorage "mdw_recent" = [{ id, t }] ≤ 8 รายการ, ไม่ใช้คุกกี้) ใต้ตะกร้าว่าง
   ชื่อ/ราคา/รูปอ่านจาก CATALOG ปัจจุบัน → สินค้าที่ปิดขายแล้วไม่แสดง ราคาเป็นปัจจุบันเสมอ */
function recentHtml(){
  const raw = LS.json('mdw_recent');
  if (!Array.isArray(raw)) return '';
  const items = raw.filter(e => e && typeof e.id === 'string').map(e => byId(e.id.slice(0, 200))).filter(Boolean).slice(0, 4);
  if (!items.length) return '';
  return `<div class="cart-recent"><h3>สินค้าที่คุณดูล่าสุด</h3><ul>${items.map(p => {
    const img = safeImg(p.img);
    return `<li><a href="/product/${encodeURIComponent(p.id)}">${img ? `<img src="${esc(img)}" alt="" width="56" height="56" loading="lazy" decoding="async">` : '<span class="ph"></span>'}<span class="nm">${esc(p.name)}</span><b>${priceTxt(p)}</b></a></li>`;
  }).join('')}</ul></div>`;
}

/* โฟกัสในหน้าต่าง (drawer/cart) — จำปุ่มที่เปิด, วนโฟกัสด้วย Tab, คืนโฟกัสตอนปิด */
function trapFocus(container, e){
  const f = $$('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])', container).filter(el => el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
}
let cartReturn = null;
function openCart(from){
  renderCart(); CartPop.hide(); Mega.close();
  validateCart(); // U16: ตรวจราคา/สต็อกล่าสุดทุกครั้งที่เปิดตะกร้า
  cartReturn = (from && from.focus) ? from : document.activeElement;
  cartEl.classList.add('open'); cartEl.setAttribute('aria-hidden','false'); document.body.classList.add('locked');
  setTimeout(() => { const b = $('.cart-head [data-cart-close]'); b && b.focus({ preventScroll: true }); }, 30);
}
function closeCart(){
  if (!cartEl.classList.contains('open')) return;
  cartNotes = [];
  cartEl.classList.remove('open'); cartEl.setAttribute('aria-hidden','true'); document.body.classList.remove('locked');
  if (cartReturn && document.contains(cartReturn)) cartReturn.focus({ preventScroll: true });
}
cartEl.addEventListener('keydown', e => { if (e.key === 'Tab') trapFocus($('.cart-panel'), e); });

document.getElementById('cartBtn').onclick = e => openCart(e.currentTarget);
document.getElementById('fabCart').onclick = e => openCart(e.currentTarget);
cartEl.addEventListener('click', e => {
  const q = e.target.closest('[data-qty]');
  if (q){ const id = q.dataset.qty; setQty(id, cart[id] + Number(q.dataset.d)); return; }
  const d = e.target.closest('[data-del]');
  if (d){ setQty(d.dataset.del, 0); $('.cart-head [data-cart-close]').focus(); return; }
  const u = e.target.closest('[data-up]');
  if (u){ addToCart(u.dataset.up, 1, 'silent'); return; }
  if (e.target.closest('[data-cart-close]')) closeCart();
});
document.getElementById('checkoutBtn').onclick = async e => {
  const b = e.currentTarget; b.disabled = true;
  const changed = await validateCart(true);
  b.disabled = false;
  // ตะกร้าเปลี่ยน (ราคา/สต็อก) → ให้ลูกค้าเห็นข้อความก่อน แล้วค่อยกดสั่งซื้ออีกครั้ง
  if (changed || !cartQty()){ const n = $('#cartNotice'); if (!n.hidden){ n.tabIndex = -1; n.focus(); } return; }
  location.href = '/checkout';
};

// ปุ่ม "ใส่ตะกร้า" — ยืนยันด้วยสถานะ ✓ เพิ่มแล้ว (U23) + เปิดตะกร้า
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  if (!b) return;
  addToCart(b.dataset.add, 1, 'silent');
  if (b.classList.contains('add-btn')){
    // ปุ่มบนการ์ดมีไอคอนรถเข็น + ป้ายข้อความ (.add-lbl) — เปลี่ยนเฉพาะข้อความ ไอคอนอยู่เหมือนเดิม
    const lbl = b.querySelector('.add-lbl') || b;
    clearTimeout(b._t);
    if (!b._lbl) b._lbl = lbl.textContent;
    b.classList.add('added'); lbl.textContent = '✓ เพิ่มแล้ว';
    b._t = setTimeout(() => { b.classList.remove('added'); lbl.textContent = b._lbl; }, 1500);
  }
  openCart(b);
});

/* ---------- การ์ดสินค้า: ชี้เมาส์ค้าง → รูปทั้งหมดของสินค้าเลื่อนไปทางซ้ายแบบ fade ทีละรูป + ตัวนับ "2 จาก 5" ----------
   รูปอยู่ใน data-more ของ .prod-img (โหลดเมื่อชี้ครั้งแรกเท่านั้น) · เฉพาะอุปกรณ์ที่มีเมาส์ · ลดการเคลื่อนไหว = เปลี่ยนรูปแบบ fade อย่างเดียว */
(() => {
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const STEP = 1300;
  const start = card => {
    const box = card.querySelector('.prod-img[data-more]');
    const cover = box && box.querySelector('img');
    if (!box || !cover || box._run) return;
    if (!box._slides){
      const urls = [cover.currentSrc || cover.src, ...box.dataset.more.split(' ').filter(Boolean)];
      const layer = document.createElement('span');
      layer.className = 'pi-slides'; layer.setAttribute('aria-hidden', 'true');
      box._slides = urls.map((u, i) => {
        const im = document.createElement('img');
        im.alt = ''; im.decoding = 'async'; im.dataset.src = u;
        if (i === 0){ im.src = u; im.className = 'on'; }
        layer.appendChild(im);
        return im;
      });
      const count = document.createElement('span');
      count.className = 'pi-count'; count.setAttribute('aria-hidden', 'true');
      box.append(layer, count);
      box._count = count; box._i = 0;
    }
    const sl = box._slides, n = sl.length;
    const load = im => { if (!im.src) im.src = im.dataset.src; };
    load(sl[1 % n]);
    box.classList.add('pi-play');
    box._count.textContent = `${box._i + 1} จาก ${n}`;
    const next = () => {
      const cur = sl[box._i], ni = (box._i + 1) % n, nx = sl[ni];
      load(nx); load(sl[(ni + 1) % n]); // โหลดรูปถัดไปไว้ก่อน
      const go = () => {
        if (!box._run) return;
        cur.className = 'off'; nx.className = 'on';
        box._i = ni; box._count.textContent = `${ni + 1} จาก ${n}`;
      };
      if (nx.complete) go(); else { nx.addEventListener('load', go, { once: true }); nx.addEventListener('error', go, { once: true }); }
    };
    box._run = setTimeout(function tick(){ next(); box._run = setTimeout(tick, STEP); }, 650);
  };
  const stop = card => {
    const box = card.querySelector('.prod-img[data-more]');
    if (!box || !box._run) return;
    clearTimeout(box._run); box._run = 0;
    box.classList.remove('pi-play');
    // กลับไปภาพปก (fade)
    box._slides.forEach((im, i) => { im.className = i === 0 ? 'on' : ''; });
    box._i = 0;
  };
  document.addEventListener('mouseover', e => {
    const card = e.target.closest && e.target.closest('.prod-card');
    if (card && !card.contains(e.relatedTarget)) start(card);
  });
  document.addEventListener('mouseout', e => {
    const card = e.target.closest && e.target.closest('.prod-card');
    if (card && !card.contains(e.relatedTarget)) stop(card);
  });
})();

/* ---------- Cart hover preview (U20, เดสก์ท็อป) ---------- */
const CartPop = (() => {
  const wrap = $('#cartWrap'), pop = $('#cartPop');
  const can = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1025px)');
  let t = 0;
  const show = () => { if (!can.matches || cartEl.classList.contains('open')) return; render(); wrap.classList.add('pop-open'); pop.setAttribute('aria-hidden', 'false'); };
  const hide = () => { clearTimeout(t); wrap.classList.remove('pop-open'); pop.setAttribute('aria-hidden', 'true'); };
  function render(){
    const n = cartQty(), items = Object.entries(cart);
    pop.innerHTML = n ? `
      <div class="cp-head"><span>ในตะกร้า</span><b>${n} ชิ้น</b></div>
      <ul>${items.slice(0, 3).map(([id, q]) => `<li><span>${esc(byId(id).name)}</span><span>× ${q}</span></li>`).join('')}</ul>
      ${items.length > 3 ? `<p class="cp-more">และอีก ${items.length - 3} รายการ</p>` : ''}
      <div class="cp-sum"><span>ยอดรวมสินค้า</span><b>${baht(cartSum())}</b></div>
      <button class="btn btn-primary btn-sm" type="button" data-pop-open tabindex="-1">ดูตะกร้า</button>`
      : `<div class="cp-head"><span>ตะกร้าสินค้า</span><b>0 ชิ้น</b></div>
      <p class="cp-empty">ยังไม่มีสินค้าในตะกร้า</p>
      <a class="btn btn-outline btn-sm" href="/#products" data-pop-close tabindex="-1">ดูสินค้าขายดี</a>`;
  }
  wrap.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; clearTimeout(t); t = setTimeout(show, 150); });
  wrap.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; clearTimeout(t); t = setTimeout(hide, 250); });
  pop.addEventListener('click', e => {
    if (e.target.closest('[data-pop-open]')) openCart($('#cartBtn'));
    else if (e.target.closest('[data-pop-close]')) hide();
  });
  return { show, hide, render };
})();

/* ---------- Floating cart + back-to-top (U20, U24) ---------- */
const fabCart = $('#fabCart'), toTop = $('#toTop'), header = document.getElementById('header');
const mobileMQ = matchMedia('(max-width: 768px)');
function setFab(el, show){ el.classList.toggle('is-hidden', !show); el.tabIndex = show ? 0 : -1; el.setAttribute('aria-hidden', show ? 'false' : 'true'); }
function updateFabs(){
  const y = window.scrollY;
  // header เป็น sticky — offsetTop เปลี่ยนตามการเลื่อน จึงใช้ตำแหน่งปลายสไลเดอร์เทียบกับขอบบนแทน
  const sl = $('#slider');
  const pastHeader = sl ? sl.getBoundingClientRect().top < -header.offsetHeight : y > header.offsetHeight;
  setFab(fabCart, mobileMQ.matches && pastHeader && cartQty() > 0);
  setFab(toTop, y > 700);
}
toTop.addEventListener('click', () => {
  scrollTo({ top: 0, behavior: RM.matches ? 'auto' : 'smooth' });
  $('#logoLink').focus({ preventScroll: true });
});
let scrollRaf = 0;
addEventListener('scroll', () => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; header.classList.toggle('scrolled', scrollY > 8); updateFabs(); });
}, { passive: true });
mobileMQ.addEventListener && mobileMQ.addEventListener('change', updateFabs);
renderCart();

/* ---------- Toast ---------- */
let tt;
function toast(msg){
  const t = document.getElementById('toast');
  t.querySelector('span').textContent = msg;
  t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2400);
}

/* =========================================================
   SEARCH + instant suggestions (U21)
   ========================================================= */
(() => {
  const panel = $('#searchPanel'), btn = $('#searchBtn'), input = $('#q'), box = $('#suggestWrap'), list = $('#suggest'), status = $('#sgStatus');
  const SEARCH_URL = '/search?q=';
  // ต้องตรงกับ normWord ใน src/lib/search.ts (ตัวพิมพ์ เว้นวรรค ขีด จุด ไม่มีผล)
  const norm = s => String(s).normalize('NFC').toLowerCase().replace(/[​-‍﻿]/g, '').replace(/[\s\-_./,()[\]"'“”+]+/g, '');
  // คำพ้อง ไทย ↔ อังกฤษ จากหลังบ้าน (/admin/search) — คำใดคำหนึ่งในกลุ่มเจอก็นับว่าเจอ
  const SYN = new Map();
  (Array.isArray(MDW_DATA.synonyms) ? MDW_DATA.synonyms : []).forEach(g => {
    const words = (Array.isArray(g) ? g : []).map(norm).filter(Boolean);
    words.forEach(w => { const set = SYN.get(w) || new Set(); words.forEach(o => { if (o !== w) set.add(o); }); SYN.set(w, set); });
  });
  const alts = t => [t, ...(SYN.get(t) || [])];
  const INDEX = CATALOG.map(p => ({ p, name: norm(p.name), sku: norm(p.sku || ''), hay: norm([p.name, p.sku || '', p.cat, (p.specs || []).join(' '), p.kw || ''].join(' ')) }));
  let results = [], sel = -1, approx = false;

  /* ระยะแก้ไขน้อยสุดของคำเมื่อเทียบกับช่วงใดช่วงหนึ่งในข้อความ (พิมพ์ผิดเล็กน้อยยังเจอ) */
  function fuzzy(text, pat, k){
    const m = pat.length; let prev = Array.from({ length: m + 1 }, (_, i) => i), cur = new Array(m + 1), best = m;
    for (let j = 1; j <= text.length; j++){
      cur[0] = 0; const c = text.charCodeAt(j - 1);
      for (let i = 1; i <= m; i++) cur[i] = Math.min(prev[i - 1] + (pat.charCodeAt(i - 1) === c ? 0 : 1), prev[i] + 1, cur[i - 1] + 1);
      if (cur[m] < best) best = cur[m];
      if (!best) return 0;
      [prev, cur] = [cur, prev];
    }
    return best <= k ? best : Infinity;
  }
  const budget = n => n >= 8 ? 2 : n >= 4 ? 1 : 0;

  function search(q){
    const toks = q.trim().split(/\s+/).map(norm).filter(Boolean).slice(0, 8);
    approx = false;
    if (!toks.length) return [];
    const strict = tokens => INDEX.map(x => {
      let score = 0;
      for (const t of tokens){
        if (!alts(t).some(a => x.hay.includes(a))) return null;
        score += x.sku && x.sku === t ? 6 : x.sku && x.sku.startsWith(t) ? 4 : x.name.startsWith(t) ? 3 : x.name.includes(t) ? 2 : 1;
      }
      return { p: x.p, score: score + (x.p.best ? .5 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score).map(x => x.p);
    let out = strict(toks);
    if (!out.length && toks.length > 1) out = strict([toks.join('')]);
    if (out.length) return out.slice(0, 6);
    // ผลใกล้เคียง: พิมพ์ผิด 1–2 ตัว (ตามความยาวคำ) หรือส่วนต้นของคำ ≥ 60%
    const near = (x, t) => {
      let best = 0;
      for (const a of alts(t)){
        if (x.hay.includes(a)) return 1;
        const k = budget(a.length);
        if (k){ const d = fuzzy(x.hay, a, k); if (d !== Infinity) best = Math.max(best, 1 - d / (a.length + 1)); }
        for (let n = a.length - 1, min = Math.max(2, Math.ceil(a.length * .6)); n >= min; n--) if (x.hay.includes(a.slice(0, n))){ best = Math.max(best, n / a.length); break; }
      }
      return best;
    };
    const loose = INDEX.map(x => { let score = 0, all = true; toks.forEach(t => { const v = near(x, t); if (!v) all = false; score += v; }); return { p: x.p, score: all ? score + .5 : score }; })
      .filter(x => x.score >= Math.max(.6, toks.length * .5)).sort((a, b) => b.score - a.score).slice(0, 6).map(x => x.p);
    approx = loose.length > 0;
    return loose;
  }
  function highlight(name, q){
    const t = q.trim().split(/\s+/).sort((a, b) => b.length - a.length)[0] || '';
    const i = t ? name.toLowerCase().indexOf(t.toLowerCase()) : -1;
    if (i < 0) return esc(name);
    return esc(name.slice(0, i)) + '<mark>' + esc(name.slice(i, i + t.length)) + '</mark>' + esc(name.slice(i + t.length));
  }
  const linkFor = p => '/product/' + encodeURIComponent(p.id);
  function show(on){ box.hidden = !on; input.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  function render(){
    const q = input.value;
    if (!q.trim()){ show(false); results = []; sel = -1; input.removeAttribute('aria-activedescendant'); status.textContent = ''; return; }
    results = search(q); sel = -1; input.removeAttribute('aria-activedescendant');
    if (!results.length){
      list.innerHTML = `<div class="sg-empty" role="option" aria-disabled="true" aria-selected="false"><b>ไม่พบสินค้า “${esc(q.trim())}”</b>ลองคำอื่น เช่น “ไฟใต้น้ำ” “สระ” “RGB” หรือ <a href="/#finder" data-sg-close>ให้เราช่วยเลือกรุ่น</a></div>`;
      $('#sgFoot').hidden = true;
      status.textContent = 'ไม่พบสินค้า';
    } else {
      list.innerHTML = results.map((p, i) => `<a class="sg-opt" role="option" id="sg-${i}" aria-selected="false" href="${esc(linkFor(p))}" tabindex="-1">
        <span class="thumb">${thumb(p, 'span')}</span>
        <span><b>${highlight(p.name, q)}</b><small>${esc(p.cat)}${p.sku ? ' · ' + esc(p.sku) : ''}</small></span>
        <span class="pr">${priceTxt(p)}</span></a>`).join('');
      if (approx) list.insertAdjacentHTML('afterbegin', '<div class="sg-approx" role="option" aria-disabled="true" aria-selected="false">ไม่พบคำที่ตรงทั้งหมด · แสดงผลที่ใกล้เคียง</div>');
      $('#sgFoot').hidden = false;
      status.textContent = approx ? `ผลใกล้เคียง ${results.length} รายการ` : `พบ ${results.length} รายการ`;
    }
    show(true);
  }
  function move(d){
    if (!results.length) return;
    sel += d;
    if (sel >= results.length) sel = -1;
    else if (sel < -1) sel = results.length - 1;
    $$('.sg-opt', list).forEach((o, i) => o.setAttribute('aria-selected', i === sel ? 'true' : 'false'));
    if (sel >= 0){ const o = $('#sg-' + sel); input.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  input.addEventListener('input', render);
  input.addEventListener('focus', () => { if (input.value.trim()) render(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown'){ e.preventDefault(); if (box.hidden) render(); move(1); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); move(-1); }
    else if (e.key === 'Enter' && sel >= 0){ e.preventDefault(); $('#sg-' + sel).click(); }
    else if (e.key === 'Escape'){
      e.stopPropagation();
      if (!box.hidden){ show(false); } else { closePanel(true); }
    }
  });
  list.addEventListener('click', e => { if (e.target.closest('[data-sg-close]')) closePanel(); });
  $('#searchForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q){ input.focus(); return; }
    location.href = SEARCH_URL + encodeURIComponent(q);
  });
  function openPanel(){ panel.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); Mega.close(); input.focus(); }
  function closePanel(focusBtn){ panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); show(false); if (focusBtn) btn.focus(); }
  btn.addEventListener('click', () => panel.classList.contains('open') ? closePanel() : openPanel());
  document.addEventListener('click', e => { if (!box.hidden && !e.target.closest('.search-box')) show(false); });
})();

/* ---------- Mobile drawer ---------- */
const drawer = document.getElementById('drawer'), menuBtn = document.getElementById('menuBtn');
function openDrawer(){ drawer.classList.add('open'); drawer.setAttribute('aria-hidden','false'); menuBtn.setAttribute('aria-expanded','true'); document.body.classList.add('locked');
  setTimeout(() => $('.drawer-top [data-close]').focus({ preventScroll: true }), 30); }
function closeDrawer(){ if (!drawer.classList.contains('open')) return; drawer.classList.remove('open'); drawer.setAttribute('aria-hidden','true'); menuBtn.setAttribute('aria-expanded','false'); document.body.classList.remove('locked'); menuBtn.focus({ preventScroll: true }); }
menuBtn.onclick = openDrawer;
drawer.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); });
drawer.addEventListener('keydown', e => { if (e.key === 'Tab') trapFocus($('.drawer-panel'), e); });

addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (cartEl.classList.contains('open')) closeCart();
  else if (drawer.classList.contains('open')) closeDrawer();
  else if (Mega.isOpen()) Mega.close(true);
  CartPop.hide();
});

/* =========================================================
   ANNOUNCEMENT BAR (U22)
   ========================================================= */
(() => {
  const bar = $('#topbar'), KEY = 'mdw_topbar_closed';
  const hide = () => { document.documentElement.style.setProperty('--tb-h', '0px'); };
  // ร้านปิดแถบประกาศในหลังบ้าน → server ไม่ส่งแถบมาเลย
  if (!bar){ hide(); return; }
  const VER = bar.dataset.ver || 'v1', host = $('#tbMsgs');
  // ลูกค้าปิดข้อความนี้ไปแล้ว — เห็นใหม่เมื่อร้านเปลี่ยนข้อความ
  if (LS.get(KEY) === VER){ bar.remove(); hide(); return; }
  let i = 0, paused = false;
  bar.addEventListener('pointerenter', () => paused = true);
  bar.addEventListener('pointerleave', () => paused = false);
  bar.addEventListener('focusin', () => paused = true);
  bar.addEventListener('focusout', () => paused = false);
  const els = $$('.tb-msg', host);
  const timer = els.length > 1 ? setInterval(() => {
    if (paused || document.hidden) return;
    els[i].classList.remove('on'); els[i].setAttribute('aria-hidden', 'true');
    i = (i + 1) % els.length;
    els[i].classList.add('on'); els[i].removeAttribute('aria-hidden');
  }, 5000) : 0;
  $('#tbClose').addEventListener('click', () => { clearInterval(timer); LS.set(KEY, VER); bar.remove(); hide(); window.mdwLayoutSync && window.mdwLayoutSync(); $('#logoLink').focus(); });
})();

/* =========================================================
   PDPA CONSENT (U27/U28) — แยกประเภท: จำเป็น (เสมอ) · วิเคราะห์ (GA4) · การตลาด (Meta Pixel)
   "ยอมรับทั้งหมด" / "เฉพาะที่จำเป็น" / ตั้งค่าเอง — เปลี่ยนได้ตลอดจาก "ตั้งค่าคุกกี้" ท้ายเว็บ
   ========================================================= */
(() => {
  const el = $('#consent'), KEY = 'mdw_consent', prefs = $('#consentPrefs'), setBtn = $('#consentSettings');
  const saved = LS.json(KEY);
  const slider = $('#slider');
  let lift = 0;
  function sync(){
    const h = el.hidden ? 0 : el.offsetHeight;
    document.documentElement.style.setProperty('--consent-h', h + 'px');
    // ยกเนื้อหา/ปุ่มควบคุมสไลด์ขึ้นเท่าที่แบนเนอร์บังขอบล่างของสไลเดอร์ (ณ ตำแหน่งบนสุดของหน้า)
    // คำนวณเฉพาะตอนแผงตั้งค่าปิด เพื่อไม่ให้เนื้อหาสไลด์กระโดดตอนกด "ตั้งค่า"
    if (el.hidden || !slider) lift = 0;
    else if (prefs.hidden){
      const bottom = slider ? slider.getBoundingClientRect().bottom + window.scrollY : 0;
      lift = Math.round(clamp(bottom - (window.innerHeight - h) + 8, 0, 160));
    }
    if (slider) slider.style.setProperty('--lift', lift + 'px');
  }
  window.mdwLayoutSync = sync;
  addEventListener('resize', sync);
  const ro = window.ResizeObserver ? new ResizeObserver(sync) : null;
  function openBanner(withPrefs){
    const s = LS.json(KEY) || {};
    $('#ckAnalytics').checked = !!s.analytics; $('#ckMarketing').checked = !!s.marketing;
    el.hidden = false; prefs.hidden = !withPrefs; setBtn.setAttribute('aria-expanded', withPrefs ? 'true' : 'false');
    ro ? ro.observe(el) : sync(); sync();
  }
  function save(analytics, marketing){
    LS.set(KEY, JSON.stringify({ v: 1, necessary: true, analytics, marketing, at: new Date().toISOString() }));
    el.hidden = true; sync(); ro && ro.unobserve(el);
    document.dispatchEvent(new Event('mdw:consent')); // analytics.js โหลด/หยุดสคริปต์ตามที่เลือก
    toast('บันทึกการตั้งค่าคุกกี้แล้ว');
  }
  if (!saved || saved.v !== 1) openBanner(false);
  $('#consentAccept').onclick = () => save(true, true);
  setBtn.onclick = () => { const o = prefs.hidden; prefs.hidden = !o; setBtn.setAttribute('aria-expanded', o ? 'true' : 'false'); sync(); };
  $('#consentSave').onclick = () => save($('#ckAnalytics').checked, $('#ckMarketing').checked);
  $('#consentReject').onclick = () => save(false, false);
  // ปุ่ม "ตั้งค่าคุกกี้" ท้ายเว็บ + ลิงก์อื่นที่มี data-open-consent (เช่น หน้าคำขอ PDPA)
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#openConsent, [data-open-consent]');
    if (!b) return;
    e.preventDefault(); openBanner(true); $('#ckAnalytics').focus();
  });
})();

/* ตะกร้าเปลี่ยนจากแท็บอื่น → อัปเดตตาม */
addEventListener('storage', e => {
  if (e.key === null || e.key === CART_KEY){ cart = loadCart(); renderCart(); }
});
/* ตรวจตะกร้ากับ server ตั้งแต่เปิดหน้า (ป้ายจำนวน/ยอดถูกต้องเสมอ) */
if (Object.keys(cartAtLoad || {}).length) setTimeout(() => { if (!validatedAt) validateCart(true); }, 400);
/* หน้าสินค้า → event view_item (ส่งจริงเมื่อยินยอมคุกกี้วิเคราะห์/การตลาดเท่านั้น) */
(() => {
  const m = /^\/product\/([^/?#]+)/.exec(location.pathname);
  if (!m) return;
  let slug = m[1]; try { slug = decodeURIComponent(slug); } catch (e) {}
  const p = byId(slug);
  if (p) window.mdwTrack('view_item', { value: p.price, items: [{ id: p.id, name: p.name, price: p.price, qty: 1 }] });
})();


/* ---------- Reveal on scroll (เรียกซ้ำได้หลังสร้าง element ใหม่) ---------- */
const mdwReveal = (() => {
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting){ x.target.classList.add('in'); io.unobserve(x.target); } }), {threshold:.12})
    : null;
  return () => $$('.reveal:not(.in)').forEach(el => io ? io.observe(el) : el.classList.add('in'));
})();
mdwReveal();

document.querySelectorAll('[data-yr], #yr').forEach((el) => { el.textContent = new Date().getFullYear(); });
// เปิดตะกร้าทันทีเมื่อมาจากลิงก์ #cart (เช่น ไอคอนตะกร้าในหน้า checkout)
if (location.hash === '#cart'){ history.replaceState(null, '', location.pathname + location.search); openCart($('#cartBtn')); }

/* ==================================================   ล็อต 9: รายการโปรด (U7) + เปรียบเทียบสินค้า (U5) — เก็บในเครื่อง (localStorage) ไม่ต้องสมัครสมาชิก
   ปุ่ม [data-wish] / [data-compare] ในการ์ดและหน้าสินค้า · ไอคอนหัวใจบนแถบหัว · แถบเปรียบเทียบด้านล่างจอ
   ========================================================= */
const MdwLists = (() => {
  const WISH = 'mdw_wish', CMP = 'mdw_compare', CMP_MAX = 4, WISH_MAX = 60;
  const read = k => { const v = LS.json(k); return Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length <= 200).slice(0, k === CMP ? CMP_MAX : WISH_MAX) : []; };
  const write = (k, v) => { LS.set(k, JSON.stringify(v)); document.dispatchEvent(new CustomEvent('mdw:lists', { detail: { key: k } })); };
  const HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
  // ไอคอนรายการโปรดบนแถบหัว (ก่อนตะกร้า) + ลิงก์ในเมนูมือถือ
  const head = $('.header-actions'), cw = $('#cartWrap');
  let wishLink = null;
  if (head && cw && !head.hasAttribute('data-no-wish')){
    wishLink = document.createElement('a');
    wishLink.href = '/wishlist'; wishLink.className = 'icon-btn wish-link'; wishLink.id = 'wishLink';
    wishLink.innerHTML = HEART + '<span class="cart-count" id="wishCount" aria-hidden="true" hidden>0</span>';
    head.insertBefore(wishLink, cw);
  }
  const drOther = $('#drawer .dr-other');
  if (drOther && !$('#drawer a[href="/wishlist"]')){
    const a1 = document.createElement('a'); a1.href = '/wishlist'; a1.textContent = 'รายการโปรด';
    const a2 = document.createElement('a'); a2.href = '/compare'; a2.textContent = 'เปรียบเทียบสินค้า';
    const a3 = document.createElement('a'); a3.href = '/tools/psu-calculator'; a3.textContent = 'คำนวณหม้อแปลง';
    drOther.insertBefore(a3, drOther.firstChild); drOther.insertBefore(a2, a3); drOther.insertBefore(a1, a2);
  }
  // แถบเปรียบเทียบ (แสดงเมื่อเลือก ≥ 1 ชิ้น)
  const tray = document.createElement('div');
  tray.className = 'cmp-tray'; tray.id = 'cmpTray'; tray.hidden = true;
  tray.setAttribute('role', 'region'); tray.setAttribute('aria-label', 'สินค้าที่เลือกเปรียบเทียบ');
  document.body.appendChild(tray);

  function sync(){
    const wish = read(WISH), cmp = read(CMP);
    $$('[data-wish]').forEach(b => b.setAttribute('aria-pressed', wish.includes(b.dataset.wish) ? 'true' : 'false'));
    $$('[data-compare]').forEach(b => b.setAttribute('aria-pressed', cmp.includes(b.dataset.compare) ? 'true' : 'false'));
    if (wishLink){
      const n = wish.length, c = $('#wishCount');
      c.textContent = n > 99 ? '99+' : String(n); c.hidden = n === 0;
      wishLink.setAttribute('aria-label', n ? `รายการโปรด ${n} รายการ` : 'รายการโปรด');
    }
    const onCmpPage = location.pathname === '/compare';
    tray.hidden = !cmp.length || onCmpPage;
    document.body.classList.toggle('cmp-on', !tray.hidden);
    if (!tray.hidden){
      const items = cmp.map(id => byId(id)).filter(Boolean);
      tray.innerHTML = `<div class="container cmp-in">
        <b class="cmp-t">เปรียบเทียบ <span>${cmp.length}/${CMP_MAX}</span></b>
        <ul>${items.map(p => `<li>${p.img && safeImg(p.img) ? `<img src="${esc(p.img)}" alt="" width="40" height="40">` : `<span class="${phClass(p)}"></span>`}<span class="nm">${esc(p.name)}</span><button type="button" data-cmp-del="${esc(p.id)}" aria-label="เอา ${esc(p.name)} ออกจากการเปรียบเทียบ">×</button></li>`).join('')}</ul>
        <a class="btn btn-primary btn-sm" href="/compare?ids=${cmp.map(encodeURIComponent).join(',')}">${cmp.length < 2 ? 'ดูการเปรียบเทียบ' : 'เปรียบเทียบเลย'}</a>
        <button type="button" class="f-link" data-cmp-clear>ล้าง</button></div>`;
    }
  }
  function toggle(key, id){
    const list = read(key), i = list.indexOf(id), p = byId(id), nm = p ? `"${p.name}"` : 'สินค้านี้';
    if (i >= 0){ list.splice(i, 1); write(key, list); toast(key === WISH ? `นำ ${nm} ออกจากรายการโปรดแล้ว` : `นำ ${nm} ออกจากการเปรียบเทียบแล้ว`); return; }
    if (key === CMP && list.length >= CMP_MAX){ toast(`เปรียบเทียบได้สูงสุด ${CMP_MAX} ชิ้น — เอาบางชิ้นออกก่อน`); return; }
    if (key === WISH){ if (list.length >= WISH_MAX) list.pop(); list.unshift(id); } else list.push(id); // เปรียบเทียบ: เรียงตามลำดับที่เลือก
    write(key, list);
    toast(key === WISH ? `เพิ่ม ${nm} ในรายการโปรดแล้ว` : `เพิ่ม ${nm} ในการเปรียบเทียบแล้ว (${read(CMP).length}/${CMP_MAX})`);
  }
  document.addEventListener('click', e => {
    const w = e.target.closest('[data-wish]');
    if (w){ e.preventDefault(); toggle(WISH, w.dataset.wish); return; }
    const c = e.target.closest('[data-compare]');
    if (c){ e.preventDefault(); toggle(CMP, c.dataset.compare); return; }
    const r = e.target.closest('[data-cmp-remove]');
    if (r){ write(CMP, read(CMP).filter(x => x !== r.dataset.cmpRemove)); return; } // ลิงก์ "เอาออก" ในหน้าเปรียบเทียบ (ไปหน้าใหม่ตามปกติ)
    const d = e.target.closest('[data-cmp-del]');
    if (d){ write(CMP, read(CMP).filter(x => x !== d.dataset.cmpDel)); return; }
    if (e.target.closest('[data-cmp-clear]')) write(CMP, []);
  });
  document.addEventListener('mdw:lists', sync);
  addEventListener('storage', e => { if (e.key === null || e.key === WISH || e.key === CMP) sync(); });
  // ปุ่มที่ React วาดเพิ่มทีหลัง (สินค้าที่ดูล่าสุด, หน้ารายการโปรด) → ตั้งสถานะให้ตรง
  if (window.MutationObserver){
    let raf = 0;
    new MutationObserver(ms => {
      if (raf || !ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches('[data-wish],[data-compare]') || n.querySelector('[data-wish],[data-compare]'))))) return;
      raf = requestAnimationFrame(() => { raf = 0; sync(); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  sync();
  return { read, write, sync, WISH, CMP, CMP_MAX };
})();
window.mdwLists = MdwLists;
/* หน้าออฟไลน์เมื่อเน็ตหลุด (U29) — public/sw.js เก็บเฉพาะไฟล์ static + offline.html ไม่เก็บหน้าที่มีข้อมูลส่วนตัว */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
  // รุ่นของสคริปต์ (?v= จาก URL ของ shell.js เอง) → ส่งต่อให้ service worker ตั้งชื่อแคชใหม่ทุกครั้งที่ deploy (แคชเก่าถูกลบ)
  const tag = document.querySelector('script[src*="/js/shell.js"]');
  const ver = (tag && new URL(tag.src, location.href).searchParams.get('v')) || 'dev';
  const reg = () => navigator.serviceWorker.register('/sw.js?v=' + encodeURIComponent(ver), { scope: '/' }).catch(() => {});
  if (document.readyState === 'complete') reg(); else addEventListener('load', reg);
}

/* ---------- ธีมกลางวัน / กลางคืน ----------
   สถานะเริ่มต้นตั้งโดย SHOP_THEME_BOOT (src/lib/shop-theme.ts) ก่อนวาดหน้า · กดสลับ = จำเป็น light/dark ในคุกกี้ mdw_theme 1 ปี
   ยังไม่เคยกด (system) = ตามโหมดของเครื่อง และเปลี่ยนตามทันทีเมื่อเครื่องเปลี่ยนโหมด */
(function () {
  var h = document.documentElement;
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function cur() { return h.getAttribute('data-theme') === 'dark'; }
  function sync() {
    var on = cur();
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? 'โหมดกลางคืน (เปิดอยู่) — กดเพื่อเปลี่ยนเป็นกลางวัน' : 'โหมดกลางวัน (เปิดอยู่) — กดเพื่อเปลี่ยนเป็นกลางคืน');
    });
  }
  function apply(dark, mode) {
    h.classList.add('theme-anim');
    h.setAttribute('data-theme', dark ? 'dark' : 'light');
    h.setAttribute('data-theme-mode', mode);
    sync();
    setTimeout(function () { h.classList.remove('theme-anim'); }, 350);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) return;
    var dark = !cur();
    try { document.cookie = 'mdw_theme=' + (dark ? 'dark' : 'light') + ';path=/;max-age=31536000;samesite=lax'; } catch (err) {}
    apply(dark, dark ? 'dark' : 'light');
  });
  if (mq) {
    var onChange = function () { if ((h.getAttribute('data-theme-mode') || 'system') === 'system') apply(mq.matches, 'system'); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  sync();
})();

/* ---------- เมนูหลักไม่พอดีจอ → ใช้เมนูข้าง ☰ ----------
   เมนูตั้งค่าได้จากหลังบ้าน (จำนวน/ชื่อยาวต่างกัน) — วัดว่าแถวหัวเว็บล้นหรือไม่ ทุกครั้งที่เปลี่ยนขนาดจอ */
(function () {
  var header = document.getElementById('header'), nav = header && header.querySelector('.nav'), row = header && header.querySelector('.header-row');
  if (!nav || !row) return;
  function fit() {
    header.classList.remove('nav-over');
    if (getComputedStyle(nav).display === 'none') return; // จอเล็ก: ซ่อนเมนูอยู่แล้ว
    if (row.scrollWidth > row.clientWidth + 1) header.classList.add('nav-over');
  }
  var t = 0;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(fit, 80); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  fit();
})();

/* แจ้งสคริปต์ของแต่ละหน้า (เช่น home.js) ว่าส่วนกลางพร้อมแล้ว */
/* ให้ส่วน React ของหน้าร้าน (ซื้อคู่กัน) ใส่ตะกร้า/อ่านราคาปัจจุบัน/เปิดตะกร้าได้ */
window.mdwCart = { add: (id, qty = 1, mode = 'silent') => addToCart(id, qty, mode), price: id => { const p = byId(id); return p ? unitPrice(p, 1) : null; }, open: () => openCart() };
window.mdwShellReady = true;
document.dispatchEvent(new Event('mdw:shell'));

