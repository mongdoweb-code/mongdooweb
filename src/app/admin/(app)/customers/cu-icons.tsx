// ไอคอนหน้าลูกค้า = ชุดเดียวกับการ์ดสรุปหลังบ้าน (_components/StatIcon.tsx)
import { StatGlyph, StatIcon } from "../../_components/StatIcon";

export const CuIcon = StatIcon;
export const CuGlyph = ({ k }: { k: string }) => <StatGlyph k={k} className="cux-g-ic" />;
