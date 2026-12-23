// /admin/categories — หมวดหมู่สินค้า: ลำดับ, แสดงหน้าแรก, แก้ไข, ย้อนกลับเวอร์ชัน
import Link from "@/app/admin/_components/AdminLink";
import { requireAdmin } from "@/lib/auth";
import { listVersions } from "@/lib/content-version";
import { CATEGORY_ICON_LIST, iconPath } from "@/lib/icons";
import { mediaUrl } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { MEGA_GROUP_KEYS, parseMegaPromo } from "@/lib/mega-promo";
import { PRODUCT_ORDER } from "@/lib/storefront";
import { ConfirmSubmit } from "../../_components/AdminClient";
import { DragHandle, RowActions } from "../../_components/RowActions";
import { SortableRows } from "../../_components/SortableRows";
import { applyCategorySort, deleteCategory, moveCategory, quickSaveCategory, rollbackCategories, saveCategoryOrder, toggleCategoryFlag } from "./actions";
import { QuickEditCategory, type QuickCategory } from "./QuickEditCategory";
import { CAT_SORT_LABEL, isCatSortKey, sortCategories, type CatSortKey } from "./sort";
import { CategoryForm, type CatValues } from "./CategoryForm";
import { BoltIcon } from "../../_components/BoltIcon";

/** ไอคอนหมวดในรายการ: ไอคอนที่อัปโหลดเอง (รูป) → ไอคอนเส้นจากคลัง — แสดงแบบเดียวกับเมนูหน้าร้าน */
const Ico = ({ k, img }: { k: string | null; img?: string | null }) =>
  img ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="cat-ico cat-ico-img" src={img} alt="" width={24} height={24} />
  ) : (
    <svg className="cat-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconPath(k) }} />
  );

export default async function CategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  const owner = (await requireAdmin()).role === "OWNER";
  const sp = await searchParams;
  const edit = typeof sp.edit === "string" ? sp.edit : null;
  const mega = parseMegaPromo((await prisma.shopSetting.findUnique({ where: { id: "shop" }, select: { megaPromo: true } }))?.megaPromo);
  /** ชื่อกลุ่ม (หัวคอลัมน์เมนูหมวดสินค้า — แก้ได้ที่ หน้าร้าน › เมนูหมวดสินค้า) */
  const GROUP = Object.fromEntries(MEGA_GROUP_KEYS.map((k) => [k.toUpperCase(), mega.groups[k]])) as Record<string, string>;
  const groupOpts = MEGA_GROUP_KEYS.map((k) => [k.toUpperCase(), mega.groups[k]] as [string, string]);
  const [cats, versions] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: { where: { isActive: true } }, extraProducts: { where: { isActive: true } } } } } }),
    listVersions("CATEGORIES", 8),
  ]);
  const allCounts = new Map((await prisma.product.groupBy({ by: ["categoryId"], _count: { _all: true } })).map((g) => [g.categoryId, g._count._all]));
  // เรียงตาราง: ?sort=order|name|group|count&dir=asc|desc — "order" = ลำดับหน้าร้าน (ปุ่มเลื่อนใช้ได้เฉพาะมุมมองนี้)
  const sortKey: CatSortKey = typeof sp.sort === "string" && isCatSortKey(sp.sort) ? sp.sort : "order";
  const desc = sp.dir === "desc";
  const byOrder = sortKey === "order" && !desc;
  const rows = sortCategories(cats, sortKey, desc);
  const qs = (k: CatSortKey, d: boolean) => {
    const p = new URLSearchParams();
    if (k !== "order" || d) p.set("sort", k);
    if (d) p.set("dir", "desc");
    if (edit) p.set("edit", edit);
    const s = p.toString();
    return `/admin/categories${s ? `?${s}` : ""}`;
  };
  // คลิกหัวคอลัมน์: คอลัมน์เดิม = สลับทิศ · คอลัมน์ใหม่ = จำนวนสินค้าเริ่มมาก→น้อย อื่นๆ เริ่มน้อย→มาก
  const head = (k: CatSortKey, label: string, cls = "") => {
    const on = sortKey === k;
    const nextDesc = on ? !desc : k === "count";
    return (
      <th className={cls} aria-sort={on ? (desc ? "descending" : "ascending") : "none"}>
        <Link className={`th-sort${on ? " on" : ""}`} href={qs(k, nextDesc)} title={`เรียงตาม${CAT_SORT_LABEL[k]}`}>
          {label}
          <span className="th-arrows" aria-hidden="true"><i className={on && !desc ? "on" : ""} /><i className={on && desc ? "on" : ""} /></span>
        </Link>
      </th>
    );
  };
  // ปุ่มเลื่อนลำดับ: กลุ่มปุ่มไอคอน (บนสุด · ขึ้น · ลง · ล่างสุด) — ปุ่มที่ใช้ไม่ได้จะจาง
  const MV_ICON: Record<string, string> = { top: "M6 5h12M8 14l4-4 4 4M12 10v9", up: "m7 14 5-5 5 5", down: "m7 10 5 5 5-5", bottom: "M6 19h12M8 10l4 4 4-4M12 14V5" };
  const mv = (c: (typeof cats)[number], dir: string, label: string, disabled: boolean) => (
    <form action={moveCategory}>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="dir" value={dir} />
      <button className="mv-btn" disabled={disabled} aria-label={`${label} ${c.nameTh}`} data-tip={disabled ? undefined : label}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MV_ICON[dir]} /></svg>
      </button>
    </form>
  );
  const quick = (c: (typeof cats)[number]): QuickCategory => ({
    kind: "category", id: c.id, nameTh: c.nameTh, nameEn: c.nameEn, slug: c.slug, group: c.group, popular: c.popular.join(", "), showOnHome: c.showOnHome, isActive: c.isActive, count: c._count.products,
  });
  const flag = (c: (typeof cats)[number], k: "isActive" | "showOnHome" | "descOn", label: string, on: boolean) => (
    <form action={toggleCategoryFlag} className="sw-row">
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="flag" value={k} />
      <button className={`sw sw-sm${on ? " on" : ""}`} type="submit" role="switch" aria-checked={on} aria-label={`${label} ${c.nameTh}`}>
        <span className="sw-knob" aria-hidden="true" />
      </button>
      <span className={`sw-lbl${on ? " on" : ""}`} aria-hidden="true">{label}</span>
    </form>
  );
  const row = (c: (typeof cats)[number], i: number) => {
    const n = allCounts.get(c.id) ?? 0;
    return (
      <tr key={c.id} data-id={c.id} className={`${c.id === edit ? "sel" : ""} ${c.isActive ? "" : "row-off"}`}>
        <td className="cg-ord">
          {byOrder ? (
            <div className="mv">
              <DragHandle label={c.nameTh} />
              <span className="mv-no num" aria-hidden="true">{i + 1}</span>
              <span className="mv-grp" role="group" aria-label={`เลื่อนลำดับ ${c.nameTh}`}>
                {mv(c, "top", "ไปบนสุด", i === 0)}
                {mv(c, "up", "เลื่อนขึ้น", i === 0)}
                {mv(c, "down", "เลื่อนลง", i === rows.length - 1)}
                {mv(c, "bottom", "ไปล่างสุด", i === rows.length - 1)}
              </span>
            </div>
          ) : (
            <span className="mv-no num" title="ลำดับหน้าร้านปัจจุบัน">#{cats.indexOf(c) + 1}</span>
          )}
        </td>
        <td className="p-name cg-name">
          <Link className="row-link cat-cell" href={`/admin/categories?edit=${c.id}`}>
            <Ico k={c.icon} img={mediaUrl(c.iconKey)} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.imageKey && <img className="cat-thumb" src={mediaUrl(c.imageKey, "sm")!} alt="" width={36} height={36} loading="lazy" title="รูปหมวด" />}
            <span><b>{c.nameTh}</b><span className="sub">{c.nameEn} · /category/{c.slug}</span></span>
          </Link>
          {/* เมนูจัดการรวดเร็ว (แสดงเมื่อชี้แถว) */}
          <div className="row-quick cat-quick">
            <span className="rq-links">
              <button type="button" className="rq rq-main" data-qe-open={JSON.stringify(quick(c))}><BoltIcon />แก้ไขด่วน</button>
              <Link className="rq" href={`/admin/categories?edit=${c.id}`}>แก้ไขทั้งหมด</Link>
              <Link className="rq" href={`/admin/products?cat=${c.id}`}>ดูสินค้าในหมวด</Link>
              {c.isActive && <a className="rq" href={`/category/${c.slug}`} target="_blank" rel="noopener">ดูหน้าร้าน</a>}
            </span>
          </div>
        </td>
        <td className="sub cg-grp" style={{ fontSize: 13 }}>{GROUP[c.group]}</td>
        <td className="r num cg-n">{c._count.products}{c._count.extraProducts > 0 && <small className="sub" style={{ display: "block", fontWeight: 400 }} title="สินค้าที่หมวดหลักอยู่ที่อื่น แต่ตั้งหมวดนี้เป็นหมวดเพิ่มเติม">+{c._count.extraProducts} เพิ่มเติม</small>}</td>
        <td className="cg-sw">
          {/* สวิตช์กดได้ทันที: เปิดหมวด / แสดงหน้าแรก / แสดงคำอธิบายบนหน้าหมวด */}
          <div className="sw-stack">
            {flag(c, "isActive", "เปิดหมวด", c.isActive)}
            {flag(c, "showOnHome", "หน้าแรก", c.showOnHome)}
            {c.description ? flag(c, "descOn", "คำอธิบาย", c.descOn) : <Link className="sw-add" href={`/admin/categories?edit=${c.id}#catDesc`} data-desc-add>+ คำอธิบาย</Link>}
          </div>
        </td>
        <td className="r cg-ac">
          <RowActions
            name={c.nameTh}
            viewHref={`/category/${c.slug}`}
            viewDisabled={c.isActive ? undefined : "ปิดหมวดอยู่ — ไม่แสดงหน้าร้าน"}
            editHref={`/admin/categories?edit=${c.id}`}
            del={{
              action: deleteCategory,
              id: c.id,
              title: "ลบหมวดนี้?",
              body: `${c.nameTh} · หมวดนี้ไม่มีสินค้าแล้ว ลบถาวร`,
              label: "ลบหมวด",
              disabled: !owner ? "ลบได้เฉพาะเจ้าของร้าน" : n ? `มีสินค้า ${n} รายการ — ย้ายสินค้าออกก่อน` : undefined,
            }}
          />
        </td>
      </tr>
    );
  };
  const cur = edit && edit !== "new" ? cats.find((c) => c.id === edit) : null;
  // ตัวอย่างรูปเมื่อยังไม่อัปโหลด = รูปสินค้าตัวแรกของหมวด (ลำดับเดียวกับหน้าร้าน)
  const firstImg = cur
    ? (await prisma.product.findFirst({ where: { categoryId: cur.id, isActive: true, isService: false, images: { isEmpty: false } }, orderBy: PRODUCT_ORDER, select: { images: true } }))?.images[0]
    : undefined;
  const v: CatValues | null = cur
    ? { imageUrl: mediaUrl(cur.imageKey, "sm") ?? "", fallbackUrl: mediaUrl(firstImg, "sm") ?? "", id: cur.id, nameTh: cur.nameTh, nameEn: cur.nameEn, slug: cur.slug, legacySlug: cur.legacySlug ?? "", icon: cur.icon ?? "deco", iconUrl: mediaUrl(cur.iconKey) ?? "", group: cur.group, popular: cur.popular.join(", "), description: cur.description ?? "", descOn: cur.descOn, showOnHome: cur.showOnHome, isActive: cur.isActive }
    : edit === "new"
      ? { imageUrl: "", fallbackUrl: "", id: "", nameTh: "", nameEn: "", slug: "", legacySlug: "", icon: "deco", iconUrl: "", group: "DECO", popular: "", description: "", descOn: true, showOnHome: true, isActive: true }
      : null;

  return (
    <main className="main">
      <div className="page-head">
        <div>
          <h1>หมวดหมู่สินค้า</h1>
          <p>ลำดับในหน้านี้ = ลำดับในเมนูและการ์ดหมวดของหน้าแรก · แก้แล้วหน้าร้านเปลี่ยนทันที</p>
        </div>
        <div className="head-actions"><Link className="btn btn-primary" href="/admin/categories?edit=new">+ เพิ่มหมวด</Link></div>
      </div>
      {sp.saved === "1" && <div className="login-info" role="status">เพิ่มหมวดแล้ว</div>}
      {sp.deleted === "1" && <div className="login-info" role="status">ลบหมวดแล้ว</div>}
      {sp.rolledback === "1" && <div className="login-info" role="status">ย้อนกลับเวอร์ชันแล้ว</div>}
      {sp.sorted === "1" && <div className="login-info" role="status">บันทึกลำดับใหม่แล้ว — เมนูและการ์ดหมวดหน้าแรกเรียงตามนี้</div>}
      {!byOrder && (
        <div className="sort-bar" role="status">
          <span>กำลังดูแบบเรียงตาม <b>{CAT_SORT_LABEL[sortKey]}</b> ({desc ? (sortKey === "count" ? "มาก → น้อย" : "ย้อนกลับ") : sortKey === "count" ? "น้อย → มาก" : "ก → ฮ"}) · ลำดับหน้าร้านยังไม่เปลี่ยน</span>
          <span className="sort-bar-acts">
            {sortKey !== "order" && (
              <form action={applyCategorySort}>
                <input type="hidden" name="sort" value={sortKey} />
                <input type="hidden" name="dir" value={desc ? "desc" : "asc"} />
                <ConfirmSubmit className="btn btn-primary btn-sm" title="ใช้ลำดับนี้กับหน้าร้าน?" body={`เมนูและการ์ดหมวดหน้าแรกจะเรียงตาม${CAT_SORT_LABEL[sortKey]} · ย้อนกลับได้จากประวัติการแก้ไขด้านล่าง`} confirmLabel="ใช้ลำดับนี้">ใช้ลำดับนี้กับหน้าร้าน</ConfirmSubmit>
              </form>
            )}
            <Link className="btn btn-outline btn-sm" href={qs("order", false)}>กลับไปจัดลำดับเอง</Link>
          </span>
        </div>
      )}
      {sp.err === "has-products" && <div className="login-err" role="alert">ลบไม่ได้ เพราะยังมีสินค้าในหมวดนี้ — ย้ายสินค้าไปหมวดอื่นหรือปิดหมวดแทน</div>}

      <div className={v ? "pform-grid" : ""}>
        <section className="panel">
          <div className="tbl-wrap">
          <table className="tbl" id="catTbl">
            <thead>
              <tr>
                {head("order", "ลำดับ", "col-order")}
                {head("name", "หมวด")}
                {head("group", "กลุ่ม")}
                {head("count", "สินค้า", "r")}
                <th>แสดงผล</th>
                <th className="r col-acts">การดำเนินการ</th>
              </tr>
            </thead>
            {byOrder ? (
              <SortableRows ids={rows.map((c) => c.id)} action={saveCategoryOrder}>
                {rows.map((c, i) => row(c, i))}
              </SortableRows>
            ) : (
              <tbody>{rows.map((c, i) => row(c, i))}</tbody>
            )}
          </table>
          </div>
        </section>
        {v && (
          <div className="d-col">
            <CategoryForm key={`${v.id || "new"}:${v.imageUrl}:${v.iconUrl}`} v={v} icons={CATEGORY_ICON_LIST} groups={groupOpts} />
            {v.id && owner && (
              <form action={deleteCategory} className="box">
                <input type="hidden" name="id" value={v.id} />
                <h3>ลบหมวด</h3>
                <p className="sub">ลบได้เฉพาะหมวดที่ไม่มีสินค้าแล้ว</p>
                <div><ConfirmSubmit className="btn btn-danger btn-sm" title="ลบหมวดนี้?" body={v.nameTh} confirmLabel="ลบหมวด">ลบหมวด</ConfirmSubmit></div>
              </form>
            )}
          </div>
        )}
      </div>

      {versions.length > 1 && (
        <section className="box" style={{ marginTop: 16, maxWidth: 760 }}>
          <h3>ประวัติการแก้ไข (ย้อนกลับได้)</h3>
          <ul className="ver-list">
            {versions.slice(1).map((ver) => (
              <li key={ver.id}>
                <span>{ver.publishedAt.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" })} · {ver.publishedBy ?? "—"}</span>
                <form action={rollbackCategories}>
                  <input type="hidden" name="versionId" value={ver.id} />
                  <ConfirmSubmit className="btn btn-outline btn-sm" title="ย้อนกลับหมวดหมู่?" body="ชื่อ ลำดับ ไอคอน และการแสดงผลของหมวดจะกลับเป็นค่าเดิม ณ เวลานั้น" confirmLabel="ย้อนกลับ">ย้อนกลับเป็นเวอร์ชันนี้</ConfirmSubmit>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <QuickEditCategory action={quickSaveCategory} groups={groupOpts} />
    </main>
  );
}
