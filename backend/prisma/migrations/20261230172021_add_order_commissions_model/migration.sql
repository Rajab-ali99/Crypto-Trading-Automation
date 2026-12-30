/*
  Warnings:

  - You are about to drop the column `commissionAmount` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `commissionAsset` on the `Order` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `Order` DROP COLUMN `commissionAmount`,
    DROP COLUMN `commissionAsset`;

-- CreateTable
CREATE TABLE `OrderCommission` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `asset` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(30, 18) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `OrderCommission_orderId_idx`(`orderId`),
    UNIQUE INDEX `OrderCommission_orderId_asset_key`(`orderId`, `asset`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `OrderCommission` ADD CONSTRAINT `OrderCommission_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
