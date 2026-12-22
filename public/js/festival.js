/* ไฮไลท์เทศกาล (แบบ A การ์ตูนสนุก) — ตั้งค่าที่หลังบ้าน → หน้าร้าน → ไฮไลท์เทศกาล
   ข้อมูล: <script id="mdw-fest"> = เทศกาลที่เปิดและใกล้ถึง (src/lib/festival.ts festivalPayload)
   เลือกเทศกาลด้วยนาฬิกาเครื่องลูกค้า (เริ่ม/จบตรงเวลาแม้หน้าเว็บถูก cache)
   ชิ้นส่วน: ป้ายบนเมนู · แถบนับถอยหลัง · แบนเนอร์หน้าแรก · ป้ายบนการ์ดสินค้า · ป๊อปอัป · ปุ่มลอย · เอฟเฟกต์ · ไฟประดับ/หมวกบนโลโก้
   ตัวอย่างจากหลังบ้าน: ?festpv=1 อ่านฉบับร่างจาก localStorage mdw_fest_draft และรับ postMessage {type:'mdw-fest'} จากหน้าแก้ไข */
(function () {
  'use strict';
  var HEX = /^#[0-9A-Fa-f]{6}$/;
  var ART = /^[a-z]+$/;
  var FX = ['snow', 'fireworks', 'hearts', 'water', 'petals', 'leaves', 'confetti', 'lantern', 'none'];
  var COUNT = { low: 18, normal: 34, high: 56 };
  var params = new URLSearchParams(location.search);
  var PREVIEW = params.get('festpv') === '1';
  var isHome = location.pathname === '/';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cur = null, timer = 0, mo = null, moQueued = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeHref(h) { h = String(h || '').trim(); return /^\/(?!\/)[^\s"'<>\\]*$/.test(h) || /^https:\/\/[^\s"'<>\\]+$/i.test(h) ? h : '/products'; }
  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* โหมดส่วนตัว */ } }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function pad(n) { return String(n).padStart(2, '0'); }
  function today() { var d = new Date(Date.now() + 7 * 3600e3); return d.toISOString().slice(0, 10); }

  /** ตรวจข้อมูลที่ได้มา (กันข้อมูลแปลกจาก localStorage ตอนดูตัวอย่าง) */
  function clean(f) {
    if (!f || typeof f !== 'object' || typeof f.s !== 'number' || typeof f.e !== 'number') return null;
    var t = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };
    var parts = f.parts && typeof f.parts === 'object' ? f.parts : {};
    var art = Array.isArray(f.art) ? f.art : [];
    return {
      key: t(f.key, 20).replace(/[^a-z0-9]/g, '') || 'fest', s: f.s, e: f.e,
      name: t(f.name, 30), pill: t(f.pill, 28), eyebrow: t(f.eyebrow, 40), title: t(f.title, 60), sub: t(f.sub, 160), big: t(f.big, 14),
      code: /^[A-Z0-9-]{0,30}$/.test(f.code || '') ? (f.code || '') : '', href: safeHref(f.href), cta: t(f.cta, 24) || 'ช้อปเลย',
      c1: HEX.test(f.c1) ? f.c1 : '#B5102A', c2: HEX.test(f.c2) ? f.c2 : '#E8333F', ac: HEX.test(f.ac) ? f.ac : '#FFD447', tx: HEX.test(f.tx) ? f.tx : '#FFFFFF',
      fx: FX.indexOf(f.fx) >= 0 ? f.fx : 'none', level: COUNT[f.fxLevel] ? f.fxLevel : 'normal',
      art: [ART.test(art[0]) ? art[0] : 'gift', ART.test(art[1]) ? art[1] : 'star'],
      img: typeof f.img === 'string' && /^\/media\/festival\/[\w/.-]+\.webp$/.test(f.img) ? f.img : '',
      hat: f.hat === 'santa' || f.hat === 'party' ? f.hat : '',
      parts: { pill: !!parts.pill, strip: !!parts.strip, hero: !!parts.hero, badge: !!parts.badge, popup: !!parts.popup, float: !!parts.float, fx: !!parts.fx, deco: !!parts.deco },
      badgeOn: f.badgeOn === 'all' ? 'all' : 'sale', badge: t(f.badge, 18), scope: f.scope === 'home' ? 'home' : 'all',
    };
  }
  function pick(list, now) {
    var best = null;
    (list || []).forEach(function (x) { var f = clean(x); if (f && f.s <= now && now < f.e && (!best || f.s > best.s)) best = f; });
    return best;
  }
  function artUrl(k) { return '/img/fest/' + k + '.svg'; }
  function mascot(f, i) { return i === 0 && f.img ? f.img : artUrl(f.art[i]); }

  // ---------- นับถอยหลัง ----------
  function left(f) {
    var t = Math.max(0, Math.floor((f.e - Date.now()) / 1000));
    return { d: Math.floor(t / 86400), h: Math.floor(t % 86400 / 3600), m: Math.floor(t % 3600 / 60), s: t % 60, t: t };
  }
  function tick() {
    if (!cur) return;
    var l = left(cur);
    if (!PREVIEW && l.t <= 0) { clear(); return; }
    document.querySelectorAll('[data-fcd]').forEach(function (el) {
      var k = el.getAttribute('data-fcd');
      el.textContent = k === 'd' ? String(l.d) : pad(l[k]);
    });
  }
  function cdInline() {
    return '<span class="fe-cd" aria-label="เวลาที่เหลือ"><b data-fcd="d">0</b><i>วัน</i><b data-fcd="h">00</b>:<b data-fcd="m">00</b>:<b data-fcd="s">00</b></span>';
  }
  function cdBoxes() {
    return '<div class="fe-boxes" role="timer" aria-label="เวลาที่เหลือของโปรโมชัน">' +
      [['d', 'วัน'], ['h', 'ชั่วโมง'], ['m', 'นาที'], ['s', 'วินาที']].map(function (x) { return '<div><b data-fcd="' + x[0] + '">00</b><small>' + x[1] + '</small></div>'; }).join('') + '</div>';
  }

  // ---------- เอฟเฟกต์ ----------
  function fxHtml(f, n) {
    if (!f.parts.fx || f.fx === 'none' || reduce) return '';
    var R = function (a, b) { return a + Math.random() * (b - a); };
    var h = '';
    var cols = [f.ac, '#FFFFFF', '#FF5FA2', '#5FD4FF', '#9BFF6B'];
    if (f.fx === 'fireworks') {
      for (var i = 0; i < Math.max(4, n / 6); i++) {
        var c = cols[i % cols.length], bs = [];
        for (var a = 0; a < 12; a++) { var r = a / 12 * Math.PI * 2; bs.push(Math.round(Math.cos(r) * 64) + 'px ' + Math.round(Math.sin(r) * 64) + 'px 0 1px ' + c); }
        h += '<span class="fe-burst" style="left:' + R(5, 95).toFixed(1) + '%;top:' + R(8, 55).toFixed(1) + '%;--bs:' + bs.join(',') + ';animation-delay:' + R(0, 2.6).toFixed(2) + 's;background:' + c + '"></span>';
      }
      n = Math.round(n / 2);
    }
    var rise = f.fx === 'lantern';
    for (var j = 0; j < n; j++) {
      var col = f.fx === 'confetti' ? cols[j % cols.length] : f.fx === 'fireworks' ? '#FFE08A' : '';
      var size = f.fx === 'lantern' ? R(12, 24) : f.fx === 'snow' ? R(4, 10) : f.fx === 'confetti' ? R(6, 11) : R(10, 20);
      h += '<i class="fe-p fe-p-' + f.fx + '" style="left:' + R(0, 100).toFixed(1) + '%;--z:' + size.toFixed(0) + 'px;' + (col ? 'color:' + col + ';' : '') +
        'animation-duration:' + R(rise ? 9 : 5, rise ? 16 : 12).toFixed(1) + 's;animation-delay:-' + R(0, 12).toFixed(1) + 's;--dx:' + Math.round(R(-70, 70)) + 'px;--r:' + Math.round(R(-240, 320)) + 'deg"></i>';
    }
    return '<div class="fe-fx' + (rise ? ' fe-rise' : '') + '" aria-hidden="true">' + h + '</div>';
  }

  // ---------- ชิ้นส่วน ----------
  function cardInner(f, idp) {
    var code = f.code ? '<div class="fe-code"><span class="fe-code-t">โค้ด <b>' + esc(f.code) + '</b></span><button type="button" class="fe-copy" data-fest-copy="' + esc(f.code) + '">คัดลอก</button></div>' : '';
    return '<p class="fe-c-eye">' + esc(f.eyebrow || f.name) + '</p>' +
      '<h3 class="fe-c-h" id="' + idp + '-h">' + esc(f.title) + '</h3>' +
      (f.big ? '<p class="fe-c-big">' + esc(f.big) + '</p>' : '') +
      (f.sub ? '<p class="fe-c-sub">' + esc(f.sub) + '</p>' : '') + code +
      '<p class="fe-c-left">หมดเขตใน ' + cdInline() + '</p>' +
      '<a class="fe-cta" href="' + esc(f.href) + '" data-fest-go>' + esc(f.cta) + ' <span aria-hidden="true">→</span></a>';
  }

  function addPill(f) {
    var actions = document.querySelector('#header .header-actions');
    if (!actions) return;
    var w = document.createElement('div');
    w.className = 'fe-pill-wrap' + (f.big ? '' : ' fe-nobig');
    w.setAttribute('data-fest-node', '');
    w.innerHTML = '<button type="button" class="fe-pill" aria-expanded="false" aria-controls="fePillCard" data-fest-pill>' +
      '<span class="fe-shine" aria-hidden="true"></span><img class="fe-mas" src="' + esc(mascot(f, 0)) + '" alt="" width="40" height="40">' +
      '<span class="fe-pill-t">' + esc(f.pill || f.name) + '</span><span class="fe-pill-s" aria-hidden="true">' + esc(f.big) + '</span></button>' +
      '<div class="fe-card fe-pop" id="fePillCard" role="dialog" aria-labelledby="fePill-h" hidden>' + fxHtml(f, 10) + '<div class="fe-c-in">' + cardInner(f, 'fePill') + '</div></div>';
    actions.insertBefore(w, actions.firstChild);
    var btn = w.querySelector('.fe-pill'), card = w.querySelector('.fe-card'), hoverT = 0;
    function set(open) {
      card.style.top = open && window.innerWidth <= 768 ? Math.round(btn.getBoundingClientRect().bottom + 10) + 'px' : '';
      card.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false'); w.classList.toggle('is-open', open); }
    var hoverAt = 0;
    // ชี้เมาส์แล้วเปิดไปแล้ว → คลิกทันทีหลังจากนั้นไม่ปิดการ์ด (ไม่งั้นเปิดแล้วปิดในพริบตา)
    btn.addEventListener('click', function () { set(card.hidden || Date.now() - hoverAt < 600); });
    var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (fine) {
      w.addEventListener('mouseenter', function () { clearTimeout(hoverT); if (card.hidden) hoverAt = Date.now(); set(true); });
      w.addEventListener('mouseleave', function () { hoverT = setTimeout(function () { set(false); }, 220); });
    }
    document.addEventListener('click', function (e) { if (!w.contains(e.target)) set(false); });
    w.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !card.hidden) { set(false); btn.focus(); } });
    // ไม่ให้แถวเมนูล้น: ย่อป้ายก่อน แล้วให้ shell.js ตรวจใหม่ (ล้นจริง → เมนู ☰)
    var row = document.querySelector('#header .header-row');
    if (row && row.scrollWidth > row.clientWidth + 1) w.classList.add('fe-compact');
    window.dispatchEvent(new Event('resize'));
  }

  function addStrip(f) {
    if (read('mdw_fest_x') === f.key + ':' + f.e && !PREVIEW) return;
    var header = document.getElementById('header');
    if (!header) return;
    var s = document.createElement('div');
    s.className = 'fe-strip';
    s.setAttribute('data-fest-node', '');
    s.setAttribute('role', 'region');
    s.setAttribute('aria-label', 'โปรโมชันเทศกาล');
    s.innerHTML = '<div class="fe-strip-in"><img src="' + esc(mascot(f, 0)) + '" alt="" width="24" height="24">' +
      '<span class="fe-strip-t"><b>' + esc(f.title) + '</b>' + (f.code ? ' · ใช้โค้ด <b class="fe-strip-code">' + esc(f.code) + '</b>' : f.big ? ' · ' + esc(f.big) : '') + '</span>' +
      '<span class="fe-strip-l">เหลือ ' + cdInline() + '</span>' +
      '<a href="' + esc(f.href) + '" data-fest-go>ดูโปร</a></div>' +
      '<button type="button" class="fe-strip-x" aria-label="ปิดแถบโปรโมชัน" data-fest-strip-x>✕</button>';
    var top = document.querySelector('.topbar');
    var at = top && top.parentNode === header.parentNode ? top : header;
    at.parentNode.insertBefore(s, at);
    s.querySelector('[data-fest-strip-x]').addEventListener('click', function () { store('mdw_fest_x', f.key + ':' + f.e); s.remove(); });
  }

  function addHero(f) {
    var hero = document.querySelector('section.hero');
    if (!hero) return;
    var n = COUNT[f.level] || 34;
    if (window.innerWidth < 769) n = Math.round(n / 2);
    var sec = document.createElement('section');
    sec.className = 'fe-hero';
    sec.setAttribute('data-fest-node', '');
    sec.setAttribute('aria-labelledby', 'feHeroH');
    sec.innerHTML = fxHtml(f, n) +
      '<img class="fe-mascot fe-m1" src="' + esc(mascot(f, 0)) + '" alt="" width="150" height="150">' +
      '<img class="fe-mascot fe-m2" src="' + esc(mascot(f, 1)) + '" alt="" width="150" height="150">' +
      '<div class="fe-hero-in">' +
      (f.eyebrow ? '<p class="fe-eye">' + esc(f.eyebrow) + '</p>' : '') +
      '<h2 class="fe-h" id="feHeroH">' + esc(f.title) + '</h2>' +
      (f.sub ? '<p class="fe-sub">' + esc(f.sub) + '</p>' : '') +
      (f.big ? '<p class="fe-big">' + esc(f.big) + '</p>' : '') + cdBoxes() +
      '<div class="fe-btns"><a class="fe-btn fe-btn-p" href="' + esc(f.href) + '" data-fest-go>' + esc(f.cta) + ' <span aria-hidden="true">→</span></a>' +
      (f.code ? '<button type="button" class="fe-btn fe-btn-o" data-fest-copy="' + esc(f.code) + '">โค้ด ' + esc(f.code) + ' · คัดลอก</button>' : '') + '</div></div>';
    hero.parentNode.insertBefore(sec, hero);
  }

  function markCards() {
    moQueued = false;
    if (!cur || !cur.parts.badge || (cur.scope === 'home' && !isHome)) return;
    document.querySelectorAll('.prod-card').forEach(function (card) {
      var img = card.querySelector('.prod-img');
      if (!img || img.hasAttribute('data-fest-badge')) return;
      if (cur.badgeOn === 'sale' && !card.querySelector('.prod-foot s, .prod-price s')) return;
      img.setAttribute('data-fest-badge', cur.badge || cur.big || cur.name);
    });
  }
  function watchCards() {
    markCards();
    if (mo || !window.MutationObserver) return;
    mo = new MutationObserver(function () { if (!moQueued) { moQueued = true; requestAnimationFrame(markCards); } });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  var popLast = null;
  function openPopup(f) {
    closePopup();
    popLast = document.activeElement;
    var m = document.createElement('div');
    m.className = 'fe-modal';
    m.setAttribute('data-fest-node', '');
    m.setAttribute('data-fest-modal', '');
    m.innerHTML = '<div class="fe-modal-bg" data-fest-close></div><div class="fe-card fe-dlg" role="dialog" aria-modal="true" aria-labelledby="feDlg-h">' + fxHtml(f, 18) +
      '<button type="button" class="fe-x" aria-label="ปิด" data-fest-close>✕</button>' +
      '<img class="fe-dlg-mas" src="' + esc(mascot(f, 0)) + '" alt="" width="110" height="110"><div class="fe-c-in">' + cardInner(f, 'feDlg') + '</div></div>';
    document.body.appendChild(m);
    m.querySelectorAll('[data-fest-close]').forEach(function (b) { b.addEventListener('click', closePopup); });
    m.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closePopup();
      if (e.key === 'Tab') {
        var fs = m.querySelectorAll('button, a[href]'), first = fs[0], last = fs[fs.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    var x = m.querySelector('.fe-x');
    if (x) x.focus();
  }
  function closePopup() {
    var m = document.querySelector('[data-fest-modal]');
    if (!m) return;
    m.remove();
    if (popLast && popLast.focus) popLast.focus();
    popLast = null;
  }

  function addFloat(f) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'fe-float';
    b.setAttribute('data-fest-node', '');
    b.setAttribute('aria-label', 'ดูโปรโมชัน ' + (f.title || f.name));
    b.innerHTML = '<img src="' + esc(mascot(f, 0)) + '" alt="" width="44" height="44">' + (f.big ? '<small>' + esc(f.big) + '</small>' : '');
    b.addEventListener('click', function () { openPopup(f); });
    document.body.appendChild(b);
  }

  function addDeco(f) {
    var header = document.getElementById('header');
    if (!header) return;
    var g = document.createElement('div');
    g.className = 'fe-garland';
    g.setAttribute('data-fest-node', '');
    g.setAttribute('aria-hidden', 'true');
    var cols = [f.ac, f.c2, '#5FD4FF', '#9BFF6B', '#FF5FA2'], n = Math.min(40, Math.max(10, Math.round(window.innerWidth / 48))), h = '';
    for (var i = 0; i < n; i++) h += '<i style="--lc:' + cols[i % cols.length] + ';animation-delay:' + (i % 3 * 0.5) + 's"></i>';
    g.innerHTML = h;
    header.appendChild(g);
    if (f.hat) {
      var ic = header.querySelector('.logo .logo-ic') || header.querySelector('.logo');
      if (ic) {
        var hat = document.createElement('img');
        hat.className = 'fe-hat fe-hat-' + f.hat;
        hat.src = artUrl('hat-' + f.hat);
        hat.alt = '';
        hat.setAttribute('data-fest-node', '');
        ic.appendChild(hat);
      }
    }
  }

  function clear() {
    clearInterval(timer);
    closePopup();
    document.querySelectorAll('[data-fest-node]').forEach(function (n) { n.remove(); });
    document.querySelectorAll('[data-fest-badge]').forEach(function (n) { n.removeAttribute('data-fest-badge'); });
    var h = document.documentElement;
    h.removeAttribute('data-fest');
    ['--fe-c1', '--fe-c2', '--fe-ac', '--fe-tx', '--fe-art'].forEach(function (v) { h.style.removeProperty(v); });
    cur = null;
    window.dispatchEvent(new Event('resize'));
  }

  function render(f) {
    clear();
    if (!f) return;
    cur = f;
    var h = document.documentElement;
    h.setAttribute('data-fest', f.key);
    h.style.setProperty('--fe-c1', f.c1);
    h.style.setProperty('--fe-c2', f.c2);
    h.style.setProperty('--fe-ac', f.ac);
    h.style.setProperty('--fe-tx', f.tx);
    h.style.setProperty('--fe-art', 'url("' + mascot(f, 0) + '")');
    var here = f.scope === 'all' || isHome;
    if (f.parts.deco) addDeco(f);
    if (f.parts.strip && here) addStrip(f);
    if (f.parts.pill && here) addPill(f);
    if (f.parts.hero && isHome) addHero(f);
    if (f.parts.float && here) addFloat(f);
    if (f.parts.badge) watchCards();
    tick();
    timer = setInterval(tick, 1000);
    if (f.parts.popup && here && !PREVIEW) {
      var k = f.key + ':' + today();
      if (read('mdw_fest_pop') !== k) setTimeout(function () { if (cur === f && !document.querySelector('[data-fest-modal]')) { store('mdw_fest_pop', k); openPopup(f); } }, 2500);
    }
  }

  // ---------- ปุ่มคัดลอกโค้ด / ไปหน้าโปร (จำโค้ดไว้ให้หน้าชำระเงินกรอกให้) ----------
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-fest-copy]');
    if (c) {
      var code = c.getAttribute('data-fest-copy');
      store('mdw_fest_coupon', code);
      var done = function () {
        var old = c.textContent;
        c.textContent = 'คัดลอกแล้ว ✓';
        c.classList.add('is-done');
        setTimeout(function () { c.textContent = old; c.classList.remove('is-done'); }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, done); else done();
      return;
    }
    var g = e.target.closest && e.target.closest('[data-fest-go]');
    if (g && cur && cur.code) store('mdw_fest_coupon', cur.code);
  });

  // ---------- เริ่ม ----------
  var list = [];
  try { list = JSON.parse((document.getElementById('mdw-fest') || {}).textContent || '[]'); } catch (e) { list = []; }
  function fromDraft() { try { return clean(JSON.parse(read('mdw_fest_draft') || 'null')); } catch (e) { return null; } }
  if (PREVIEW) {
    render(fromDraft());
    window.addEventListener('storage', function (e) { if (e.key === 'mdw_fest_draft') render(fromDraft()); });
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'mdw-fest') render(clean(e.data.fest));
      if (e.data.type === 'mdw-fest-popup' && cur) openPopup(cur);
    });
  } else {
    render(pick(list, Date.now()));
    // เทศกาลที่เริ่มระหว่างเปิดหน้าค้างไว้
    setInterval(function () { if (!cur) { var f = pick(list, Date.now()); if (f) render(f); } }, 60000);
  }
  window.mdwFest = { render: function (f) { render(clean(f)); }, popup: function () { if (cur) openPopup(cur); }, current: function () { return cur; } };
})();
