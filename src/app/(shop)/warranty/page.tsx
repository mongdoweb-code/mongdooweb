// การรับประกัน เคลม และการคืน/เปลี่ยนสินค้า — แบบ A (การ์ดสรุป · การ์ดหัวข้อมีไอคอน/สี · ขั้นตอนเป็นช่อง · แถบติดต่อ)
// ข้อความแก้ที่ หลังบ้าน → หน้าเนื้อหา / FAQ → การรับประกันและเคลมสินค้า (## หัวข้อ = การ์ด 1 ใบ) · การ์ดสรุป/สี/ปุ่ม แก้ในกล่อง "รูปแบบหน้า" ใต้ตัวแก้ไข
import type { Metadata } from "next";
import { getPage, pageVars, renderBody } from "@/lib/content";
import { getPublicShopInfo } from "@/lib/settings";
import { getStorefrontExtras } from "@/lib/shop-public";
import { WA_ICON_PATH, fillVars, splitSections, type WaIcon } from "@/lib/warranty-layout";
import { PageHead } from "../_components/PageHead";
import { pageDescription, thaiDate } from "../_lot2/ContentPage";

export async function generateMetadata(): Promise<Metadata> {
  const [page, description] = await Promise.all([getPage("warranty"), pageDescription("warranty")]);
  return { title: `${page.title} — มองดูเว็บ`, description, alternates: { canonical: "/warranty" } };
}

const Ic = ({ k }: { k: WaIcon }) => (
  <svg className="wa-ic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: WA_ICON_PATH[k] }} />
);

export default async function WarrantyPage() {
  const [page, info, { warranty: layout }] = await Promise.all([getPage("warranty"), getPublicShopInfo(), getStorefrontExtras()]);
  const vars = pageVars(info);
  const { intro, sections } = splitSections(page.body, layout);
  const sub = fillVars(layout.cta.sub, vars);
  const buttons = layout.cta.buttons.filter((b) => b.show && (b.href !== "line" || vars.lineUrl || vars.lineId));
  return (
    <main id="main" tabIndex={-1} className="wa">
      <PageHead crumbs={[{ label: page.title }]} eyebrow="ช่วยเหลือ" title={page.title} sub={`ปรับปรุงล่าสุด ${thaiDate(page.updatedAt ?? "2026-10-20")}`} />
      {layout.cards.length > 0 && (
        <div className="wa-band">
          <ul className="container wa-sum" data-cards={layout.cards.length} aria-label="สรุปการรับประกัน">
            {layout.cards.map((c, i) => (
              <li key={i}>
                <span className="wa-sum-ic"><Ic k={c.icon} /></span>
                <span><b className="wa-sum-n">{c.value}</b><small>{c.label}</small></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="container wa-body">
        {intro && <div className="prose wa-intro" dangerouslySetInnerHTML={{ __html: renderBody(intro, vars) }} />}
        <div className="wa-grid">
          {sections.map((s, i) => (
            <section key={i} className={`wa-card wa-${s.tone}${s.wide ? " wa-wide" : ""}${s.tone === "no" && s.items > 3 ? " wa-cols" : ""}`} aria-labelledby={`wa-h${i}`} data-tone={s.tone}>
              <h2 id={`wa-h${i}`}><span className="wa-card-ic"><Ic k={s.icon} /></span>{s.title}</h2>
              <div className="wa-in" dangerouslySetInnerHTML={{ __html: renderBody(s.body, vars) }} />
            </section>
          ))}
          {layout.cta.show && (
            <div className="wa-cta">
              <div><b>{layout.cta.title}</b>{sub && <span>{sub}</span>}</div>
              {buttons.length > 0 && (
                <div className="wa-btns">
                  {buttons.map((b, i) =>
                    b.href === "line" ? (
                      <a key={i} className="btn btn-line" href="#" data-line target="_blank" rel="noopener">{b.label}</a>
                    ) : (
                      <a key={i} className={`btn ${b.kind === "primary" ? "btn-primary" : "wa-btn-out"}`} href={b.href} {...(/^https:/i.test(b.href) ? { target: "_blank", rel: "noopener" } : {})}>{b.label}</a>
                    ),
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
