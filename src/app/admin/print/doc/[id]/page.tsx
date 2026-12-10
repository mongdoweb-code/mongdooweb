// /admin/print/doc/:id — เอกสาร A4 พร้อมพิมพ์ (?auto=1 เปิดหน้าต่างพิมพ์ทันที, ?both=1 ต้นฉบับ + สำเนา)
import { onlineQrFor } from "@/lib/public-docs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { DOC_INCLUDE, docPath, toView } from "@/lib/docs";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { PrintDoc } from "../../PrintClient";
import { readSnapshot } from "@/lib/doc-reopen";
import type { FullDoc } from "@/lib/docs";

/** ชื่อหน้า = เลขที่เอกสาร → "บันทึกเป็น PDF" ได้ไฟล์ชื่อ QT2610-00001.pdf */
export async function generateMetadata({ params }: PageProps<"/admin/print/doc/[id]">): Promise<Metadata> {
  await requireAdmin();
  const { id } = await params;
  const d = await prisma.salesDocument.findUnique({ where: { id }, select: { docNo: true, type: true } });
  return { title: { absolute: d ? d.docNo ?? `ฉบับร่าง-${d.type}` : "เอกสาร" } };
}

export default async function PrintDocPage({ params, searchParams }: PageProps<"/admin/print/doc/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const d = await prisma.salesDocument.findUnique({ where: { id }, include: DOC_INCLUDE });
  if (!d) notFound();
  const s = await getSettings();
  // ?ev=<eventId> = สำเนาฉบับก่อนแก้ไข (ใบเสร็จที่ยกเลิกเพื่อแก้ไขด้วยเลขที่เดิม) — ลายน้ำ "ฉบับก่อนแก้ไข"
  const evId = typeof sp.ev === "string" ? sp.ev.slice(0, 40) : "";
  if (evId) {
    const ev = await prisma.salesDocumentEvent.findFirst({ where: { id: evId, documentId: d.id, type: "REOPENED" } });
    const snap = readSnapshot(ev?.snapshot);
    if (!ev || !snap) notFound();
    const old = { ...d, ...snap.doc, items: snap.items, status: "ISSUED", editingAt: null, editReason: null } as unknown as FullDoc;
    const view = { ...(await toView(old, s)), oldCopy: { reason: ev.note ?? "" } };
    return <PrintDoc view={view} id={d.id} back={docPath(d)} auto={sp.auto === "1"} both={sp.both === "1"} />;
  }
  const view = { ...(await toView(d, s)), online: await onlineQrFor(d, s.quoteOnlineQr) };
  return <PrintDoc view={view} id={d.id} back={docPath(d)} auto={sp.auto === "1"} both={sp.both === "1"} />;
}
