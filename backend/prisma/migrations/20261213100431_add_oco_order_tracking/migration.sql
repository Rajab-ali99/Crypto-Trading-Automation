-- AlterTable
ALTER TABLE `Order` ADD COLUMN `clientOrderListId` VARCHAR(191) NULL,
    ADD COLUMN `exchangeOrderListId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `Order_exchangeAccountId_exchangeOrderListId_idx` ON `Order`(`exchangeAccountId`, `exchangeOrderListId`);
