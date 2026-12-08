"use client";
// ตั้งค่าร้าน → รูปแบบเมนูซ้ายหลังบ้าน (ใช้กับผู้ใช้ทุกคน) — แบบเดิม / A / B / C พร้อมภาพย่อ
import { useState } from "react";
import { NAV_STYLE_LABEL, NAV_STYLES, type NavStyle } from "@/lib/admin-nav";
import { useFormAction } from "../../_components/useFormAction";
import { saveAdminNavStyle, type NavResult } from "../../nav-actions";

function Preview({ s }: { s: NavStyle }) {
  if (s === "classic")
    return (
      <div className="nvs-pv" aria-hidden>
        <div className="col">
          <i className="o" style={{ width: "60%" }} /><i /><i /><i /><i className="g" style={{ width: "60%" }} /><i /><i /><i /><i className="p" style={{ width: "60%" }} /><i /><i />
        </div>
        <div className="page" />
      </div>
    );
  if (s === "accordion")
    return (
      <div className="nvs-pv" aria-hidden>
        <div className="col">
          <div className="search" />
          <div className="head"><i className="o" style={{ width: 8 }} /></div>
          <i className="ind" /><i className="ind" /><i className="ind" />
          <div className="head"><i className="g" style={{ width: 8 }} /></div>
          <div className="head"><i className="p" style={{ width: 8 }} /></div>
          <div className="head"><i className="y" style={{ width: 8 }} /></div>
        </div>
        <div className="page" />
      </div>
    );
  if (s === "rail")
    return (
      <div className="nvs-pv" aria-hidden>
        <div className="rail"><i className="o" /><i className="g" /><i className="p" /><i className="y" /><i /></div>
        <div className="panel"><i className="g" style={{ width: "70%" }} /><i /><i /><i /><i style={{ width: "50%" }} /><i /><i /></div>
        <div className="page" />
      </div>
    );
  return (
    <div className="nvs-pv" aria-hidden>
      <div className="col">
        <div className="search" />
        <div className="pins"><i className="y" style={{ width: "50%" }} /><i /><i /><i /></div>
        <div className="head"><i className="o" style={{ width: 8 }} /></div>
        <div className="head"><i className="g" style={{ width: 8 }} /></div>
        <div className="head"><i style={{ width: 8 }} /> ›</div>
      </div>
      <div className="page" />
    </div>
  );
}

export function NavStyleBox({ value }: { value: NavStyle }) {
  const [state, onSubmit, pending] = useFormAction<NavResult>(saveAdminNavStyle, {});
  const [pick, setPick] = useState<NavStyle>(value);
  return (
    <form className="box" id="navStyle" onSubmit={onSubmit} style={{ marginBottom: 16 }}>
      <h3>รูปแบบเมนูด้านซ้าย (หลังบ้าน)</h3>
      <small className="sub">ใช้กับผู้ใช้หลังบ้านทุกคน · แบบ C แต่ละคนปักเมนู ☆ &quot;ใช้บ่อย&quot; ของตัวเองได้ · บนมือถือเมนูยังเปิดจากปุ่ม ☰ เหมือนเดิม</small>
      {state.error && <div className="login-err" role="alert">{state.error}</div>}
      <div className="nvs-grid" role="radiogroup" aria-label="รูปแบบเมนู">
        {NAV_STYLES.map((s) => (
          <label key={s} className="nvs-opt" data-nav-opt={s}>
            <input type="radio" name="adminNavStyle" value={s} checked={pick === s} onChange={() => setPick(s)} />
            <Preview s={s} />
            <b>{NAV_STYLE_LABEL[s].name} · {NAV_STYLE_LABEL[s].short}</b>
            <small>{NAV_STYLE_LABEL[s].desc}</small>
          </label>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <button className="btn btn-primary" type="submit" disabled={pending || pick === value} data-nav-save>
          {pending ? "กำลังบันทึก…" : "ใช้รูปแบบนี้"}
        </button>
      </div>
    </form>
  );
}
