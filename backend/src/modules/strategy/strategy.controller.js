
import asyncHandler from "../../utils/asyncHandler.js";
import * as strategyService from "./strategy.service.js";

// Create strategy
export const createStrategy = asyncHandler(
  async (req, res) => {
    const strategy = await strategyService.createStrategy(
      req.user.id,
      req.body
    );

    res.status(201).json({
      success: true,
      message: "Strategy created successfully",
      data: {
        strategy,
      },
    });
  }
);
 
// Get all user strategies
export const getUserStrategies = asyncHandler(
  async (req, res) => {
    const strategies =
      await strategyService.getUserStrategies(
        req.user.id
      );

    res.status(200).json({
      success: true,
      message: "Strategies fetched successfully",
      data: {
        strategies,
      },
    });
  }
);

// Get strategy by ID
export const getStrategyById = asyncHandler(
  async (req, res) => {
    const strategy =
      await strategyService.getStrategyById(
        req.user.id,
        req.params.strategyId
      );

    res.status(200).json({
      success: true,
      message: "Strategy fetched successfully",
      data: {
        strategy,
      },
    });
  }
);

// Update strategy
export const updateStrategy = asyncHandler(
  async (req, res) => {
    const strategy =
      await strategyService.updateStrategy(
        req.user.id,
        req.params.strategyId,
        req.body
      );

    res.status(200).json({
      success: true,
      message: "Strategy updated successfully",
      data: {
        strategy,
      },
    });
  }
);

// Delete strategy
export const deleteStrategy = asyncHandler(
  async (req, res) => {
    await strategyService.deleteStrategy(
      req.user.id,
      req.params.strategyId
    );

    res.status(200).json({
      success: true,
      message: "Strategy deleted successfully",
    });
  }
);

// Start strategy
export const startStrategy = asyncHandler(
  async (req, res) => {
    const strategy =
      await strategyService.startStrategy(
        req.user.id,
        req.params.strategyId
      );

    res.status(200).json({
      success: true,
      message: "Strategy started successfully",
      data: {
        strategy,
      },
    });
  }
);

// Stop strategy
export const stopStrategy = asyncHandler(
  async (req, res) => {
    const strategy =
      await strategyService.stopStrategy(
        req.user.id,
        req.params.strategyId
      );

    res.status(200).json({
      success: true,
      message: "Strategy stopped successfully",
      data: {
        strategy,
      },
    });
  }
);

// Reset strategy triggers
export const resetStrategyTriggers = asyncHandler(
  async (req, res) => {
    const strategy =
      await strategyService.resetStrategyTriggers(
        req.user.id,
        req.params.strategyId
      );

    res.status(200).json({
      success: true,
      message: "Strategy triggers reset successfully",
      data: {
        strategy,
      },
    });
  }
);

// Get dashboard bot monitoring
export const getDashboardMonitoring = asyncHandler(
  async (req, res) => {
    const monitoring =
      await strategyService.getDashboardMonitoring(req.user.id);

    res.status(200).json({
      success: true,
      message: "Dashboard bot monitoring fetched successfully",
      data: monitoring,
    });
  }
);
