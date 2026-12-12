
import prisma from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import Decimal from "decimal.js";
import {
    getExchangeAdapterForUser,
} from "../exchange/exchange.service.js";

// Prepare and validate an entry order's execution context.
// This function does NOT submit an order to Binance.
export const prepareEntryOrderContext = async ({
    userId,
    strategyId,
    strategyLevelId,
    exchangeAccountId,
}) => {
    if (!userId) {
        throw new ApiError(401, "Unauthorized");
    }

    // 1. Find the user's strategy and its requested level.
    const strategy = await prisma.tradingStrategy.findFirst({
        where: {
            id: strategyId,
            userId,
        },
        include: {
            levels: {
                where: {
                    id: strategyLevelId,
                },
            },
        },
    });

    if (!strategy) {
        throw new ApiError(404, "Strategy not found");
    }

    // 2. Ensure the strategy is running.
    if (strategy.status !== "RUNNING") {
        throw new ApiError(
            400,
            "Strategy must be running to execute orders"
        );
    }

    const level = strategy.levels[0];

    if (!level) {
        throw new ApiError(
            404,
            "Strategy level not found"
        );
    }

    // 3. Ensure the level belongs to the current execution cycle.
    if (level.executionCycle !== strategy.executionCycle) {
        throw new ApiError(
            400,
            "Strategy level belongs to an outdated execution cycle"
        );
    }

    // 4. Verify that the corresponding trigger has activated.
    const triggerStatus =
        level.side === "BUY"
            ? strategy.upperTriggerStatus
            : strategy.lowerTriggerStatus;

    if (triggerStatus !== "ACTIVATED") {
        throw new ApiError(
            400,
            "The corresponding strategy trigger has not activated"
        );
    }

    // 5. Prevent duplicate entry orders for this level and cycle.
    const existingOrder = await prisma.order.findFirst({
        where: {
            strategyLevelId: level.id,
            executionCycle: strategy.executionCycle,
            role: "ENTRY",
        },
    });

    if (existingOrder) {
        throw new ApiError(
            409,
            "An entry order already exists for this strategy level and execution cycle"
        );
    }

    // 6. Retrieve the user's exchange adapter securely.
    const {
        adapter,
        exchangeAccount,
    } = await getExchangeAdapterForUser(
        userId,
        exchangeAccountId
    );

    return {
        adapter,
        exchangeAccount,
        strategy,
        level,
    };
};

// Fetch and validate Binance trading rules for a strategy's symbol.
export const getValidatedSymbolInfo = async ({
  adapter,
  symbol,
}) => {
  if (!adapter || !symbol) {
    throw new ApiError(400, "Exchange adapter and symbol are required");
  }

  let symbolInfo;

  try {
    symbolInfo = await adapter.getSymbolInfo(symbol);
  } catch (error) {
    throw new ApiError(
      400,
      error.message || "Unable to fetch symbol trading rules"
    );
  }

  if (symbolInfo.status !== "TRADING") {
    throw new ApiError(
      400,
      `${symbol} is not currently available for trading`
    );
  }

  if (!symbolInfo.priceFilter || !symbolInfo.lotSize) {
    throw new ApiError(
      400,
      `Trading rules are incomplete for ${symbol}`
    );
  }

  return symbolInfo;
};

// Calculate a Binance-compliant order quantity.
export const calculateOrderQuantity = ({
  quoteAllocation,
  entryPrice,
  symbolInfo,
}) => {
  const allocation = new Decimal(quoteAllocation);
  const price = new Decimal(entryPrice);

  if (!allocation.isFinite() || allocation.lte(0)) {
    throw new ApiError(400, "Invalid quote allocation");
  }

  if (!price.isFinite() || price.lte(0)) {
    throw new ApiError(400, "Invalid entry price");
  }

  const { lotSize, priceFilter, minNotional } = symbolInfo;

  const stepSize = new Decimal(lotSize.stepSize);
  const minQty = new Decimal(lotSize.minQty);
  const maxQty = new Decimal(lotSize.maxQty);
  const tickSize = new Decimal(priceFilter.tickSize);

  // Ensure entry price follows Binance's price increment.
  if (!price.div(tickSize).isInteger()) {
    throw new ApiError(
      400,
      `Entry price must follow tick size ${tickSize.toString()}`
    );
  }

  // Convert quote allocation into base-asset quantity.
  const rawQuantity = allocation.div(price);

  // Round quantity DOWN to Binance's allowed step size.
  const quantity = rawQuantity
    .div(stepSize)
    .floor()
    .mul(stepSize);

  if (quantity.lt(minQty)) {
    throw new ApiError(
      400,
      `Order quantity is below minimum quantity ${minQty.toString()}`
    );
  }

  if (quantity.gt(maxQty)) {
    throw new ApiError(
      400,
      `Order quantity exceeds maximum quantity ${maxQty.toString()}`
    );
  }

  // Calculate actual order value after quantity rounding.
  const notional = quantity.mul(price);

  if (
    minNotional !== null &&
    notional.lt(new Decimal(minNotional))
  ) {
    throw new ApiError(
      400,
      `Order value must be at least ${minNotional}`
    );
  }

  return {
    quantity: quantity.toFixed(),
    price: price.toFixed(),
    notional: notional.toFixed(),
  };
};

// Verify that the user has sufficient free balance for an order.
export const validateOrderBalance = async ({
  adapter,
  side,
  symbolInfo,
  quantity,
  notional,
}) => {
  if (!adapter || !symbolInfo) {
    throw new ApiError(400, "Exchange adapter and symbol info are required");
  }

  if (!["BUY", "SELL"].includes(side)) {
    throw new ApiError(400, "Invalid order side");
  }

  let balances;

  try {
    balances = await adapter.getBalances();
  } catch (error) {
    throw new ApiError(
      400,
      error.message || "Unable to fetch exchange balances"
    );
  }

  // BUY requires quote asset; SELL requires base asset.
  const requiredAsset =
    side === "BUY"
      ? symbolInfo.quoteAsset
      : symbolInfo.baseAsset;

  const requiredAmount = new Decimal(
    side === "BUY" ? notional : quantity
  );

  const assetBalance = balances.find(
    (balance) => balance.asset === requiredAsset
  );

  const availableBalance = new Decimal(
    assetBalance?.free ?? "0"
  );

  if (availableBalance.lt(requiredAmount)) {
    throw new ApiError(
      400,
      `Insufficient ${requiredAsset} balance. Required: ${requiredAmount.toFixed()}, Available: ${availableBalance.toFixed()}`
    );
  }

  return {
    asset: requiredAsset,
    required: requiredAmount.toFixed(),
    available: availableBalance.toFixed(),
    sufficient: true,
  };
};

export const prepareEntryOrder = async ({
  userId,
  strategyId,
  strategyLevelId,
  exchangeAccountId,
}) => {
  // 1. Validate strategy, level, trigger and execution cycle.
  const context = await prepareEntryOrderContext({
    userId,
    strategyId,
    strategyLevelId,
    exchangeAccountId,
  });

  const { adapter, exchangeAccount, strategy, level } = context;

  // 2. Fetch and validate symbol trading rules.
  const symbolInfo = await getValidatedSymbolInfo({
    adapter,
    symbol: strategy.symbol,
  });

  // 3. Calculate a Binance-compliant quantity.
  const orderCalculation = calculateOrderQuantity({
    quoteAllocation: level.amount.toString(),
    entryPrice: level.price.toString(),
    symbolInfo,
  });

  // 4. Verify the required exchange balance.
  const balanceCheck = await validateOrderBalance({
    adapter,
    side: level.side,
    symbolInfo,
    quantity: orderCalculation.quantity,
    notional: orderCalculation.notional,
  });

  // 5. Return the complete prepared execution context.
  return {
    strategyId: strategy.id,
    strategyLevelId: level.id,
    exchangeAccountId: exchangeAccount.id,

    symbol: symbolInfo.symbol,
    side: level.side,

    orderType: "LIMIT",
    price: orderCalculation.price,
    quantity: orderCalculation.quantity,
    notional: orderCalculation.notional,

    baseAsset: symbolInfo.baseAsset,
    quoteAsset: symbolInfo.quoteAsset,

    balanceCheck,

    executionCycle: strategy.executionCycle,
  };
};
