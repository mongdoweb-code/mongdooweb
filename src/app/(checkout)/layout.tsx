// หน้าชำระเงินมีหัวเว็บและ CSS ของตัวเอง (ตามต้นแบบ) จึงแยกจากโครงหน้าร้าน · ธีมกลางวัน/กลางคืนใช้ค่าเดียวกับหน้าร้าน
import { SHOP_THEME_BOOT } from "@/lib/shop-theme";
import { getStorefrontExtras } from "@/lib/shop-public";
import { TypographyStyle } from "@/components/TypographyStyle";
import { SelectEnhancer } from "@/components/select-enhancer/SelectEnhancer";
import "./checkout.css";
import "../(shop)/shop-theme.css";
import "@/components/select-enhancer/select-enhancer.css";
import "./checkout-dark.generated.css";
import "@/components/brand-logo/brand-logo.css";

export default async function CheckoutLayout({ children }: LayoutProps<"/">) {
  // ตัวอักษรเดียวกับหน้าร้าน (ตั้งค่า → ตัวอักษร → หน้าร้าน)
  const extras = await getStorefrontExtras();
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SHOP_THEME_BOOT }} />
      <TypographyStyle css={extras.typoCss} url={extras.typoUrl} />
      {extras.gradCss && <style data-gradient>{extras.gradCss}</style>}
      {children}
      <SelectEnhancer variant="shop" />
    </>
  );
}
