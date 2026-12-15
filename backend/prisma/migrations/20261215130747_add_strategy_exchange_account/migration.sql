-- AlterTable
ALTER TABLE `TradingStrategy` ADD COLUMN `exchangeAccountId` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `TradingStrategy` ADD CONSTRAINT `TradingStrategy_exchangeAccountId_fkey` FOREIGN KEY (`exchangeAccountId`) REFERENCES `ExchangeAccount`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
