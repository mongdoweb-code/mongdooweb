// /admin/settings — ตั้งค่าร้าน (เจ้าของร้านเท่านั้น): ข้อมูลร้าน, การชำระเงิน + ตัวอย่าง QR พร้อมเพย์, ค่าส่ง, แถบประกาศ,
// รหัส GA4/Meta Pixel, งานอัตโนมัติ, เอกสารขาย — รหัสผ่านอยู่ที่ /admin/account, ผู้ใช้อยู่ที่ /admin/users
import { parseWatermark } from "@/lib/watermark";
import Link from "@/app/admin/_components/AdminLink";
import { requireOwner } from "@/lib/auth";
import { mediaUrl } from "@/lib/media";
import { BANKS, getSettings, parseBankAccounts, parseShippingTiers } from "@/lib/settings";
import { SettingsForm } from "./SettingsForm";
import { SettingsShell } from "./SettingsShell";
import { parseSetTab } from "./settings-tabs";
import { CheckoutSettings } from "./CheckoutSettings";
import { NavStyleBox } from "./NavStyleBox";
import { parseNavStyle } from "@/lib/admin-nav";
import { DEFAULT_TEMPLATES, TEMPLATE_LABEL, TEMPLATE_VARS, smtpStatus } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { parseRemoteZips, parseWeightTiers } from "@/lib/shipping";
import { shipImgMode } from "@/lib/doc-ship-img";

const baht = (satang: number) => String(satang / 100);

/** หน้าตั้งค่าย่อย → การ์ดลิงก์ในแท็บที่เกี่ยวข้อง */
const LINKS = [
  { tab: "ship", href: "/admin/settings/carriers", label: "ขนส่ง & ลิงก์ติดตาม", desc: "บริษัทขนส่ง ลิงก์ติดตามพัสดุ และตรวจลิงก์อัตโนมัติ" },
  { tab: "front", href: "/admin/settings/fonts", label: "ตัวอักษร (ฟอนต์)", desc: "ฟอนต์ ขนาด และสีตัวอักษรของหน้าร้านและหลังบ้าน" },
  { tab: "front", href: "/admin/settings/seo", label: "SEO และการแชร์ลิงก์", desc: "หัวข้อบน Google รูปและข้อความตอนแชร์ลิงก์ร้าน รหัสยืนยันเว็บ" },
  { tab: "front", href: "/admin/settings/gradient", label: "สีไล่ระดับ (Gradient)", desc: "สีไล่ระดับของหัวข้อและปุ่มบนหน้าร้าน" },
  { tab: "notify", href: "/admin/line", label: "แจ้งเตือน LINE", desc: "ผู้รับแจ้งเตือน โควตา และส่งข้อความทดสอบ" },
  { tab: "admin", href: "/admin/settings/login", label: "หน้าเข้าสู่ระบบ", desc: "ภาพ ข้อความ และธีมของหน้าเข้าสู่ระบบหลังบ้าน" },
  { tab: "admin", href: "/admin/users", label: "ผู้ใช้หลังบ้าน", desc: "เพิ่มผู้ใช้ กำหนดสิทธิ์ เจ้าของร้าน / พนักงาน" },
  { tab: "admin", href: "/admin/system", label: "สถานะระบบ / สำรองข้อมูล", desc: "ตรวจระบบ สำรองข้อมูล และส่งออกข้อมูลร้าน" },
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const tab = parseSetTab((await searchParams).tab);
  const s = await getSettings();
  return (
    <main className="main">
      <div className="page-head">
        <div>
          <h1>ตั้งค่าร้าน</h1>
          <p>ค่าที่บันทึกใช้กับหน้าร้าน หน้าชำระเงิน ใบปะหน้า และเอกสารขายทันที</p>
        </div>
      </div>
      <SettingsShell initialTab={tab}>
      <NavStyleBox value={parseNavStyle(s.adminNavStyle)} />
      <SettingsForm
          banks={BANKS}
          v={{
            legalName: s.legalName, phone: s.phone, email: s.email ?? "", lineId: s.lineId ?? "", lineOaUrl: s.lineOaUrl ?? "",
            website: s.website ?? "", addressText: s.addressText, businessHours: s.businessHours ?? "",
            facebookUrl: s.facebookUrl ?? "", youtubeUrl: s.youtubeUrl ?? "", tiktokUrl: s.tiktokUrl ?? "",
            bankAccounts: parseBankAccounts(s.bankAccounts), promptpayId: s.promptpayId ?? "", promptpayName: s.promptpayName,
            tiers: parseShippingTiers(s.shippingTiers).map((t) => ({ min: baht(t.minSatang), fee: baht(t.feeSatang) })),
            expressEnabled: s.expressEnabled, expressExtra: baht(s.expressExtraSatang),
            slipCheckWithin: s.slipCheckWithin, newOrderSound: s.newOrderSound,
            taxId: s.taxId ?? "", branch: s.branch ?? "", vatEnabled: s.vatEnabled, vatMode: s.vatMode,
            prefixQuote: s.prefixQuote, prefixInvoice: s.prefixInvoice, prefixReceipt: s.prefixReceipt, prefixCredit: s.prefixCredit, prefixDelivery: s.prefixDelivery, dateEra: s.dateEra,
            quoteValidDays: s.quoteValidDays, invoiceDueDays: s.invoiceDueDays,
            termsQuote: s.termsQuote ?? "", termsInvoice: s.termsInvoice ?? "", termsReceipt: s.termsReceipt ?? "", showSignature: s.showSignature,
            logoUrl: mediaUrl(s.logoKey),
            signatureUrl: mediaUrl(s.signatureKey), stampUrl: mediaUrl(s.stampKey), shipImgMode: shipImgMode(s.shipLineImg), shipImgUrl: s.shipLineImg ? mediaUrl(s.shipLineImg) : null, signerName: s.signerName, signerTitle: s.signerTitle,
            quotePayInfo: s.quotePayInfo, quoteOnlineQr: s.quoteOnlineQr, docTagline: s.docTagline, docTaglineOn: s.docTaglineOn, docTaglineStyle: s.docTaglineStyle, docFootWeb: s.docFootWeb, docFootWebOn: s.docFootWebOn, docFootWebHide: s.docFootWebHide, payBoxStyle: s.payBoxStyle,
            ...(() => { const w = parseWatermark(s.watermark); return { watermark: w, watermarkUrl: w.key ? mediaUrl(w.key) : null }; })(),
            datasheetStyle: s.datasheetStyle, datasheetCompare: s.datasheetCompare, cardBadgeStyle: s.cardBadgeStyle, cardBadgeLayout: s.cardBadgeLayout, cardBadgeOpacity: s.cardBadgeOpacity,
            announcementEnabled: s.announcementEnabled, announcementText: s.announcementText, announcementHref: s.announcementHref ?? "",
            ga4Id: s.ga4Id ?? "", metaPixelId: s.metaPixelId ?? "",
            autoCancelDays: s.autoCancelDays, lowStockThreshold: s.lowStockThreshold, lineLowStock: s.lineLowStock, lineDailySummary: s.lineDailySummary,
          }}
        />
      <CheckoutSettings
        v={{
          codEnabled: s.codEnabled, codFee: baht(s.codFeeSatang), codMax: baht(s.codMaxSatang),
          remoteZips: parseRemoteZips(s.remoteZips).join(" "), remoteFee: baht(s.remoteFeeSatang),
          weightTiers: parseWeightTiers(s.weightTiers).map((t) => ({ maxKg: String(t.maxGram / 1000), extra: baht(t.extraSatang) })),
          pickupEnabled: s.pickupEnabled, pickupNote: s.pickupNote ?? "",
          emailEnabled: s.emailEnabled,
          templates: (s.emailTemplates && typeof s.emailTemplates === "object" && !Array.isArray(s.emailTemplates) ? s.emailTemplates : {}) as Record<string, { subject: string; body: string }>,
          defaults: DEFAULT_TEMPLATES, smtp: smtpStatus(), vars: TEMPLATE_VARS,
        }}
      />
      <EmailLogBox />
      <div className="set-grid set-links">
        {LINKS.map((l) => (
          <Link key={l.href} className="box set-link" href={l.href} data-set-tab={l.tab}>
            <b>{l.label}</b>
            <small>{l.desc}</small>
            <span className="set-link-go" aria-hidden="true">เปิด →</span>
          </Link>
        ))}
        <a className="box set-link" href="/checkout" target="_blank" rel="noopener" data-set-tab="pay">
          <b>เปิดหน้าชำระเงินเพื่อตรวจ</b>
          <small>ดูบัญชีรับโอน พร้อมเพย์ และ COD แบบที่ลูกค้าเห็น (แท็บใหม่)</small>
          <span className="set-link-go" aria-hidden="true">เปิด ↗</span>
        </a>
      </div>
      </SettingsShell>
    </main>
  );
}

/** อีเมลที่ส่งล่าสุด (สถานะ ส่งแล้ว / ไม่สำเร็จ / ข้าม) */
async function EmailLogBox() {
  const rows = await prisma.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 });
  if (!rows.length) return null;
  const ST: Record<string, string> = { SENT: "ส่งแล้ว", FAILED: "ไม่สำเร็จ", SKIPPED: "ข้าม (ยังไม่ตั้ง SMTP/ปิดอยู่)" };
  return (
    <section className="box" id="emailLog" data-set-tab="email">
      <h3>อีเมลล่าสุด</h3>
      <table className="tbl">
        <thead><tr><th>เวลา</th><th>ถึง</th><th>แม่แบบ</th><th>สถานะ</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.createdAt.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bangkok" })}</td>
              <td>{r.to}</td>
              <td>{TEMPLATE_LABEL[r.template as keyof typeof TEMPLATE_LABEL] ?? r.template}</td>
              <td title={r.error ?? undefined}>{ST[r.status] ?? r.status}{r.error ? ` — ${r.error.slice(0, 80)}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
