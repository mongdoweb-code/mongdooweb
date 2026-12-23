// /admin/hub/front | /admin/hub/settings — หน้ารวมเมนู (เมนูซ้ายแบบ C): การ์ดของทุกเมนูในกลุ่ม แบ่งหัวข้อย่อย
// เปิดได้ทุกรูปแบบเมนู · พนักงานเห็นเฉพาะเมนูที่มีสิทธิ์ (menuFor)
import Link from "@/app/admin/_components/AdminLink";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { menuFor } from "@/lib/admin-menu";
import { HUB_DESC, navSections } from "@/lib/admin-nav";
import { Ico, type IconKey } from "../../../_components/admin-icons";

export default async function HubPage({ params }: PageProps<"/admin/hub/[id]">) {
  const { id } = await params;
  const admin = await requireAdmin();
  const sec = navSections(menuFor(admin.role === "OWNER")).find((s) => s.hub === id);
  if (!sec) notFound();
  const groups = [...new Set(sec.items.map((i) => i.sec))];
  return (
    <main className="main" id="page-hub" data-hub={id}>
      <div className="page-head">
        <div>
          <h1>{sec.label}</h1>
          <p>{id === "front" ? "ทุกอย่างที่ลูกค้าเห็นบนหน้าร้าน — เลือกส่วนที่ต้องการแก้ไข" : "ตั้งค่าร้าน ผู้ใช้ และระบบหลังบ้าน"}</p>
        </div>
      </div>
      {groups.map((g) => (
        <section key={g} className="hub-sec">
          {g && <h2>{g}</h2>}
          <div className="hub-grid">
            {sec.items.filter((i) => i.sec === g).map((i) => (
              <Link key={i.key} className="hub-card" href={i.href} data-hub-card={i.key}>
                <span className="hub-ic"><Ico k={i.icon as IconKey} /></span>
                <span>
                  <b>{i.label}</b>
                  <small>{HUB_DESC[i.key] ?? ""}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
