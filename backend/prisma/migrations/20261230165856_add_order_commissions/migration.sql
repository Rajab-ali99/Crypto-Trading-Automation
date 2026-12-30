-- AlterTable
ALTER TABLE `Order` ADD COLUMN `commissionAmount` DECIMAL(30, 18) NULL,
    ADD COLUMN `commissionAsset` VARCHAR(191) NULL;
