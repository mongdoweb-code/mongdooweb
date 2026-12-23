"use client";
// เมนูซ้ายหลังบ้านแบบ A / B / C (เลือกใน ตั้งค่าร้าน) — แบบเดิมใช้ AdminNav.tsx
// A accordion: ค้นหาเมนู + กลุ่มพับได้ (กลุ่มของหน้าปัจจุบันกางเอง) + ย่อเหลือไอคอน (ชี้ที่ไอคอน → เมนูย่อยเด้งออกด้านข้าง)
// B rail:      แถบไอคอนหมวด + แผงเมนูของหมวดที่เลือก (แบ่งหัวข้อย่อย) · ซ่อนแผงได้
// C pinned:    ค้นหา + "ใช้บ่อย" (ปัก ★ ต่อผู้ใช้ บันทึกใน Admin.navPins) + กลุ่มพับได้ + หน้ารวม /admin/hub/<id>
// สถานะย่อ/ซ่อนแผง จำในคุกกี้ mdw_admin_nav และใส่ data-nav-mini / data-nav-panel ที่ .shell เพื่อปรับความกว้าง
import Link from "@/app/admin/_components/AdminLink";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { activeHref, NAV_COOKIE, navUiCookie, PIN_MAX, type NavStyle } from "@/lib/admin-nav";
import { saveNavPins } from "../nav-actions";

export type SideLink = { key: string; href: string; label: string; icon: React.ReactNode; badge?: number; external?: boolean; sec: string };
export type SideSection = { id: string; label: string; short: string; color: string; icon: React.ReactNode; hub?: string; bottom?: boolean; items: SideLink[] };

const closeMobile = () => document.getElementById("side")?.classList.remove("open");
const sum = (s: SideSection) => s.items.reduce((a, i) => a + (i.badge ?? 0), 0);
const tint = (c: string) => ({ "--g": c }) as React.CSSProperties;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

function setUi(ui: { mini: boolean; panel: boolean }) {
  const shell = document.querySelector<HTMLElement>(".shell");
  if (shell) {
    shell.toggleAttribute("data-nav-mini", ui.mini);
    shell.toggleAttribute("data-nav-nopanel", !ui.panel);
  }
  document.cookie = `${NAV_COOKIE}=${navUiCookie(ui)};path=/admin;max-age=31536000;samesite=lax`;
}

function NavLink({ it, on, star }: { it: SideLink; on: boolean; star?: React.ReactNode }) {
  const body = (
    <>
      {it.icon}
      <span className="nv-lbl">{it.label}</span>
      {it.badge ? <span className="badge">{it.badge}</span> : null}
    </>
  );
  return (
    <div className={`nv-row${star ? " has-star" : ""}`}>
      {it.external ? (
        <a className="nav-i" href={it.href} target="_blank" rel="noopener">
          {body}
        </a>
      ) : (
        <Link className={`nav-i${on ? " on" : ""}`} href={it.href} aria-current={on ? "page" : undefined} onClick={closeMobile}>
          {body}
        </Link>
      )}
      {star}
    </div>
  );
}

/** รายการเมนูแบ่งหัวข้อย่อย (sec) */
function SecList({ items, best, star }: { items: SideLink[]; best: string; star?: (it: SideLink) => React.ReactNode }) {
  return (
    <>
      {items.map((it, i) => (
        <span key={it.key} style={{ display: "contents" }}>
          {it.sec && it.sec !== items[i - 1]?.sec && <div className="nv-sub">{it.sec}</div>}
          <NavLink it={it} on={!it.external && it.href === best} star={star?.(it)} />
        </span>
      ))}
    </>
  );
}

function SearchBox({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  return (
    <div className="nv-search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="11" cy="11" r="6" />
        <path d="m20 20-4.5-4.5" />
      </svg>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQ("");
          if (e.key === "Enter") (e.currentTarget.closest(".side")?.querySelector(".nv-results .nav-i") as HTMLElement | null)?.click();
        }}
        placeholder="ค้นหาเมนู…"
        aria-label="ค้นหาเมนู"
        data-nav-search
      />
    </div>
  );
}

function Results({ sections, q, best }: { sections: SideSection[]; q: string; best: string }) {
  const n = norm(q);
  const hits = sections.flatMap((s) => s.items.filter((i) => norm(i.label + s.label + i.sec).includes(n)).map((i) => ({ ...i, sec: s.label })));
  return (
    <div className="nv-results" data-nav-results>
      {hits.length ? <SecList items={hits} best={best} /> : <div className="nv-empty">ไม่พบเมนู “{q}”</div>}
    </div>
  );
}

/** กลุ่มพับได้ (แบบ A และ C) — mini = แบบ A ย่อเหลือไอคอน: ชี้แล้วเมนูย่อยเด้งออก */
function Group({ s, open, toggle, best, mini, star }: { s: SideSection; open: boolean; toggle: () => void; best: string; mini?: boolean; star?: (it: SideLink) => React.ReactNode }) {
  const [fly, setFly] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const has = s.items.some((i) => i.href === best);
  const total = sum(s);
  if (s.items.length === 1) {
    const it = s.items[0];
    return (
      <div className="nv-grp-wrap nv-single" style={tint(s.color)} title={mini ? it.label : undefined}>
        <NavLink it={it} on={!it.external && it.href === best} star={star?.(it)} />
      </div>
    );
  }
  const show = (e: React.SyntheticEvent<HTMLElement>) => {
    if (!mini) return;
    clearTimeout(timer.current);
    setFly(e.currentTarget.getBoundingClientRect().top);
  };
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFly(null), 300);
  };
  return (
    <div className={`nv-grp-wrap${has ? " has-on" : ""}`} style={tint(s.color)} data-nav-group={s.id} onMouseLeave={mini ? hide : undefined}>
      <button
        type="button"
        className="nv-grp"
        aria-expanded={mini ? fly !== null : open}
        onClick={mini ? (e) => (fly === null ? show(e) : setFly(null)) : toggle}
        onMouseEnter={mini ? show : undefined}
        title={mini ? s.label : undefined}
      >
        {s.icon}
        <span className="nv-lbl">{s.label}</span>
        {total ? <span className="badge">{total}</span> : null}
        <svg className="nv-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      {mini ? (
        fly !== null && (
          <div className="nv-fly" style={{ top: Math.max(8, Math.min(fly, window.innerHeight - 60 - s.items.length * 40)) }} onMouseEnter={() => clearTimeout(timer.current)} data-nav-fly>
            <div className="nv-fly-h">{s.label}</div>
            <SecList items={s.items} best={best} />
          </div>
        )
      ) : (
        <div className="nv-items" hidden={!open}>
          <SecList items={s.items} best={best} star={star} />
        </div>
      )}
    </div>
  );
}

function MiniToggle({ mini, onClick }: { mini: boolean; onClick: () => void }) {
  return (
    <button type="button" className="nv-tool" onClick={onClick} aria-label={mini ? "ขยายเมนู" : "ย่อเมนูเหลือไอคอน"} title={mini ? "ขยายเมนู" : "ย่อเมนูเหลือไอคอน"} data-nav-mini-btn>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        {mini ? <path d="M4 6h16M4 12h16M4 18h16M14 9l3 3-3 3" /> : <path d="M4 6h16M4 12h10M4 18h16M18 9l-3 3 3 3" />}
      </svg>
    </button>
  );
}

function useOpenGroups(sections: SideSection[], best: string) {
  const current = sections.find((s) => s.items.some((i) => i.href === best))?.id;
  const [open, setOpen] = useState<Set<string>>(() => new Set(current ? [current] : []));
  const [seen, setSeen] = useState(current);
  // เปลี่ยนหน้าไปกลุ่มอื่น → กางกลุ่มนั้นเพิ่ม (กลุ่มที่ผู้ใช้กางไว้ยังกางอยู่)
  if (current !== seen) {
    setSeen(current);
    if (current && !open.has(current)) setOpen(new Set([...open, current]));
  }
  const toggle = (id: string) => setOpen((o) => {
    const n = new Set(o);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  return [open, toggle] as const;
}

function Accordion({ sections, best, ui }: { sections: SideSection[]; best: string; ui: { mini: boolean; panel: boolean } }) {
  const [mini, setMini] = useState(ui.mini);
  const [q, setQ] = useState("");
  const [open, toggle] = useOpenGroups(sections, best);
  const top = sections.filter((s) => !s.bottom), bottom = sections.filter((s) => s.bottom);
  return (
    <nav className="nv nv-a" data-nav-style="accordion">
      <div className="nv-head">
        {!mini && <SearchBox q={q} setQ={setQ} />}
        <MiniToggle mini={mini} onClick={() => { setMini(!mini); setUi({ mini: !mini, panel: ui.panel }); }} />
      </div>
      {q && !mini ? (
        <Results sections={sections} q={q} best={best} />
      ) : (
        <>
          {top.map((s) => <Group key={s.id} s={s} open={open.has(s.id)} toggle={() => toggle(s.id)} best={best} mini={mini} />)}
          <div className="nav-sep" role="separator" />
          {bottom.map((s) => <Group key={s.id} s={s} open={open.has(s.id)} toggle={() => toggle(s.id)} best={best} mini={mini} />)}
        </>
      )}
    </nav>
  );
}

function Rail({ sections, best, ui }: { sections: SideSection[]; best: string; ui: { mini: boolean; panel: boolean } }) {
  const current = sections.find((s) => s.items.some((i) => i.href === best) && s.items.length > 1)?.id;
  const [pick, setPick] = useState(current ?? sections.find((s) => s.items.length > 1)?.id);
  const [seen, setSeen] = useState(current);
  const [panel, setPanel] = useState(ui.panel);
  if (current !== seen) {
    setSeen(current);
    if (current) setPick(current);
  }
  const sec = sections.find((s) => s.id === pick);
  const showPanel = (v: boolean) => { setPanel(v); setUi({ mini: ui.mini, panel: v }); };
  const btn = (s: SideSection) => {
    const on = s.items.some((i) => i.href === best);
    const total = sum(s);
    const inner = (
      <>
        {s.icon}
        <span className="rv-lbl">{s.short}</span>
        {total ? <span className="rv-dot">{total > 99 ? "99+" : total}</span> : null}
      </>
    );
    if (s.items.length === 1) {
      const it = s.items[0];
      return it.external ? (
        <a key={s.id} className="rv-btn" href={it.href} target="_blank" rel="noopener" title={it.label} style={tint(s.color)}>{inner}</a>
      ) : (
        <Link key={s.id} className={`rv-btn${on ? " on" : ""}`} href={it.href} title={it.label} style={tint(s.color)} aria-current={on ? "page" : undefined} onClick={closeMobile}>{inner}</Link>
      );
    }
    return (
      <button key={s.id} type="button" className={`rv-btn${on ? " on" : ""}${s.id === pick && panel ? " pick" : ""}`} style={tint(s.color)} title={s.label} aria-pressed={s.id === pick && panel} data-rail={s.id}
        onClick={() => { if (s.id === pick && panel) showPanel(false); else { setPick(s.id); if (!panel) showPanel(true); } }}>
        {inner}
      </button>
    );
  };
  return (
    <nav className="nv nv-b" data-nav-style="rail">
      <div className="rv-rail">
        {sections.filter((s) => !s.bottom).map(btn)}
        <div className="rv-gap" />
        {sections.filter((s) => s.bottom).map(btn)}
      </div>
      {panel && sec && (
        <div className="rv-panel" style={tint(sec.color)} data-rail-panel={sec.id}>
          <div className="rv-head">
            <b>{sec.label}</b>
            <button type="button" className="nv-tool" onClick={() => showPanel(false)} aria-label="ซ่อนแผงเมนู" title="ซ่อนแผงเมนู" data-rail-hide>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m15 6-6 6 6 6" /></svg>
            </button>
          </div>
          <SecList items={sec.items} best={best} />
        </div>
      )}
    </nav>
  );
}

function Pinned({ sections, best, pins: initial }: { sections: SideSection[]; best: string; pins: string[] }) {
  const [pins, setPins] = useState(initial);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [, start] = useTransition();
  const [open, toggle] = useOpenGroups(sections.filter((s) => !s.hub), best);
  const all = useMemo(() => new Map(sections.flatMap((s) => s.items).map((i) => [i.key, i])), [sections]);
  const save = (next: string[]) => {
    const prev = pins;
    setPins(next);
    start(async () => {
      const r = await saveNavPins(next);
      if (r.error) { setPins(prev); setMsg(r.error); }
      else setMsg("");
    });
  };
  const star = (it: SideLink) => {
    if (it.external) return null;
    const on = pins.includes(it.key);
    return (
      <button type="button" className={`nv-star${on ? " on" : ""}`} data-pin={it.key} aria-pressed={on}
        aria-label={on ? `เอา ${it.label} ออกจากใช้บ่อย` : `ปัก ${it.label} ไว้ใช้บ่อย`} title={on ? "เอาออกจากใช้บ่อย" : "ปักไว้ใช้บ่อย"}
        onClick={() => {
          if (on) save(pins.filter((k) => k !== it.key));
          else if (pins.length >= PIN_MAX) setMsg(`ปักได้สูงสุด ${PIN_MAX} เมนู`);
          else save([...pins, it.key]);
        }}>
        {on ? "★" : "☆"}
      </button>
    );
  };
  const pinned = pins.map((k) => all.get(k)).filter((x): x is SideLink => !!x);
  const hubOn = (s: SideSection) => best.startsWith(`/admin/hub/${s.hub}`) || s.items.some((i) => i.href === best);
  return (
    <nav className="nv nv-c" data-nav-style="pinned">
      <div className="nv-head"><SearchBox q={q} setQ={setQ} /></div>
      {q ? (
        <Results sections={sections} q={q} best={best} />
      ) : (
        <>
          <div className="nv-pins" data-nav-pins>
            <div className="nv-pins-h">★ ใช้บ่อย</div>
            {pinned.length ? pinned.map((it) => <NavLink key={it.key} it={{ ...it, sec: "" }} on={it.href === best} star={star(it)} />) : <div className="nv-empty">กด ☆ ข้างเมนูเพื่อปักไว้ตรงนี้</div>}
            {msg && <div className="nv-msg" role="alert">{msg}</div>}
          </div>
          {sections.filter((s) => !s.bottom || s.hub).map((s) =>
            s.hub ? (
              <div key={s.id} className="nv-grp-wrap nv-single" style={tint(s.color)}>
                <Link className={`nav-i nv-hub${hubOn(s) ? " on" : ""}`} href={`/admin/hub/${s.hub}`} data-nav-hub={s.hub} onClick={closeMobile}>
                  {s.icon}
                  <span className="nv-lbl">{s.label}</span>
                </Link>
              </div>
            ) : (
              <Group key={s.id} s={s} open={open.has(s.id)} toggle={() => toggle(s.id)} best={best} star={star} />
            ),
          )}
          <div className="nav-sep" role="separator" />
          {sections.filter((s) => s.bottom && !s.hub).map((s) => <Group key={s.id} s={s} open={false} toggle={() => {}} best={best} />)}
        </>
      )}
    </nav>
  );
}

export function AdminSideNav({ style, sections, pins, ui }: { style: Exclude<NavStyle, "classic">; sections: SideSection[]; pins: string[]; ui: { mini: boolean; panel: boolean } }) {
  const path = usePathname();
  const hrefs = useMemo(() => sections.flatMap((s) => s.items.filter((i) => !i.external).map((i) => i.href)), [sections]);
  const best = activeHref(path, hrefs) || (path.startsWith("/admin/hub/") ? path : "");
  // มือถือ: เมนูเลื่อนออกนอกจอ — ปิดเมื่อเปลี่ยนหน้า
  useEffect(closeMobile, [path]);
  if (style === "accordion") return <Accordion sections={sections} best={best} ui={ui} />;
  if (style === "rail") return <Rail sections={sections} best={best} ui={ui} />;
  return <Pinned sections={sections} best={best} pins={pins} />;
}
