-- CreateTable
CREATE TABLE `Order` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `strategyId` VARCHAR(191) NOT NULL,
    `strategyLevelId` VARCHAR(191) NOT NULL,
    `exchangeAccountId` VARCHAR(191) NOT NULL,
    `role` ENUM('ENTRY', 'TAKE_PROFIT', 'STOP_LOSS') NOT NULL,
    `type` ENUM('LIMIT', 'MARKET', 'STOP_LOSS_LIMIT', 'TAKE_PROFIT_LIMIT') NOT NULL,
    `side` ENUM('BUY', 'SELL') NOT NULL,
    `status` ENUM('PENDING', 'NEW', 'PARTIALLY_FILLED', 'FILLED', 'CANCELED', 'REJECTED', 'EXPIRED', 'UNKNOWN') NOT NULL DEFAULT 'PENDING',
    `clientOrderId` VARCHAR(191) NOT NULL,
    `exchangeOrderId` VARCHAR(191) NULL,
    `price` DECIMAL(30, 12) NULL,
    `stopPrice` DECIMAL(30, 12) NULL,
    `quantity` DECIMAL(30, 12) NOT NULL,
    `executedQuantity` DECIMAL(30, 12) NOT NULL DEFAULT 0,
    `executedQuoteQty` DECIMAL(30, 12) NOT NULL DEFAULT 0,
    `submittedAt` DATETIME(3) NULL,
    `filledAt` DATETIME(3) NULL,
    `canceledAt` DATETIME(3) NULL,
    `executionCycle` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Order_clientOrderId_key`(`clientOrderId`),
    INDEX `Order_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `Order_strategyId_role_idx`(`strategyId`, `role`),
    INDEX `Order_strategyLevelId_role_idx`(`strategyLevelId`, `role`),
    INDEX `Order_exchangeAccountId_status_idx`(`exchangeAccountId`, `status`),
    UNIQUE INDEX `Order_exchangeAccountId_exchangeOrderId_key`(`exchangeAccountId`, `exchangeOrderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_strategyId_fkey` FOREIGN KEY (`strategyId`) REFERENCES `TradingStrategy`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_strategyLevelId_fkey` FOREIGN KEY (`strategyLevelId`) REFERENCES `StrategyLevel`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_exchangeAccountId_fkey` FOREIGN KEY (`exchangeAccountId`) REFERENCES `ExchangeAccount`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
