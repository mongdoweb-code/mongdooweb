// กล่องเลือกไฟล์ตามธีม (FileDrop): ไม่มีปุ่ม "Choose File" ของเบราว์เซอร์ · คลิก/Enter เปิดหน้าต่างเลือกไฟล์ · ลากไฟล์มาวาง
// (กรองตาม accept) · แสดงชื่อ/ขนาด/รูปย่อ · ✕ ล้าง · สีตามธีมกลางคืน · หน้าร้าน (แนบสลิป) ใช้แบบเดียวกัน
import { expect, test, type Page } from "@playwright/test";
import { V, login } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/** จำลองลากไฟล์มาวางบนกล่อง */
async function drop(page: Page, sel: string, files: { name: string; type: string; b64: string }[]) {
  await page.locator(sel).evaluate((el, fs) => {
    const dt = new DataTransfer();
    for (const f of fs) dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type }));
    for (const t of ["dragenter", "dragover", "drop"]) el.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, files);
}

test("หลังบ้าน: กล่องเลือกไฟล์ตามธีม — เลือก/ลากวาง/กรองชนิด/ล้าง · ธีมกลางคืน", async ({ page }) => {
  await login(page);
  await page.goto("/admin/settings?tab=all");
  const box = page.locator("#watermark [data-file-drop]" + V);
  await expect(box).toBeVisible();
  // ช่องเดิมของเบราว์เซอร์ถูกซ่อน (เหลือ 1px) แต่ยังเป็นช่องจริงในฟอร์ม
  const inp = box.locator("input[type=file]#watermarkFile");
  expect(await inp.evaluate((e) => [e.getBoundingClientRect().width <= 1, (e as HTMLInputElement).name])).toEqual([true, "watermarkFile"]);
  await expect(box.locator(".fd-zone")).toContainText("เลือกรูป");
  await expect(box.locator(".fd-sub")).toContainText("PNG");
  // คลิกกล่อง = เปิดหน้าต่างเลือกไฟล์
  const chooser = page.waitForEvent("filechooser");
  await box.locator(".fd-zone").click();
  await (await chooser).setFiles({ name: "mark.png", mimeType: "image/png", buffer: PNG });
  // ลายน้ำมีตัวอย่างของตัวเอง (noList) → ไม่มีรายการซ้ำ แต่ input มีไฟล์
  expect(await inp.evaluate((e) => (e as HTMLInputElement).files?.[0]?.name)).toBe("mark.png");
  await expect(box.locator(".fd-list")).toHaveCount(0);

  // ช่องที่แสดงรายการ: เพิ่มรูปผลงาน (หลายไฟล์) — โลโก้ลูกค้าย้ายไปอัปโหลดทันทีที่ /admin/home/clients
  await page.goto("/admin/projects/new");
  const logos = page.locator("[data-file-drop]:has(#newImages)" + V);
  await logos.scrollIntoViewIfNeeded();
  await expect(logos.locator(".fd-btn")).toHaveText("เลือกรูป (ได้หลายรูป)");
  const b64 = PNG.toString("base64");
  await drop(page, "[data-file-drop]:has(#newImages) >> visible=true", [
    { name: "a.png", type: "image/png", b64 },
    { name: "note.txt", type: "text/plain", b64: "aGk=" },
    { name: "b.png", type: "image/png", b64 },
  ]);
  await expect(logos.locator(".fd-item")).toHaveCount(2);
  await expect(logos.locator(".fd-item img.fd-thumb")).toHaveCount(2);
  await expect(logos.locator(".fd-btn")).toHaveText("เลือกแล้ว 2 รูป");
  await expect(logos.locator(".fd-err")).toContainText("ข้ามไฟล์ที่ชนิดไม่ตรง 1 ไฟล์");
  expect(await logos.locator("#newImages").evaluate((e) => Array.from((e as HTMLInputElement).files ?? []).map((f) => f.name))).toEqual(["a.png", "b.png"]);
  // ไฟล์ชนิดผิดล้วน → ไม่เปลี่ยนไฟล์ที่เลือก
  await drop(page, "[data-file-drop]:has(#newImages) >> visible=true", [{ name: "x.pdf", type: "application/pdf", b64: "JVBERg==" }]);
  await expect(logos.locator(".fd-err")).toContainText("ไฟล์ชนิดนี้ใช้ไม่ได้");
  await expect(logos.locator(".fd-item")).toHaveCount(2);
  // ล้าง
  await logos.locator("[data-file-clear]").click();
  await expect(logos.locator(".fd-item")).toHaveCount(0);
  expect(await logos.locator("#newImages").evaluate((e) => (e as HTMLInputElement).files?.length)).toBe(0);
  // คีย์บอร์ด: โฟกัสที่ช่องจริง → กรอบโฟกัสบนกล่อง
  await logos.locator("#newImages").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  expect(await logos.locator(".fd-zone").evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("solid");

  // ธีมกลางคืน: พื้นกล่องเป็นสีเข้ม
  await page.context().addCookies([{ name: "mdw_admin_theme", value: "dark", url: page.url() }]);
  await page.reload();
  const bg = await page.locator("[data-file-drop]:has(#newImages) .fd-zone" + V).evaluate((e) => getComputedStyle(e).backgroundColor);
  const [r, g, b] = (bg.match(/[\d.]+/g) ?? []).map(Number);
  expect(r + g + b).toBeLessThan(200 * 3 / 2);
});
