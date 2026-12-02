-- สไลด์หน้าแรก: ข้อความจัดรูปแบบ + รูปแบบกล่องข้อความ + ชิดขวา
ALTER TYPE "SlideAlign" ADD VALUE 'RIGHT';
ALTER TABLE "HeroSlide" ADD COLUMN "eyebrowHtml" TEXT,
ADD COLUMN "titleHtml" TEXT,
ADD COLUMN "subtitleHtml" TEXT,
ADD COLUMN "textStyle" JSONB;
