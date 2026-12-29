
/*
  Add attemptNumber to Order and allow multiple
  exit attempts for the same strategy level.
*/

-- Drop the old foreign key.
ALTER TABLE `Order`
DROP FOREIGN KEY `Order_strategyLevelId_fkey`;

-- Drop the old unique index.
DROP INDEX `Order_strategyLevelId_role_executionCycle_key`
ON `Order`;

-- Add attempt number.
ALTER TABLE `Order`
ADD COLUMN `attemptNumber` INTEGER NOT NULL DEFAULT 1;

-- Create the new unique index.
CREATE UNIQUE INDEX `Order_strategyLevelId_role_executionCycle_attemptNumber_key`
ON `Order` (`strategyLevelId`, `role`, `executionCycle`, `attemptNumber`);

-- Restore the correct foreign key.
ALTER TABLE `Order`
ADD CONSTRAINT `Order_strategyLevelId_fkey`
FOREIGN KEY (`strategyLevelId`)
REFERENCES `StrategyLevel` (`id`)
ON DELETE RESTRICT
ON UPDATE CASCADE;
