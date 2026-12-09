// /admin/print/labels — ใบปะหน้าส่งของจากคำสั่งซื้อ (?orders=MDW-…,MDW-… หรือ ?status=PAID = ทุกออเดอร์ที่รอจัดส่ง) หรือจากเอกสาร (?doc=id)
// ตัวเลือก: size=A6|A4, boxes=จำนวนกล่อง, cod=บาท (เฉพาะ ?doc=), marks=fragile,noThrow,upright, items=1
// เก็บเงินปลายทางของใบปะหน้าจากคำสั่งซื้อ = ยอดของคำสั่งซื้อนั้น (เฉพาะ COD) แยกทีละใบ — ไม่ใช้ค่า ?cod= ร่วมกัน
// คำสั่งซื้อรับที่ร้านไม่มีใบปะหน้า (ไม่ต้องส่งพัสดุ)
import { TO_SHIP } from "@/lib/order-status";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { addrText } from "@/lib/doc-calc";
import { MARKS, labelSetHtml, type LabelData, type LabelOpts, type MarkKey } from "@/lib/doc-render";
import { DOC_INCLUDE, docLabel, docPath, senderOf } from "@/lib/docs";
import { formatPhone } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { PrintLabels } from "../PrintClient";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateMetadata({ searchParams }: PageProps<"/admin/print/labels">): Promise<Metadata> {
  const sp = await searchParams;
  const nos = one(sp.orders).split(",").filter(Boolean);
  return { title: { absolute: `ใบปะหน้า-${nos.length === 1 ? nos[0] : one(sp.doc) ? "เอกสาร" : "รอจัดส่ง"}` } };
}

export default async function PrintLabelsPage({ searchParams }: PageProps<"/admin/print/labels">) {
  await requireAdmin();
  const sp = await searchParams;
  const s = await getSettings();
  const list: LabelData[] = [];
  let back = "/admin";
  const docId = one(sp.doc);
  if (docId) {
    const d = await prisma.salesDocument.findUnique({ where: { id: docId }, include: DOC_INCLUDE });
    if (d) {
      const services = new Set((await prisma.product.findMany({ where: { isService: true }, select: { sku: true } })).map((p) => p.sku));
      list.push(docLabel(d, services));
      back = docPath(d);
    }
  } else {
    const nos = one(sp.orders).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 200);
    const noPickup = { shippingMethod: { not: "pickup" } };
    const where = nos.length ? { orderNo: { in: nos }, ...noPickup } : one(sp.status) === "PAID" ? { status: { in: TO_SHIP }, ...noPickup } : null;
    if (where) {
      const orders = await prisma.order.findMany({ where, include: { items: true }, orderBy: { createdAt: "asc" }, take: 200 });
      for (const o of orders)
        list.push({
          ref: o.orderNo, name: o.customerName, phone: formatPhone(o.phone),
          addr: addrText({ line: o.addressLine, sub: o.subdistrict, dist: o.district, prov: o.province }, { noZip: true }), zip: o.postalCode,
          carrier: o.trackingNo ? `${o.carrier ?? ""} · ${o.trackingNo}` : o.shippingName, items: o.items.map((i) => ({ name: i.nameSnapshot, qtyMilli: i.qty * 1000 })),
          codSatang: o.paymentMethod === "COD" ? o.totalSatang : 0,
        });
      back = nos.length === 1 ? `/admin?tab=ALL&open=${nos[0]}` : "/admin?tab=PAID";
    }
  }
  // ผู้รับที่แก้เองจากหน้าเอกสาร/คำสั่งซื้อ (ใช้กับใบปะหน้าเดียวเท่านั้น)
  const toName = one(sp.toName).trim().slice(0, 120);
  if (list.length === 1 && toName) {
    list[0] = {
      ...list[0], name: toName, phone: one(sp.toPhone).trim().slice(0, 60),
      addr: one(sp.toAddr).replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 4).join("\n").slice(0, 400),
      zip: one(sp.toZip).replace(/\D/g, "").slice(0, 5),
    };
  }
  const markList = one(sp.marks) ? one(sp.marks).split(",") : Object.keys(MARKS);
  const opts: LabelOpts = {
    size: one(sp.size) === "A4" ? "A4" : "A6",
    boxes: Math.min(50, Math.max(1, Math.round(Number(one(sp.boxes)) || 1))),
    codSatang: Math.max(0, Math.round((Number(one(sp.cod)) || 0) * 100)),
    marks: Object.fromEntries((Object.keys(MARKS) as MarkKey[]).map((k) => [k, markList.includes(k)])) as LabelOpts["marks"],
    showItems: one(sp.items) === "1",
  };
  if (!list.length)
    return (
      <main className="main"><div className="empty"><b>ไม่พบรายการสำหรับพิมพ์ใบปะหน้า</b><p><a className="link" href={back}>กลับ</a></p></div></main>
    );
  const html = labelSetHtml(list, opts, senderOf(s));
  return <PrintLabels html={html} size={opts.size} count={list.length * opts.boxes} refText={list.length === 1 ? list[0].ref : `${list.length}-รายการ`} fileRef={list.length === 1 ? list[0].ref : `${list.length}-items`} back={back} auto={one(sp.auto) === "1"} />;
}
