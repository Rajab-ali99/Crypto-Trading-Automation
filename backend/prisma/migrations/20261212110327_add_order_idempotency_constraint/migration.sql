/*
  Warnings:

  - A unique constraint covering the columns `[strategyLevelId,role,executionCycle]` on the table `Order` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX `Order_strategyLevelId_role_executionCycle_key` ON `Order`(`strategyLevelId`, `role`, `executionCycle`);
