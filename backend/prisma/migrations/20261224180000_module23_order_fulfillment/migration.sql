-- AlterTable
ALTER TABLE "Sale" ADD COLUMN "deliveryFee" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "OnlineOrder"
ADD COLUMN "paymentReference" TEXT,
ADD COLUMN "packed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "courier" TEXT,
ADD COLUMN "trackingReference" TEXT,
ADD COLUMN "saleId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "OnlineOrder_saleId_key" ON "OnlineOrder"("saleId");

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;