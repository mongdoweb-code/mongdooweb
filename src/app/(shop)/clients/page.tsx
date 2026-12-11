// /clients — ลูกค้าของเรา: โลโก้ลูกค้าองค์กรทั้งหมด (ข้อมูลเดียวกับส่วนความน่าเชื่อถือหน้าแรก · แก้ที่หลังบ้าน หน้าแรก › ความน่าเชื่อถือ)
// ปุ่ม "ดูทั้งหมด" บนแถวโลโก้หน้าแรกพามาที่นี่ · การ์ดขาวกรอบรุ้งเส้นเดียวแบบเดียวกับหน้าแรก (clients.css)
import type { Metadata } from "next";
import { getHomeConfig } from "@/lib/home-data";
import { PageHead } from "../_components/PageHead";
import "./clients.css";

const TITLE = "ลูกค้าของเรา — มองดูเว็บ";
const DESCRIPTION = "องค์กร โรงแรม รีสอร์ท และบริษัทที่ไว้วางใจใช้ไฟ LED จากร้านมองดูเว็บ สำหรับงานสระว่ายน้ำ น้ำพุ สวน และอาคาร";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/clients" },
  openGraph: { type: "website", siteName: "มองดูเว็บ", locale: "th_TH", url: "/clients", title: TITLE, description: DESCRIPTION },
};

export default async function ClientsPage() {
  const { trust } = await getHomeConfig();
  const logos = trust.logos;
  return (
    <main id="main" tabIndex={-1}>
      <PageHead
        crumbs={[{ label: "ลูกค้าของเรา" }]}
        selfHref="/clients"
        eyebrow="ความน่าเชื่อถือ"
        title={trust.title || "ลูกค้าของเรา"}
        sub={logos.length ? `องค์กรและธุรกิจ ${logos.length} แห่งที่ไว้วางใจใช้สินค้าและบริการของร้าน` : "กำลังรวบรวมรายชื่อลูกค้าองค์กร"}
      />
      <div className="container pg-body">
        {logos.length ? (
          <ul className="cl-grid" aria-label="ลูกค้าองค์กร">
            {logos.map((l, i) => {
              const inner = (
                <>
                  <span className="cl-box">
                    {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้ WebP จาก /media */}
                    <img src={l.url} alt={l.name || "โลโก้ลูกค้า"} loading={i < 10 ? "eager" : "lazy"} decoding="async" />
                  </span>
                  {l.name && <span className="cl-nm">{l.name}</span>}
                </>
              );
              return (
                <li key={i} className="cl-item">
                  {l.href ? (
                    <a href={l.href} target={/^https?:/i.test(l.href) ? "_blank" : undefined} rel="noopener">{inner}</a>
                  ) : (
                    <span className="cl-link">{inner}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="pg-empty">
            <b>กำลังรวบรวมรายชื่อลูกค้า</b>
            <p>ดูตัวอย่างงานจริงได้ที่หน้าผลงานติดตั้ง</p>
          </div>
        )}
        <div className="l10-cta">
          <div>
            <b>อยากให้ร้านช่วยออกแบบไฟให้ธุรกิจของคุณ?</b>
            <p>ส่งรูปและขนาดพื้นที่มา ทีมงานช่วยเลือกรุ่นและจำนวนที่เหมาะให้ฟรี</p>
          </div>
          <a className="btn btn-primary" href="/quote">ขอใบเสนอราคา</a>
        </div>
      </div>
    </main>
  );
}
