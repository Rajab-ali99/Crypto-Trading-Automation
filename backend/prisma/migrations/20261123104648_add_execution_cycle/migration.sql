/*
  Warnings:

  - A unique constraint covering the columns `[strategyId,side,levelNumber,executionCycle]` on the table `StrategyLevel` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE `StrategyLevel` DROP FOREIGN KEY `StrategyLevel_strategyId_fkey`;

-- DropIndex
DROP INDEX `StrategyLevel_strategyId_side_levelNumber_key` ON `StrategyLevel`;

-- AlterTable
ALTER TABLE `StrategyLevel` ADD COLUMN `executionCycle` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `TradingStrategy` ADD COLUMN `executionCycle` INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX `StrategyLevel_strategyId_side_levelNumber_executionCycle_key` ON `StrategyLevel`(`strategyId`, `side`, `levelNumber`, `executionCycle`);

-- AddForeignKey
ALTER TABLE `StrategyLevel`
ADD CONSTRAINT `StrategyLevel_strategyId_fkey`
FOREIGN KEY (`strategyId`)
REFERENCES `TradingStrategy`(`id`)
ON DELETE CASCADE ON UPDATE CASCADE;