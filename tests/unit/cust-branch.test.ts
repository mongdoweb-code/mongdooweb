// สำนักงานใหญ่/สาขา ต่อท้ายชื่อลูกค้าในเอกสาร (normBranch / custBranch ใน src/lib/doc-calc.ts)
import assert from "node:assert/strict";
import { custBranch, normBranch } from "../../src/lib/doc-calc";

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };

eq(normBranch(""), "", "ว่าง");
eq(normBranch("สำนักงานใหญ่"), "สำนักงานใหญ่", "สนญ เต็ม");
eq(normBranch("สนญ."), "สำนักงานใหญ่", "สนญ ย่อ");
eq(normBranch("0"), "สำนักงานใหญ่", "0 = สนญ");
eq(normBranch("00000"), "สำนักงานใหญ่", "00000 = สนญ");
eq(normBranch("1"), "สาขาที่ 00001", "เลขสั้น");
eq(normBranch("สาขา 00001"), "สาขาที่ 00001", "สาขา + เลข");
eq(normBranch("สาขาที่ 12"), "สาขาที่ 00012", "สาขาที่ + เลขสั้น");
eq(normBranch("สาขาเซ็นทรัล"), "สาขาเซ็นทรัล", "ชื่อสาขาคงเดิม");

const addr = (line: string) => ({ line, sub: "กมลา", dist: "กะทู้", prov: "ภูเก็ต", zip: "83150" });
eq(custBranch("COMPANY", "", addr("เลขที่ 1")).branch, "สำนักงานใหญ่", "นิติบุคคลไม่ระบุ = สนญ");
eq(custBranch("PERSON", "", addr("เลขที่ 1")).branch, "", "บุคคลไม่มีสาขา");
eq(custBranch("COMPANY", "สาขาที่ 00002", addr("เลขที่ 1")).branch, "สาขาที่ 00002", "ใช้สาขาที่บันทึกไว้");
// พิมพ์สาขาไว้หน้าที่อยู่ → ย้ายมาหลังชื่อ และตัดออกจากที่อยู่
const moved = custBranch("PERSON", "", addr("สาขา 00001 เลขที่ 111/1 หมู่ 3"));
eq(moved.branch, "สาขาที่ 00001", "ดึงสาขาจากที่อยู่");
eq(moved.address?.line, "เลขที่ 111/1 หมู่ 3", "ตัดสาขาออกจากที่อยู่");
eq(custBranch("COMPANY", "สาขาที่ 00001", addr("สาขาที่ 1, เลขที่ 9")).address?.line, "เลขที่ 9", "ซ้ำกับที่บันทึก = ตัดออก");
eq(custBranch("COMPANY", "สาขาที่ 00002", addr("สาขา 00001 เลขที่ 9")).address?.line, "สาขา 00001 เลขที่ 9", "ไม่ตรงกัน = ไม่แตะที่อยู่");
eq(custBranch("COMPANY", "", addr("สำนักงานใหญ่ 88/2 หมู่ 8")).address?.line, "88/2 หมู่ 8", "สนญ ในที่อยู่");
eq(custBranch("COMPANY", "", addr("สาขาวิชาการ 5")).address?.line, "สาขาวิชาการ 5", "คำอื่นที่ขึ้นต้นด้วยสาขาไม่ถูกตัด");
eq(custBranch("COMPANY", "", null), { branch: "สำนักงานใหญ่", address: null }, "ไม่มีที่อยู่");

console.log(`cust-branch: ${n} ข้อผ่าน`);
