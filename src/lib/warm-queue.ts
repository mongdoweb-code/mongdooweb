// คิวเตรียมหน้าไว้ล่วงหน้า (ส่วนคำนวณล้วน ทดสอบได้): รอให้การบันทึกเงียบก่อน แล้วเปิดทีละหน้า
// บันทึกซ้ำระหว่างรอ/ระหว่างทำ = หยุดรอบเดิมแล้วเริ่มนับใหม่ จึงมีรอบเดียวเสมอ
export type WarmDeps = {
  paths: () => Promise<string[]>;
  open: (path: string) => Promise<void>;
  delayMs: number; // รอหลังบันทึกครั้งล่าสุด
  gapMs: number; // พักระหว่างหน้า ให้ลูกค้าจริงได้คิวก่อน
  onDone?: (r: { opened: number; failed: number; ms: number }) => void;
};

export function createWarmer(d: WarmDeps) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let round = 0;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function run(mine: number) {
    const t0 = Date.now();
    let opened = 0, failed = 0;
    for (const path of await d.paths()) {
      if (mine !== round) return; // มีการบันทึกใหม่ — รอบใหม่จะเริ่มเอง
      await d.open(path).then(() => opened++, () => failed++);
      // ล้มเหลวติดกันตั้งแต่ต้น = เว็บกำลังปิด/ไม่พร้อม ไม่ต้องฝืน
      if (failed >= 5 && !opened) break;
      await sleep(d.gapMs);
    }
    d.onDone?.({ opened, failed, ms: Date.now() - t0 });
  }

  return function schedule() {
    const mine = ++round;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      run(mine).catch((e) => console.error("[warm] เตรียมหน้าไม่สำเร็จ:", e instanceof Error ? e.message : e));
    }, d.delayMs);
    timer.unref?.();
  };
}
