-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `emailVerified` BOOLEAN NOT NULL DEFAULT false,
    `emailVerifiedAt` DATETIME(3) NULL,
    `role` ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER',
    `status` ENUM('ACTIVE', 'SUSPENDED', 'BANNED') NOT NULL DEFAULT 'ACTIVE',
    `plan` ENUM('FREE', 'PRO') NOT NULL DEFAULT 'FREE',
    `trialStartedAt` DATETIME(3) NULL,
    `trialEndsAt` DATETIME(3) NULL,
    `timezone` VARCHAR(191) NOT NULL DEFAULT 'UTC',
    `currency` VARCHAR(191) NOT NULL DEFAULT 'USD',
    `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    INDEX `User_status_idx`(`status`),
    INDEX `User_plan_idx`(`plan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Otp` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `otp` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Otp_email_idx`(`email`),
    INDEX `Otp_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExchangeAccount` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `exchange` ENUM('BINANCE') NOT NULL,
    `apiKeyEncrypted` TEXT NOT NULL,
    `apiSecretEncrypted` TEXT NOT NULL,
    `status` ENUM('CONNECTED', 'DISCONNECTED', 'ERROR') NOT NULL DEFAULT 'CONNECTED',
    `isTestnet` BOOLEAN NOT NULL DEFAULT true,
    `lastConnectedAt` DATETIME(3) NULL,
    `lastError` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ExchangeAccount_userId_idx`(`userId`),
    UNIQUE INDEX `ExchangeAccount_userId_exchange_isTestnet_key`(`userId`, `exchange`, `isTestnet`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TradingStrategy` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `symbol` VARCHAR(191) NOT NULL,
    `referencePrice` DECIMAL(30, 12) NOT NULL,
    `activeReferencePrice` DECIMAL(30, 12) NULL,
    `upperEnabled` BOOLEAN NOT NULL DEFAULT true,
    `upperTrigger` DECIMAL(30, 12) NOT NULL,
    `upperOrderCount` INTEGER NOT NULL,
    `upperSpacingMode` ENUM('FIXED', 'PERCENTAGE') NOT NULL,
    `upperSpacingValue` DECIMAL(30, 12) NOT NULL,
    `upperCapital` DECIMAL(30, 12) NOT NULL,
    `upperTriggerStatus` ENUM('WAITING', 'ACTIVATED') NOT NULL DEFAULT 'WAITING',
    `upperActivatedAt` DATETIME(3) NULL,
    `lowerEnabled` BOOLEAN NOT NULL DEFAULT true,
    `lowerTrigger` DECIMAL(30, 12) NOT NULL,
    `lowerOrderCount` INTEGER NOT NULL,
    `lowerSpacingMode` ENUM('FIXED', 'PERCENTAGE') NOT NULL,
    `lowerSpacingValue` DECIMAL(30, 12) NOT NULL,
    `lowerCapital` DECIMAL(30, 12) NOT NULL,
    `lowerTriggerStatus` ENUM('WAITING', 'ACTIVATED') NOT NULL DEFAULT 'WAITING',
    `lowerActivatedAt` DATETIME(3) NULL,
    `status` ENUM('STOPPED', 'RUNNING', 'PAUSED', 'ERROR') NOT NULL DEFAULT 'STOPPED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TradingStrategy_userId_idx`(`userId`),
    INDEX `TradingStrategy_symbol_status_idx`(`symbol`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StrategyLevel` (
    `id` VARCHAR(191) NOT NULL,
    `strategyId` VARCHAR(191) NOT NULL,
    `side` ENUM('BUY', 'SELL') NOT NULL,
    `levelNumber` INTEGER NOT NULL,
    `price` DECIMAL(30, 12) NOT NULL,
    `amount` DECIMAL(30, 12) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StrategyLevel_strategyId_idx`(`strategyId`),
    UNIQUE INDEX `StrategyLevel_strategyId_side_levelNumber_key`(`strategyId`, `side`, `levelNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ExchangeAccount` ADD CONSTRAINT `ExchangeAccount_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TradingStrategy` ADD CONSTRAINT `TradingStrategy_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StrategyLevel` ADD CONSTRAINT `StrategyLevel_strategyId_fkey` FOREIGN KEY (`strategyId`) REFERENCES `TradingStrategy`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
