// ส่วนต่างๆ ของหน้าแรกตามลำดับที่ตั้งในหลังบ้าน (A30) + ส่วนใหม่: ความน่าเชื่อถือ (U30) ผลงานติดตั้ง บทความล่าสุด
// HTML ส่วนเดิมมาจากต้นแบบ (_markup/home.ts) — ตัดเป็นชิ้นตามหัวคอมเมนต์ของแต่ละ section
// ส่วนเดิมที่ถูกซ่อนยังอยู่ในหน้า (hidden) เพราะ public/js/home.js อ้างถึง element ในนั้นตอนเริ่มทำงาน
import { getVideos, visibleVideos } from "@/lib/videos";
import { VideoGallery } from "../_components/VideoGallery";
import { connection } from "next/server";
import { Suspense } from "react";
import { getProjects, getPublishedPosts, thaiDay, visibleNow } from "@/lib/blog";
import type { HomeSectionKey } from "@/lib/home";
import { getHomeConfig, getPopularCards } from "@/lib/home-data";
import { PopularRail } from "./PopularRail";
import { getShopRating } from "@/lib/reviews";
import { getStorefrontExtras } from "@/lib/shop-public";
import "./trust-holo.css";
import { getPublicShopInfo } from "@/lib/settings";
import { HOME_MAIN } from "../_markup/home";
import { Stars } from "../product/_reviews/ProductReviews";
import { withPayOptions } from "./home-chunks";
import { renderWhyHtml } from "@/lib/why-us";

type Legacy = Exclude<HomeSectionKey, "trust" | "projects" | "posts" | "popular">;
const MARKERS: [Legacy, string][] = [
  ["slides", "(2) HERO SLIDER"],
  ["highlights", "TRUST STRIP"],
  ["categories", "CATEGORIES"],
  ["finder", "FINDER"],
  ["bestsellers", "BEST SELLERS"],
  ["why", "WHY US"],
  ["how", "HOW TO ORDER"],
  ["cta", "CTA"],
];

/** ตัด HOME_MAIN เป็นชิ้นตามหัวคอมเมนต์ — หาไม่เจอสักอัน = ใช้ทั้งก้อนเป็น "slides" (หน้าแรกยังแสดงครบ) */
function splitHome(): Partial<Record<Legacy, string>> {
  const at = MARKERS.map(([k, m]) => [k, HOME_MAIN.indexOf(`<!-- ==================== ${m}`)] as const);
  if (at.some(([, i]) => i < 0)) return { slides: HOME_MAIN };
  const sorted = [...at].sort((a, b) => a[1] - b[1]);
  const out: Partial<Record<Legacy, string>> = {};
  sorted.forEach(([k, i], n) => (out[k] = HOME_MAIN.slice(i, n + 1 < sorted.length ? sorted[n + 1][1] : undefined)));
  return out;
}
const CHUNKS = splitHome();

function Head({ eyebrow, title, id, more }: { eyebrow: string; title: string; id: string; more?: { href: string; label: string } }) {
  return (
    <div className="sec-head reveal">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2 className="sec-title" id={id}>
          {title}
        </h2>
      </div>
      {more && (
        <a href={more.href} className="link-more">
          {more.label}
        </a>
      )}
    </div>
  );
}

async function TrustSection() {
  const [{ trust }, rating, extras] = await Promise.all([getHomeConfig(), getShopRating(), getStorefrontExtras()]);
  const showRating = extras.reviewsOn && trust.showRating && rating.count > 0;
  if (!showRating && !trust.stats.length && !trust.logos.length) return null;
  // โลโก้น้อยกว่า 8 ตัว: ต่อซ้ำให้ยาวพอเต็มแถว (ตัวที่ซ้ำ rep = ซ่อนจากโปรแกรมอ่านหน้าจอ) แล้วค่อยต่อชุดที่ 2 เพื่อวนไม่สะดุด
  const marquee: ((typeof trust.logos)[number] & { rep?: boolean })[] = [];
  if (trust.logos.length) while (marquee.length < Math.max(8, trust.logos.length)) for (const l of trust.logos) if (marquee.length < Math.max(8, trust.logos.length)) marquee.push(marquee.length >= trust.logos.length ? { ...l, rep: true } : l);
  return (
    <section className="l10-trust l10-holo" aria-labelledby="l10-trust-h" data-home="trust">
      <div className="container">
        <Head eyebrow="ความน่าเชื่อถือ" title={trust.title} id="l10-trust-h" more={trust.logos.length ? { href: "/clients", label: "ดูทั้งหมด" } : undefined} />
        {(showRating || trust.stats.length > 0) && (
          <div className="l10-trust-grid reveal">
            {showRating && (
              <div className="l10-trust-rating">
                <b>{rating.avg.toLocaleString("th-TH", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
                <Stars value={rating.avg} />
                <span>คะแนนเฉลี่ยจาก {rating.count.toLocaleString("th-TH")} รีวิวผู้ซื้อจริง</span>
              </div>
            )}
            {trust.stats.map((s, i) => (
              <div className="l10-stat" key={i}>
                <b>{s.value}</b>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        )}
        {trust.logos.length > 0 && (
          // แถวเดียวเลื่อนอัตโนมัติ (owner เลือกแบบ A 2026-12-12): การ์ดขาวกรอบรุ้งเส้นเดียว + ชื่อตัวบางใต้การ์ด · CSS ใน trust-holo.css
          // ชุดที่ 2 (ซ้ำ) มีไว้ให้วนต่อเนื่องเท่านั้น — ซ่อนจากโปรแกรมอ่านหน้าจอและปุ่ม Tab
          <div className="hl-mq reveal">
            <ul className="l10-logos hl-track" aria-label="ลูกค้าองค์กรบางส่วน" style={{ "--n": marquee.length } as React.CSSProperties}>
              {[...marquee, ...marquee].map((l, i) => {
                const dup = i >= marquee.length || l.rep;
                const inner = (
                  <>
                    <span className="hl-box">
                      {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้ WebP จาก /media */}
                      <img src={l.url} alt={dup ? "" : l.name || "โลโก้ลูกค้า"} loading="lazy" decoding="async" />
                    </span>
                    {l.name && <span className="hl-nm">{l.name}</span>}
                  </>
                );
                return (
                  <li key={i} className="hl-item" aria-hidden={dup || undefined}>
                    {l.href ? (
                      <a href={l.href} target={/^https?:/i.test(l.href) ? "_blank" : undefined} rel="noopener" tabIndex={dup ? -1 : undefined}>{inner}</a>
                    ) : (
                      <span className="hl-link">{inner}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/** หมวดยอดนิยม: การ์ด (รูปบนพื้นสี + ชื่อหมวด + ลิงก์ย่อย) เลื่อนแนวนอน — ตั้งค่าที่ /admin/home/popular */
async function PopularSection() {
  const { title, cards } = await getPopularCards();
  if (!cards.length) return null;
  return (
    <section className="pc-sec" aria-labelledby="pc-h" data-home="popular">
      <div className="container">
        <div className="pc-head">
          <h2 className="pc-title" id="pc-h">{title}</h2>
          <a href="/categories" className="link-more">หมวดสินค้าทั้งหมด</a>
        </div>
        <PopularRail label={title}>
          {cards.map((c) => {
            const href = `/category/${encodeURIComponent(c.slug)}`;
            return (
              <li key={c.slug} className="pc-card">
                <a className="pc-img" href={href} style={{ background: c.bg }} tabIndex={-1} aria-hidden="true">
                  {c.img ? (
                    // eslint-disable-next-line @next/next/no-img-element -- รูปย่อ WebP จาก /media
                    <img src={c.img} alt="" width={240} height={240} loading="lazy" decoding="async" className={c.custom ? "pc-own" : undefined} />
                  ) : (
                    <span className="pc-ph">{c.title.slice(0, 1)}</span>
                  )}
                </a>
                <div className="pc-body">
                  <h3 className="pc-name"><a href={href}>{c.title}</a></h3>
                  <ul className="pc-links">
                    {c.links.map((l) => (
                      <li key={l.href + l.label}>
                        <a href={l.href} {...(/^https?:/i.test(l.href) ? { target: "_blank", rel: "noopener" } : {})}>{l.label}</a>
                      </li>
                    ))}
                    {c.links.length < 5 && (
                      <li><a className="pc-all" href={href}>ดูทั้งหมด ({c.count.toLocaleString("th-TH")})</a></li>
                    )}
                  </ul>
                </div>
              </li>
            );
          })}
        </PopularRail>
      </div>
    </section>
  );
}

async function ProjectsSection() {
  const list = (await getProjects()).slice(0, 3);
  if (!list.length) return null;
  return (
    <section className="l10-home-sec" aria-labelledby="l10-proj-h" data-home="projects">
      <div className="container">
        <Head eyebrow="ผลงานติดตั้ง" title="งานจริงจากลูกค้าของเรา" id="l10-proj-h" more={{ href: "/projects", label: "ดูผลงานทั้งหมด" }} />
        <div className="l10-cards reveal">
          {list.map((p) => (
            <article key={p.slug} className="l10-card">
              <a href={`/projects/${encodeURIComponent(p.slug)}`} className="l10-card-img" tabIndex={-1} aria-hidden="true">
                {p.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element -- รูปย่อ WebP จาก /media
                  <img src={p.cover.sm} alt="" width={480} height={360} loading="lazy" decoding="async" />
                ) : (
                  <span className="ph" />
                )}
              </a>
              <div className="l10-card-body">
                <div className="prod-cat">{[p.kind, p.location].filter(Boolean).join(" · ") || "งานติดตั้ง"}</div>
                <h3 className="l10-card-t">
                  <a href={`/projects/${encodeURIComponent(p.slug)}`}>{p.title}</a>
                </h3>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

async function PostsSection() {
  await connection(); // บทความที่ตั้งเวลาไว้ขึ้นเองเมื่อถึงเวลา
  const list = visibleNow(await getPublishedPosts()).slice(0, 3);
  if (!list.length) return null;
  return (
    <section className="l10-home-sec" aria-labelledby="l10-posts-h" data-home="posts">
      <div className="container">
        <Head eyebrow="บทความ" title="ความรู้เรื่องไฟ LED" id="l10-posts-h" more={{ href: "/blog", label: "บทความทั้งหมด" }} />
        <div className="l10-cards">
          {list.map((p) => (
            <article key={p.slug} className="l10-card">
              <a href={`/blog/${encodeURIComponent(p.slug)}`} className="l10-card-img" tabIndex={-1} aria-hidden="true">
                {p.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element -- รูปย่อ WebP จาก /media
                  <img src={p.cover.sm} alt="" width={480} height={360} loading="lazy" decoding="async" />
                ) : (
                  <span className="ph" />
                )}
              </a>
              <div className="l10-card-body">
                <div className="prod-cat">
                  <time dateTime={p.date}>{thaiDay(p.date)}</time>
                </div>
                <h3 className="l10-card-t">
                  <a href={`/blog/${encodeURIComponent(p.slug)}`}>{p.title}</a>
                </h3>
                {p.excerpt && <p>{p.excerpt}</p>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** วิดีโอแนะนำ: คลิปที่ติ๊ก "แนะนำ" (ไม่มี = คลิปล่าสุด) สูงสุด 10 คลิป · ไม่มีคลิปเลย = ไม่แสดงส่วนนี้ */
async function VideosSection() {
  await connection(); // คลิปที่ตั้งเวลาเผยแพร่ขึ้นเองเมื่อถึงเวลา
  const all = visibleVideos(await getVideos());
  if (!all.length) return null;
  const featured = all.filter((v) => v.featured);
  const list = (featured.length ? featured : all).slice(0, 10);
  return (
    <section className="l10-home-sec" aria-labelledby="l10-vid-h" data-home="videos">
      <div className="container">
        <Head eyebrow="วิดีโอ" title="ดูไฟทำงานจริง" id="l10-vid-h" more={{ href: "/videos", label: "ดูวิดีโอทั้งหมด" }} />
        <VideoGallery videos={list} mode="strip" />
      </div>
    </section>
  );
}

/** เนื้อหาหน้าแรกทั้งหมดตามลำดับที่ตั้งไว้ */
export async function HomeSections() {
  const [{ sections, why }, projects, info] = await Promise.all([getHomeConfig(), getProjects(), getPublicShopInfo()]);
  // ส่วนที่ปรับตามข้อมูลจริง: "ทำไมต้องมองดูเว็บ" (ข้อความ/รูป ตั้งที่ /admin/home/why) · ชิปเก็บเงินปลายทาง/รับที่ร้าน (วิธีสั่งซื้อ)
  const live: Partial<Record<Legacy, string>> = {
    ...CHUNKS,
    why: renderWhyHtml(why.cfg, { imageUrl: why.imageUrl, projects }),
    ...(CHUNKS.how ? { how: withPayOptions(CHUNKS.how, info) } : {}),
  };
  return (
    <>
      {sections.map(({ key, show }) => {
        if (key === "trust") return show ? <TrustSection key={key} /> : null;
        if (key === "projects") return show ? <ProjectsSection key={key} /> : null;
        if (key === "popular") return show ? <PopularSection key={key} /> : null;
        if (key === "videos")
          return show ? (
            <Suspense key={key} fallback={null}>
              <VideosSection />
            </Suspense>
          ) : null;
        if (key === "posts")
          return show ? (
            <Suspense key={key} fallback={null}>
              <PostsSection />
            </Suspense>
          ) : null;
        const html = live[key];
        if (!html) return null;
        return show ? (
          <div key={key} data-home={key} style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <div key={key} data-home={key} hidden suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />
        );
      })}
    </>
  );
}
