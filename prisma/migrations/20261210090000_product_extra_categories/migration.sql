-- สินค้าอยู่ได้หลายหมวด: หมวดเพิ่มเติม (A = Category, B = Product) — หมวดหลักยังเป็น Product.categoryId
-- CreateTable
CREATE TABLE "_ProductExtraCategory" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ProductExtraCategory_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_ProductExtraCategory_B_index" ON "_ProductExtraCategory"("B");

-- AddForeignKey
ALTER TABLE "_ProductExtraCategory" ADD CONSTRAINT "_ProductExtraCategory_A_fkey" FOREIGN KEY ("A") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProductExtraCategory" ADD CONSTRAINT "_ProductExtraCategory_B_fkey" FOREIGN KEY ("B") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

