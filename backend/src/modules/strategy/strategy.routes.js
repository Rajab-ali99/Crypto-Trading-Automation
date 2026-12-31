
import express from "express";

import authenticate from "../../middleware/auth.middleware.js";
import * as strategyController from "./strategy.controller.js";

const router = express.Router();

// Create strategy
router.post(
  "/create",
  authenticate,
  strategyController.createStrategy
);

// Get all user strategies
router.get(
  "/",
  authenticate,
  strategyController.getUserStrategies
);

// Get strategy by ID
router.get(
  "/:strategyId",
  authenticate,
  strategyController.getStrategyById
);

// Update strategy
router.patch(
  "/:strategyId",
  authenticate,
  strategyController.updateStrategy
);

// Delete strategy
router.delete(
  "/:strategyId",
  authenticate,
  strategyController.deleteStrategy
);

// Start strategy
router.patch(
  "/:strategyId/start",
  authenticate,
  strategyController.startStrategy
);

// Stop strategy
router.patch(
  "/:strategyId/stop",
  authenticate,
  strategyController.stopStrategy
);

// Reset strategy triggers
router.patch(
  "/:strategyId/reset-triggers",
  authenticate,
  strategyController.resetStrategyTriggers
);

// Dashboard bot monitoring
router.get(
  "/dashboard/monitoring",
  authenticate,
  strategyController.getDashboardMonitoring
);

export default router;
