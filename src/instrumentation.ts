// รันครั้งเดียวตอนเปิดเซิร์ฟเวอร์: เตรียมหน้าหน้าร้านที่ build เตรียมให้ไม่ได้ (ชื่อลิงก์ยาว) — ดู src/lib/warm-pages.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { warmPages } = await import("@/lib/warm-pages");
    warmPages();
  }
}
