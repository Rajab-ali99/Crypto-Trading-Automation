-- AlterTable
ALTER TABLE `StrategyLevel` ADD COLUMN `stopLossPrice` DECIMAL(30, 12) NULL,
    ADD COLUMN `takeProfitPrice` DECIMAL(30, 12) NULL;

-- AlterTable
ALTER TABLE `TradingStrategy` ADD COLUMN `lowerStopLossMode` ENUM('FIXED', 'PERCENTAGE') NULL,
    ADD COLUMN `lowerStopLossValue` DECIMAL(30, 12) NULL,
    ADD COLUMN `lowerTakeProfitMode` ENUM('FIXED', 'PERCENTAGE') NULL,
    ADD COLUMN `lowerTakeProfitValue` DECIMAL(30, 12) NULL,
    ADD COLUMN `upperStopLossMode` ENUM('FIXED', 'PERCENTAGE') NULL,
    ADD COLUMN `upperStopLossValue` DECIMAL(30, 12) NULL,
    ADD COLUMN `upperTakeProfitMode` ENUM('FIXED', 'PERCENTAGE') NULL,
    ADD COLUMN `upperTakeProfitValue` DECIMAL(30, 12) NULL;
