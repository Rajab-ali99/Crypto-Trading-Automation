
import prisma from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import strategyEngineService from "./services/strategy-engine.service.js";
import {
  createStrategySchema,
  updateStrategySchema
} from "./strategy.validation.js";
const getConnectedTestnetAccount = async (userId) => {
  const exchangeAccount = await prisma.exchangeAccount.findFirst({
    where: {
      userId,
      exchange: "BINANCE",
      isTestnet: true,
      status: "CONNECTED",
    },
  });

  if (!exchangeAccount) {
    throw new ApiError(
      400,
      "Please connect your Binance Spot Testnet account before creating or starting a strategy."
    );
  }

  return exchangeAccount;
};

const validateCompleteStrategy = (strategyData) => {
  const config = { ...strategyData };

  // Existing database records may contain null TP/SL fields.
  // Treat those as missing values during validation.
  const optionalTpSlFields = [
    "upperTakeProfitMode",
    "upperTakeProfitValue",
    "upperStopLossMode",
    "upperStopLossValue",
    "lowerTakeProfitMode",
    "lowerTakeProfitValue",
    "lowerStopLossMode",
    "lowerStopLossValue",
  ];

  optionalTpSlFields.forEach((field) => {
    if (config[field] === null) {
      config[field] = undefined;
    }
  });

  const result = createStrategySchema.safeParse(config);

  if (!result.success) {
    throw new ApiError(
      400,
      "Invalid strategy configuration",
      result.error.flatten().fieldErrors
    );
  }

  return result.data;
};

export const createStrategy = async (userId, data) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  const validatedData = createStrategySchema.safeParse(data);

  if (!validatedData.success) {
    throw new ApiError(
      400,
      "Invalid strategy data",
      validatedData.error.flatten().fieldErrors
    );
  }

  // Automatically associate the connected Binance Testnet account.
  const exchangeAccount = await getConnectedTestnetAccount(userId);

  const strategy = await prisma.tradingStrategy.create({
    data: {
      userId,
      exchangeAccountId: exchangeAccount.id,

      ...validatedData.data,

      status: "STOPPED",
      upperTriggerStatus: "WAITING",
      lowerTriggerStatus: "WAITING",
    },
  });

  return strategy;
};


export const getUserStrategies = async (userId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  const strategies = await prisma.tradingStrategy.findMany({
    where: {
      userId,
    },

    orderBy: {
      createdAt: "desc",
    },
  });

  return strategies;
};


export const getStrategyById = async (userId, strategyId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  if (!strategyId) {
    throw new ApiError(400, "Strategy ID is required");
  }

  const strategy = await prisma.tradingStrategy.findFirst({
    where: {
      id: strategyId,
      userId,
    },
  });

  if (!strategy) {
    throw new ApiError(404, "Strategy not found");
  }

  return strategy;
};


export const updateStrategy = async (
  userId,
  strategyId,
  data
) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  if (!strategyId) {
    throw new ApiError(400, "Strategy ID is required");
  }

  // Validate incoming update fields
  const validatedData = updateStrategySchema.safeParse(data);

  if (!validatedData.success) {
    throw new ApiError(
      400,
      "Invalid strategy update data",
      validatedData.error.flatten().fieldErrors
    );
  }

  // Find strategy and verify ownership
  const existingStrategy = await prisma.tradingStrategy.findFirst({
    where: {
      id: strategyId,
      userId,
    },
  });

  if (!existingStrategy) {
    throw new ApiError(404, "Strategy not found");
  }

  // Prevent changes while strategy is active
  if (existingStrategy.status !== "STOPPED") {
    throw new ApiError(
      400,
      "Stop the strategy before updating its configuration"
    );
  }

  // Merge existing configuration with incoming changes
  const mergedConfig = {
    ...existingStrategy,
    ...validatedData.data,
  };

  // Validate the complete resulting configuration
  validateCompleteStrategy(mergedConfig);

  // Save only the fields the user actually updated
  const updatedStrategy = await prisma.tradingStrategy.update({
    where: {
      id: strategyId,
    },
    data: validatedData.data,
  });

  return updatedStrategy;
};

export const deleteStrategy = async (userId, strategyId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  if (!strategyId) {
    throw new ApiError(400, "Strategy ID is required");
  }

  // Find strategy and verify ownership
  const strategy = await prisma.tradingStrategy.findFirst({
    where: {
      id: strategyId,
      userId,
    },
  });

  if (!strategy) {
    throw new ApiError(404, "Strategy not found");
  }

  // Only stopped strategies can be deleted
  if (strategy.status !== "STOPPED") {
    throw new ApiError(
      400,
      "Stop the strategy before deleting it"
    );
  }

  // Delete strategy
  await prisma.tradingStrategy.delete({
    where: {
      id: strategyId,
    },
  });

  return true;
};



export const startStrategy = async (userId, strategyId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  if (!strategyId) {
    throw new ApiError(400, "Strategy ID is required");
  }

  const strategy = await prisma.tradingStrategy.findFirst({
    where: {
      id: strategyId,
      userId,
    },
  });

  if (!strategy) {
    throw new ApiError(404, "Strategy not found");
  }
  // Resolve the strategy's connected exchange account.
  let exchangeAccountId = strategy.exchangeAccountId;

  if (exchangeAccountId) {
    const exchangeAccount = await prisma.exchangeAccount.findFirst({
      where: {
        id: exchangeAccountId,
        userId,
        exchange: "BINANCE",
        isTestnet: true,
        status: "CONNECTED",
      },
    });

    if (!exchangeAccount) {
      throw new ApiError(
        400,
        "The strategy's Binance Testnet account is disconnected. Reconnect it before starting."
      );
    }
  } else {
    // Associate existing strategies created before this migration.
    const exchangeAccount = await getConnectedTestnetAccount(userId);

    exchangeAccountId = exchangeAccount.id;

    await prisma.tradingStrategy.update({
      where: { id: strategyId },
      data: { exchangeAccountId },
    });
  }

  strategy.exchangeAccountId = exchangeAccountId;

  if (strategy.status !== "STOPPED" && strategy.status !== "PAUSED") {
    throw new ApiError(
      400,
      "Only stopped or paused strategies can be started"
    );
  }

  if (
    strategy.upperTriggerStatus === "ACTIVATED" &&
    strategy.lowerTriggerStatus === "ACTIVATED"
  ) {
    throw new ApiError(
      400,
      "Both triggers have already been activated"
    );
  }
  const hasValidTpSlConfig = (mode, value) => {
    const numericValue = Number(value);

    if (
      !["FIXED", "PERCENTAGE"].includes(mode) ||
      value === null ||
      value === undefined ||
      !Number.isFinite(numericValue) ||
      numericValue <= 0
    ) {
      return false;
    }

    if (mode === "PERCENTAGE" && numericValue >= 100) {
      return false;
    }

    return true;
  };

  // Validate upper ladder TP/SL
  if (strategy.upperEnabled) {
    const upperConfigValid =
      hasValidTpSlConfig(
        strategy.upperTakeProfitMode,
        strategy.upperTakeProfitValue
      ) &&
      hasValidTpSlConfig(
        strategy.upperStopLossMode,
        strategy.upperStopLossValue
      );

    if (!upperConfigValid) {
      throw new ApiError(
        400,
        "Upper ladder has missing or invalid TP/SL configuration. Update the strategy before starting it."
      );
    }
  }

  // Validate lower ladder TP/SL
  if (strategy.lowerEnabled) {
    const lowerConfigValid =
      hasValidTpSlConfig(
        strategy.lowerTakeProfitMode,
        strategy.lowerTakeProfitValue
      ) &&
      hasValidTpSlConfig(
        strategy.lowerStopLossMode,
        strategy.lowerStopLossValue
      );

    if (!lowerConfigValid) {
      throw new ApiError(
        400,
        "Lower ladder has missing or invalid TP/SL configuration. Update the strategy before starting it."
      );
    }
  }
  const updatedStrategy = await prisma.tradingStrategy.update({
    where: {
      id: strategyId,
    },
    data: {
      status: "RUNNING",
    },
  });

  try {
    await strategyEngineService.registerStrategy(updatedStrategy);
  } catch (error) {
    await prisma.tradingStrategy.update({
      where: {
        id: strategyId,
      },
      data: {
        status: "STOPPED",
      },
    });

    throw new ApiError(
      503,
      `Unable to start market monitoring: ${error.message}`
    );
  }

  return updatedStrategy;
};


export const stopStrategy = async (userId, strategyId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  if (!strategyId) {
    throw new ApiError(400, "Strategy ID is required");
  }

  const result = await prisma.tradingStrategy.updateMany({
    where: {
      id: strategyId,
      userId,
      status: {
        in: ["RUNNING", "PAUSED"],
      },
    },
    data: {
      status: "STOPPED",
    },
  });

  if (result.count === 0) {
    const strategy = await prisma.tradingStrategy.findFirst({
      where: {
        id: strategyId,
        userId,
      },
      select: {
        id: true,
      },
    });

    if (!strategy) {
      throw new ApiError(404, "Strategy not found");
    }

    throw new ApiError(
      400,
      "Only running or paused strategies can be stopped"
    );
  }

  strategyEngineService.unregisterStrategy(strategyId);

  return await prisma.tradingStrategy.findUnique({
    where: {
      id: strategyId,
    },
  });
};



export const resetStrategyTriggers = async (userId, strategyId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  if (!strategyId) {
    throw new ApiError(400, "Strategy ID is required");
  }

  const strategy = await prisma.tradingStrategy.findFirst({
    where: {
      id: strategyId,
      userId,
    },
  });

  if (!strategy) {
    throw new ApiError(404, "Strategy not found");
  }

  if (strategy.status !== "STOPPED") {
    throw new ApiError(
      400,
      "Stop the strategy before resetting its triggers"
    );
  }

  const updatedStrategy = await prisma.tradingStrategy.update({
    where: {
      id: strategyId,
    },
    data: {
      upperTriggerStatus: "WAITING",
      upperActivatedAt: null,

      lowerTriggerStatus: "WAITING",
      lowerActivatedAt: null,

      executionCycle: {
        increment: 1,
      },
    },
  });

  return updatedStrategy;
};

export const getDashboardMonitoring = async (userId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized");
  }

  const strategies = await prisma.tradingStrategy.findMany({
    where: {
      userId,
    },
    select: {
      id: true,
      name: true,
      symbol: true,
      status: true,
      updatedAt: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const summary = {
    total: strategies.length,
    running: 0,
    stopped: 0,
    paused: 0,
    errors: 0,
  };

  const monitoredStrategies = strategies.map((strategy) => {
    summary[strategy.status.toLowerCase()]++;

    return {
      ...strategy,
      engineRegistered:
        strategy.status === "RUNNING"
          ? strategyEngineService.isStrategyRegistered(strategy.id)
          : false,
    };
  });

  return {
    summary,
    strategies: monitoredStrategies,
  };
};



