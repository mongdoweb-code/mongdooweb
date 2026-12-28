// คิวเตรียมหน้าไว้ล่วงหน้า (src/lib/warm-queue.ts)
import assert from "node:assert/strict";
import { createWarmer } from "../../src/lib/warm-queue";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const make = (n: number, fail: (i: number) => boolean = () => false) => {
  const log: string[] = [], done: { opened: number; failed: number }[] = [];
  let busy = 0, peak = 0, calls = 0;
  const schedule = createWarmer({
    delayMs: 30, gapMs: 5,
    paths: async () => Array.from({ length: n }, (_, i) => `/p${i}`),
    open: async (p) => { peak = Math.max(peak, ++busy); await sleep(2); busy--; log.push(p); if (fail(calls++)) throw new Error("x"); },
    onDone: (r) => done.push(r),
  });
  return { schedule, log, done, peak: () => peak };
};

async function main() {
  const keep = setInterval(() => {}, 1000); // ตัวจับเวลาในคิวไม่ยื้อโปรแกรม (unref)
  const a = make(5); a.schedule(); a.schedule(); a.schedule(); await sleep(300);
  assert.deepEqual(a.log, ["/p0", "/p1", "/p2", "/p3", "/p4"], "บันทึกติดกันหลายครั้ง = ทำรอบเดียว");
  assert.equal(a.peak(), 1, "เปิดทีละหน้า");
  assert.equal(a.done.length, 1);

  const b = make(20); b.schedule(); await sleep(70); const before = b.log.length; b.schedule(); await sleep(700);
  assert.ok(before > 0 && before < 20, "ถูกขัดกลางทาง");
  assert.equal(b.done.length, 1, "รอบเก่าหยุด รอบใหม่จบ");
  assert.equal(b.log.slice(-20).join(), Array.from({ length: 20 }, (_, i) => `/p${i}`).join(), "รอบใหม่ครบทุกหน้า");

  const c = make(20, () => true); c.schedule(); await sleep(300);
  assert.equal(c.log.length, 5, "ล้มเหลวติดกัน = หยุด");
  const d = make(6, (i) => i === 2); d.schedule(); await sleep(300);
  assert.equal(d.done[0].opened, 5); assert.equal(d.done[0].failed, 1);
  clearInterval(keep);
  console.log("warm-queue ok");
}
main().catch((e) => { console.error(e); process.exit(1); });
