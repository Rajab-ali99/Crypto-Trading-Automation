
import prisma from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import Decimal from "decimal.js";
import { randomBytes } from "node:crypto";
import {
    getExchangeAdapterForUser,
} from "../exchange/exchange.service.js";
import { classifyBinanceError } from "../exchange/adapters/binance-error.util.js";



const syncOrderCommissions = async ({
    adapter,
    symbol,
    exchangeOrderId,
    orderId,
}) => {
    try {
        if (
            !adapter ||
            !symbol ||
            exchangeOrderId == null ||
            !orderId
        ) {
            return [];
        }

        // 1. Retrieve executions for this Binance order.
        const trades = await adapter.getMyTrades({
            symbol,
            orderId: exchangeOrderId,
        });

        if (!Array.isArray(trades) || trades.length === 0) {
            return [];
        }

        // 2. Aggregate commission amounts by asset.
        const commissions = new Map();

        for (const trade of trades) {
            if (
                trade.orderId != null &&
                String(trade.orderId) !== String(exchangeOrderId)
            ) {
                continue;
            }

            if (
                trade.commission == null ||
                !trade.commissionAsset
            ) {
                continue;
            }

            const amount = new Decimal(trade.commission);

            if (!amount.isFinite() || amount.lt(0)) {
                continue;
            }

            const asset = trade.commissionAsset;

            commissions.set(
                asset,
                (commissions.get(asset) || new Decimal(0)).plus(amount)
            );
        }

        // 3. Save each asset separately.
        const savedCommissions = [];

        for (const [asset, amount] of commissions.entries()) {
            const saved = await prisma.orderCommission.upsert({
                where: {
                    orderId_asset: {
                        orderId,
                        asset,
                    },
                },
                create: {
                    orderId,
                    asset,
                    amount: amount.toFixed(),
                },
                update: {
                    amount: amount.toFixed(),
                },
            });

            savedCommissions.push(saved);
        }

        return savedCommissions;
    } catch (error) {
        // Commission synchronization should not interrupt order execution.
        console.warn(
            `Unable to synchronize commissions for order ${exchangeOrderId}:`,
            error.message
        );

        return [];
    }
};



const markOcoPairUnknown = async (ocoOrders) => {
    const eligibleOrders = ocoOrders.filter(
        (order) => ["PENDING", "UNKNOWN"].includes(order.status)
    );

    if (eligibleOrders.length === 0) {
        return;
    }

    await prisma.order.updateMany({
        where: {
            id: {
                in: eligibleOrders.map((order) => order.id),
            },
            status: {
                in: ["PENDING", "UNKNOWN"],
            },
        },
        data: {
            status: "UNKNOWN",
        },
    });
};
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

    // Ensure the selected exchange account belongs to this strategy.
    if (strategy.exchangeAccountId !== exchangeAccountId) {
        throw new ApiError(
            403,
            "Exchange account does not belong to this strategy"
        );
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

// Validate and calculate TP/SL prices for a Binance OCO exit.



export const calculateOcoExitPrices = ({
    entrySide,
    takeProfitPrice,
    stopLossPrice,
    marketPrice,
    symbolInfo,
}) => {
    if (!["BUY", "SELL"].includes(entrySide)) {
        throw new ApiError(400, "Invalid entry side");
    }

    if (!symbolInfo?.priceFilter?.tickSize) {
        throw new ApiError(400, "Symbol tick size is unavailable");
    }

    const tickSize = new Decimal(symbolInfo.priceFilter.tickSize);
    const market = new Decimal(marketPrice);
    const takeProfit = new Decimal(takeProfitPrice);
    const stopLoss = new Decimal(stopLossPrice);

    if (
        !tickSize.isFinite() ||
        tickSize.lte(0) ||
        !market.isFinite() ||
        market.lte(0) ||
        !takeProfit.isFinite() ||
        takeProfit.lte(0) ||
        !stopLoss.isFinite() ||
        stopLoss.lte(0)
    ) {
        throw new ApiError(400, "Invalid OCO price values");
    }

    const roundToTick = (price) =>
        price
            .div(tickSize)
            .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
            .mul(tickSize);

    const roundedTakeProfit = roundToTick(takeProfit);
    const roundedStopLoss = roundToTick(stopLoss);

    // Validate the configured TP/SL relationship.
    if (entrySide === "BUY") {
        if (!roundedTakeProfit.gt(roundedStopLoss)) {
            throw new ApiError(
                400,
                "BUY entry Take Profit must be above Stop Loss"
            );
        }
    }

    if (entrySide === "SELL") {
        if (!roundedTakeProfit.lt(roundedStopLoss)) {
            throw new ApiError(
                400,
                "SELL entry Take Profit must be below Stop Loss"
            );
        }
    }

    let triggeredExit = null;

    if (entrySide === "BUY") {
        if (market.lte(roundedStopLoss)) {
            triggeredExit = "STOP_LOSS";
        } else if (market.gte(roundedTakeProfit)) {
            triggeredExit = "TAKE_PROFIT";
        }
    }

    if (entrySide === "SELL") {
        if (market.gte(roundedStopLoss)) {
            triggeredExit = "STOP_LOSS";
        } else if (market.lte(roundedTakeProfit)) {
            triggeredExit = "TAKE_PROFIT";
        }
    }

    return {
        exitSide: entrySide === "BUY" ? "SELL" : "BUY",

        takeProfitPrice: roundedTakeProfit.toFixed(),
        stopLossPrice: roundedStopLoss.toFixed(),

        marketPrice: market.toFixed(),
        tickSize: tickSize.toFixed(),

        requiresMarketExit: triggeredExit !== null,
        triggeredExit,
    };
};




// Calculate a safe OCO quantity using the confirmed entry fill
// and the exchange's available free balance.

export const calculateOcoExitQuantity = async ({
    adapter,
    entrySide,
    executedQuantity,
    ocoPrices,
    symbolInfo,
}) => {
    if (!adapter || !symbolInfo || !ocoPrices) {
        throw new ApiError(
            400,
            "Adapter, symbol info and OCO prices are required"
        );
    }

    if (!["BUY", "SELL"].includes(entrySide)) {
        throw new ApiError(400, "Invalid entry side");
    }

    const filledQuantity = new Decimal(executedQuantity);

    if (!filledQuantity.isFinite() || filledQuantity.lte(0)) {
        throw new ApiError(
            400,
            "No confirmed entry quantity is available for OCO exits"
        );
    }

    const { lotSize } = symbolInfo;

    if (
        !lotSize?.stepSize ||
        !lotSize?.minQty ||
        !lotSize?.maxQty
    ) {
        throw new ApiError(
            400,
            "Binance LOT_SIZE filter information is incomplete"
        );
    }

    const stepSize = new Decimal(lotSize.stepSize);
    const minQty = new Decimal(lotSize.minQty);
    const maxQty = new Decimal(lotSize.maxQty);

    if (stepSize.lte(0)) {
        throw new ApiError(
            400,
            "Invalid Binance quantity step size"
        );
    }

    // 1. Round the executed quantity DOWN to Binance's step size.
    const quantity = filledQuantity
        .div(stepSize)
        .floor()
        .mul(stepSize);

    if (quantity.lte(0)) {
        throw new ApiError(
            400,
            "Executed quantity is below Binance's quantity precision"
        );
    }

    // Never silently leave part of the executed entry unprotected.
    if (!quantity.eq(filledQuantity)) {
        throw new ApiError(
            400,
            "Executed quantity does not match Binance LOT_SIZE precision. Full exit protection cannot be guaranteed."
        );
    }

    if (quantity.lt(minQty)) {
        throw new ApiError(
            400,
            `OCO quantity is below Binance minimum quantity ${minQty.toString()}`
        );
    }

    if (quantity.gt(maxQty)) {
        throw new ApiError(
            400,
            `OCO quantity exceeds Binance maximum quantity ${maxQty.toString()}`
        );
    }

    // 2. Fetch current free balances.
    let balances;

    try {
        balances = await adapter.getBalances();
    } catch (error) {
        throw new ApiError(
            502,
            "Unable to fetch balances for OCO exit validation"
        );
    }

    // 3. Determine the asset required for the OCO exit.
    const requiredAsset =
        entrySide === "BUY"
            ? symbolInfo.baseAsset
            : symbolInfo.quoteAsset;

    const assetBalance = balances.find(
        (balance) => balance.asset === requiredAsset
    );

    const availableBalance = new Decimal(
        assetBalance?.free ?? "0"
    );

    // 4. Calculate the full balance required.
    let requiredBalance;

    if (entrySide === "BUY") {
        // BUY entry -> SELL OCO.
        // The complete executed base quantity must be available.
        requiredBalance = quantity;
    } else {
        // SELL entry -> BUY OCO.
        // Ensure enough quote currency for the more expensive leg.
        const marketPrice = new Decimal(ocoPrices.marketPrice);
        const stopLossPrice = new Decimal(ocoPrices.stopLossPrice);

        const highestEstimatedBuyPrice = Decimal.max(
            marketPrice,
            stopLossPrice
        );

        requiredBalance = quantity.mul(highestEstimatedBuyPrice);
    }

    if (availableBalance.lt(requiredBalance)) {
        throw new ApiError(
            400,
            `Insufficient ${requiredAsset} balance for full OCO protection. Required: ${requiredBalance.toString()}, available: ${availableBalance.toString()}.`
        );
    }

    // 5. Validate minimum notional for both OCO legs.
    const minNotional = symbolInfo.minNotional;

    if (minNotional !== null && minNotional !== undefined) {
        const minimumValue = new Decimal(minNotional);

        const takeProfitNotional = quantity.mul(
            new Decimal(ocoPrices.takeProfitPrice)
        );

        const stopLossNotional = quantity.mul(
            new Decimal(ocoPrices.stopLossPrice)
        );

        if (
            takeProfitNotional.lt(minimumValue) ||
            stopLossNotional.lt(minimumValue)
        ) {
            throw new ApiError(
                400,
                `OCO exit notional must satisfy Binance minimum notional ${minimumValue.toString()} on both legs`
            );
        }
    }

    return {
        quantity: quantity.toFixed(),
        filledQuantity: filledQuantity.toFixed(),
        availableBalance: availableBalance.toFixed(),
        requiredBalance: requiredBalance.toFixed(),
        requiredAsset,
        exitSide: entrySide === "BUY" ? "SELL" : "BUY",
        balanceCheck: true,
    };
};


export const calculateMarketExitQuantity = async ({
    adapter,
    entrySide,
    executedQuantity,
    marketPrice,
    symbolInfo,
}) => {
    if (!adapter || !symbolInfo) {
        throw new ApiError(400, "Adapter and symbol info are required");
    }

    if (!["BUY", "SELL"].includes(entrySide)) {
        throw new ApiError(400, "Invalid entry side");
    }

    const filledQuantity = new Decimal(executedQuantity);
    const market = new Decimal(marketPrice);

    if (
        !filledQuantity.isFinite() ||
        filledQuantity.lte(0) ||
        !market.isFinite() ||
        market.lte(0)
    ) {
        throw new ApiError(400, "Invalid market exit quantity or price");
    }

    const { lotSize } = symbolInfo;

    if (!lotSize?.stepSize || !lotSize?.minQty || !lotSize?.maxQty) {
        throw new ApiError(400, "Binance LOT_SIZE filter information is incomplete");
    }

    const stepSize = new Decimal(lotSize.stepSize);
    const minQty = new Decimal(lotSize.minQty);
    const maxQty = new Decimal(lotSize.maxQty);

    if (!stepSize.isFinite() || stepSize.lte(0)) {
        throw new ApiError(400, "Invalid Binance quantity step size");
    }

    const quantity = filledQuantity
        .div(stepSize)
        .floor()
        .mul(stepSize);

    if (quantity.lte(0)) {
        throw new ApiError(400, "Exit quantity is below Binance quantity precision");
    }

    if (!quantity.eq(filledQuantity)) {
        throw new ApiError(
            400,
            "Executed quantity does not match Binance LOT_SIZE precision. Full market exit cannot be guaranteed."
        );
    }

    if (quantity.lt(minQty) || quantity.gt(maxQty)) {
        throw new ApiError(
            400,
            `Market exit quantity must be between ${minQty.toString()} and ${maxQty.toString()}`
        );
    }

    let balances;

    try {
        balances = await adapter.getBalances();
    } catch (error) {
        throw new ApiError(502, "Unable to fetch balances for market exit validation");
    }

    const exitSide = entrySide === "BUY" ? "SELL" : "BUY";

    const requiredAsset =
        exitSide === "SELL"
            ? symbolInfo.baseAsset
            : symbolInfo.quoteAsset;

    const assetBalance = balances.find(
        (balance) => balance.asset === requiredAsset
    );

    const availableBalance = new Decimal(assetBalance?.free ?? "0");

    const requiredBalance =
        exitSide === "SELL"
            ? quantity
            : quantity.mul(market);

    if (availableBalance.lt(requiredBalance)) {
        throw new ApiError(
            400,
            `Insufficient ${requiredAsset} balance for emergency market exit. Required: ${requiredBalance.toString()}, available: ${availableBalance.toString()}.`
        );
    }

    const minNotional = symbolInfo.minNotional;
    const marketNotional = quantity.mul(market);

    if (
        minNotional !== null &&
        minNotional !== undefined &&
        marketNotional.lt(new Decimal(minNotional))
    ) {
        throw new ApiError(
            400,
            `Market exit notional is below Binance minimum ${minNotional}`
        );
    }

    return {
        quantity: quantity.toFixed(),
        filledQuantity: filledQuantity.toFixed(),
        marketPrice: market.toFixed(),
        marketNotional: marketNotional.toFixed(),
        availableBalance: availableBalance.toFixed(),
        requiredBalance: requiredBalance.toFixed(),
        requiredAsset,
        exitSide,
        balanceCheck: true,
    };
};


// Prepare a complete Binance OCO request for a confirmed entry fill.
// This function does NOT submit the OCO order.


export const prepareOcoExitOrder = async ({
    userId,
    entryOrderId,
}) => {
    if (!userId || !entryOrderId) {
        throw new ApiError(400, "User ID and entry order ID are required");
    }

    // 1. Fetch entry order and related strategy/level.
    const entryOrder = await prisma.order.findFirst({
        where: {
            id: entryOrderId,
            userId,
            role: "ENTRY",
        },
        include: {
            strategy: true,
            strategyLevel: true,
        },
    });

    if (!entryOrder) {
        throw new ApiError(404, "Entry order not found");
    }

    // 2. Validate entry order status.
    const eligibleEntryStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    if (!eligibleEntryStatuses.includes(entryOrder.status)) {
        throw new ApiError(
            400,
            "Entry order is not in an eligible terminal state for exit protection"
        );
    }

    const executedQuantity = new Decimal(
        entryOrder.executedQuantity.toString()
    );

    if (!executedQuantity.isFinite() || executedQuantity.lte(0)) {
        throw new ApiError(
            400,
            "Entry order has no confirmed executed quantity to protect"
        );
    }

    const level = entryOrder.strategyLevel;

    // 3. Validate configured TP/SL.
    if (
        level.takeProfitPrice === null ||
        level.takeProfitPrice === undefined ||
        level.stopLossPrice === null ||
        level.stopLossPrice === undefined
    ) {
        throw new ApiError(
            400,
            "Take Profit or Stop Loss price is missing for this strategy level"
        );
    }

    const takeProfitPrice = new Decimal(
        level.takeProfitPrice.toString()
    );

    const stopLossPrice = new Decimal(
        level.stopLossPrice.toString()
    );

    if (
        !takeProfitPrice.isFinite() ||
        !stopLossPrice.isFinite() ||
        takeProfitPrice.lte(0) ||
        stopLossPrice.lte(0)
    ) {
        throw new ApiError(
            400,
            "Take Profit and Stop Loss prices must be valid positive numbers"
        );
    }

    // 4. Fetch all existing exit attempts.
    const existingExitOrders = await prisma.order.findMany({
        where: {
            strategyLevelId: level.id,
            executionCycle: entryOrder.executionCycle,
            role: {
                in: ["TAKE_PROFIT", "STOP_LOSS"],
            },
        },
        orderBy: {
            attemptNumber: "asc",
        },
    });

    // 5. Separate previous emergency MARKET attempts.
    const marketAttempts = existingExitOrders.filter(
        (order) => order.type === "MARKET"
    );

    const nonMarketExits = existingExitOrders.filter(
        (order) => order.type !== "MARKET"
    );

    // Never submit a competing emergency MARKET order
    // while normal OCO protection already exists.
    if (nonMarketExits.length > 0) {
        throw new ApiError(
            409,
            "Existing OCO exit orders must be reconciled before preparing another exit"
        );
    }

    // 6. Previous emergency attempts must be terminal.
    const unresolvedStatuses = [
        "PENDING",
        "NEW",
        "PARTIALLY_FILLED",
        "UNKNOWN",
    ];

    const unresolvedAttempt = marketAttempts.find(
        (order) => unresolvedStatuses.includes(order.status)
    );

    if (unresolvedAttempt) {
        throw new ApiError(
            409,
            `Emergency MARKET attempt ${unresolvedAttempt.attemptNumber} is still unresolved. Synchronize it before retrying.`
        );
    }

    // 7. Calculate total quantity already exited.
    let totalExitedQuantity = new Decimal(0);

    for (const attempt of marketAttempts) {
        const attemptExecutedQuantity = new Decimal(
            attempt.executedQuantity.toString()
        );

        if (
            !attemptExecutedQuantity.isFinite() ||
            attemptExecutedQuantity.lt(0)
        ) {
            throw new ApiError(
                500,
                "An existing MARKET exit contains invalid execution quantity"
            );
        }

        totalExitedQuantity = totalExitedQuantity.plus(
            attemptExecutedQuantity
        );
    }

    // 8. Calculate remaining exposure.
    const remainingQuantity = executedQuantity.minus(
        totalExitedQuantity
    );

    if (remainingQuantity.lt(0)) {
        throw new ApiError(
            409,
            "Total emergency exit executions exceed the original entry execution. Manual reconciliation is required."
        );
    }

    if (remainingQuantity.isZero()) {
        throw new ApiError(
            409,
            "The original entry quantity has already been exited"
        );
    }

    // 9. Determine the next attempt number.
    const lastAttemptNumber = marketAttempts.reduce(
        (maximum, attempt) =>
            Math.max(maximum, attempt.attemptNumber),
        0
    );

    const attemptNumber = lastAttemptNumber + 1;

    // Preserve the original emergency exit reason across retries.
    const previousTriggeredExit = marketAttempts[0]?.role ?? null;

    if (
        previousTriggeredExit &&
        !["TAKE_PROFIT", "STOP_LOSS"].includes(previousTriggeredExit)
    ) {
        throw new ApiError(
            500,
            "Previous emergency exit has an invalid role"
        );
    }

    // 10. Retrieve exchange adapter.
    const { adapter } = await getExchangeAdapterForUser(
        userId,
        entryOrder.exchangeAccountId
    );

    // 11. Validate Binance symbol trading rules.
    const symbolInfo = await getValidatedSymbolInfo({
        adapter,
        symbol: entryOrder.strategy.symbol,
    });

    // 12. Fetch latest market price.
    let ticker;

    try {
        ticker = await adapter.getTickerPrice(symbolInfo.symbol);
    } catch (error) {
        throw new ApiError(
            502,
            "Unable to fetch current market price for exit validation"
        );
    }

    const marketPrice = ticker?.price;

    if (!marketPrice) {
        throw new ApiError(
            502,
            "Binance returned an invalid market price"
        );
    }

    // 13. Determine whether TP/SL has been crossed.
    const exitPrices = calculateOcoExitPrices({
        entrySide: entryOrder.side,
        takeProfitPrice: takeProfitPrice.toString(),
        stopLossPrice: stopLossPrice.toString(),
        marketPrice,
        symbolInfo,
    });

    // 14. Emergency MARKET exit.
    // Also execute this path when a previous emergency attempt
    // left residual exposure, even if the market recovered.
    const requiresMarketExit =
        exitPrices.requiresMarketExit || marketAttempts.length > 0;

    if (requiresMarketExit) {
        const triggeredExit =
            previousTriggeredExit || exitPrices.triggeredExit;

        if (!triggeredExit) {
            throw new ApiError(
                500,
                "Emergency exit reason could not be determined"
            );
        }

        const quantityResult = await calculateMarketExitQuantity({
            adapter,
            entrySide: entryOrder.side,
            executedQuantity: remainingQuantity.toString(),
            marketPrice: exitPrices.marketPrice,
            symbolInfo,
        });

        const clientOrderId = `bp${randomBytes(16).toString("hex")}`;

        const marketRequest = {
            symbol: symbolInfo.symbol,
            side: exitPrices.exitSide,
            type: "MARKET",
            quantity: quantityResult.quantity,
            newClientOrderId: clientOrderId,
            newOrderRespType: "FULL",
        };

        return {
            exitType: "MARKET",
            triggeredExit,

            adapter,
            userId,

            entryOrderId: entryOrder.id,
            entrySide: entryOrder.side,

            strategyId: entryOrder.strategyId,
            strategyLevelId: level.id,
            exchangeAccountId: entryOrder.exchangeAccountId,

            executionCycle: entryOrder.executionCycle,

            symbol: symbolInfo.symbol,
            exitSide: exitPrices.exitSide,

            quantity: quantityResult.quantity,
            remainingQuantity: remainingQuantity.toFixed(),
            totalExitedQuantity: totalExitedQuantity.toFixed(),

            attemptNumber,

            marketPrice: exitPrices.marketPrice,

            takeProfitPrice: exitPrices.takeProfitPrice,
            stopLossPrice: exitPrices.stopLossPrice,

            clientOrderId,
            marketRequest,
        };
    }

    // 15. Normal OCO path.
    // No previous exits should exist here.
    const quantityResult = await calculateOcoExitQuantity({
        adapter,
        entrySide: entryOrder.side,
        executedQuantity: executedQuantity.toString(),
        ocoPrices: exitPrices,
        symbolInfo,
    });

    const clientOrderListId = `bp${randomBytes(16).toString("hex")}`;
    const aboveClientOrderId = `bp${randomBytes(16).toString("hex")}`;
    const belowClientOrderId = `bp${randomBytes(16).toString("hex")}`;

    const ocoRequest = {
        symbol: symbolInfo.symbol,
        side: exitPrices.exitSide,
        quantity: quantityResult.quantity,

        listClientOrderId: clientOrderListId,
        aboveClientOrderId,
        belowClientOrderId,

        newOrderRespType: "RESULT",
    };

    if (entryOrder.side === "BUY") {
        Object.assign(ocoRequest, {
            aboveType: "TAKE_PROFIT",
            aboveStopPrice: exitPrices.takeProfitPrice,

            belowType: "STOP_LOSS",
            belowStopPrice: exitPrices.stopLossPrice,
        });
    } else {
        Object.assign(ocoRequest, {
            aboveType: "STOP_LOSS",
            aboveStopPrice: exitPrices.stopLossPrice,

            belowType: "TAKE_PROFIT",
            belowStopPrice: exitPrices.takeProfitPrice,
        });
    }

    return {
        exitType: "OCO",
        triggeredExit: null,

        adapter,
        userId,

        entryOrderId: entryOrder.id,
        entrySide: entryOrder.side,

        strategyId: entryOrder.strategyId,
        strategyLevelId: level.id,
        exchangeAccountId: entryOrder.exchangeAccountId,

        executionCycle: entryOrder.executionCycle,

        symbol: symbolInfo.symbol,
        exitSide: exitPrices.exitSide,

        quantity: quantityResult.quantity,

        attemptNumber: 1,

        takeProfitPrice: exitPrices.takeProfitPrice,
        stopLossPrice: exitPrices.stopLossPrice,

        clientOrderListId,
        aboveClientOrderId,
        belowClientOrderId,

        ocoRequest,
    };
};






export const createPendingOcoRecords = async (preparedOco) => {
    if (!preparedOco?.ocoRequest) {
        throw new ApiError(400, "Prepared OCO order data is required");
    }

    const {
        userId,
        entrySide,
        strategyId,
        strategyLevelId,
        exchangeAccountId,
        executionCycle,
        quantity,
        ocoRequest,
        clientOrderListId,
        aboveClientOrderId,
        belowClientOrderId,
    } = preparedOco;

    if (
        !userId ||
        !strategyId ||
        !strategyLevelId ||
        !exchangeAccountId ||
        !entrySide ||
        !quantity ||
        !clientOrderListId ||
        !Number.isInteger(executionCycle) ||
        !aboveClientOrderId ||
        !belowClientOrderId
    ) {
        throw new ApiError(400, "Incomplete OCO record information");
    }

    if (!["BUY", "SELL"].includes(entrySide)) {
        throw new ApiError(400, "Invalid entry side");
    }

    const isBuyEntry = entrySide === "BUY";

    const aboveRole = isBuyEntry
        ? "TAKE_PROFIT"
        : "STOP_LOSS";

    const belowRole = isBuyEntry
        ? "STOP_LOSS"
        : "TAKE_PROFIT";

    try {
        const result = await prisma.$transaction(async (tx) => {
            // Serialize all exit creation for this strategy level.
            const lockedLevels = await tx.$queryRaw`
                SELECT id, strategyId, executionCycle
                FROM StrategyLevel
                WHERE id = ${strategyLevelId}
                FOR UPDATE
            `;

            if (!lockedLevels.length) {
                throw new ApiError(404, "Strategy level not found");
            }

            const lockedLevel = lockedLevels[0];

            if (
                lockedLevel.strategyId !== strategyId ||
                Number(lockedLevel.executionCycle) !== executionCycle
            ) {
                throw new ApiError(
                    409,
                    "Strategy level does not belong to the requested execution cycle"
                );
            }

            // Do not create OCO if another exit workflow already exists.
            const existingExits = await tx.order.findMany({
                where: {
                    strategyLevelId,
                    executionCycle,
                    role: {
                        in: ["TAKE_PROFIT", "STOP_LOSS"],
                    },
                },
                select: {
                    id: true,
                    role: true,
                    type: true,
                    status: true,
                    attemptNumber: true,
                },
            });

            if (existingExits.length > 0) {
                throw new ApiError(
                    409,
                    "Exit orders already exist for this strategy level and execution cycle"
                );
            }

            const aboveOrder = await tx.order.create({
                data: {
                    userId,
                    strategyId,
                    strategyLevelId,
                    exchangeAccountId,

                    role: aboveRole,
                    type: ocoRequest.aboveType,
                    side: ocoRequest.side,

                    status: "PENDING",

                    clientOrderId: aboveClientOrderId,
                    clientOrderListId,

                    price: ocoRequest.abovePrice ?? null,
                    stopPrice: ocoRequest.aboveStopPrice ?? null,

                    quantity,
                    executionCycle,
                },
            });

            const belowOrder = await tx.order.create({
                data: {
                    userId,
                    strategyId,
                    strategyLevelId,
                    exchangeAccountId,

                    role: belowRole,
                    type: ocoRequest.belowType,
                    side: ocoRequest.side,

                    status: "PENDING",

                    clientOrderId: belowClientOrderId,
                    clientOrderListId,

                    price: ocoRequest.belowPrice ?? null,
                    stopPrice: ocoRequest.belowStopPrice ?? null,

                    quantity,
                    executionCycle,
                },
            });

            return {
                aboveOrder,
                belowOrder,
                clientOrderListId,
            };
        });

        return result;

    } catch (error) {
        if (error.code === "P2002") {
            throw new ApiError(
                409,
                "OCO exit records already exist for this strategy level and execution cycle"
            );
        }

        throw error;
    }
};


const getOcoLegOrderDetails = async ({
    adapter,
    symbol,
    aboveClientOrderId,
    belowClientOrderId,
}) => {
    const results = await Promise.allSettled([
        adapter.getOrder({
            symbol,
            origClientOrderId: aboveClientOrderId,
        }),

        adapter.getOrder({
            symbol,
            origClientOrderId: belowClientOrderId,
        }),
    ]);

    const aboveResult = results[0];
    const belowResult = results[1];

    if (
        aboveResult.status === "rejected" ||
        belowResult.status === "rejected"
    ) {
        throw new ApiError(
            503,
            "Unable to retrieve both OCO legs from Binance."
        );
    }

    return {
        aboveOrder: aboveResult.value,
        belowOrder: belowResult.value,
    };
};




export const submitOcoExitOrder = async (preparedOco) => {

    // =========================================================
    // EMERGENCY MARKET EXIT
    // =========================================================

    if (preparedOco?.exitType === "MARKET") {
        const {
            adapter,
            userId,
            entryOrderId,
            entrySide,
            strategyId,
            strategyLevelId,
            exchangeAccountId,
            executionCycle,
            symbol,
            exitSide,
            quantity,
            triggeredExit,
            attemptNumber,
            clientOrderId,
            marketRequest,
        } = preparedOco;

        if (
            !Number.isInteger(attemptNumber) ||
            attemptNumber < 1 ||
            !adapter ||
            !userId ||
            !entryOrderId ||
            !strategyId ||
            !strategyLevelId ||
            !exchangeAccountId ||
            !symbol ||
            !quantity ||
            !clientOrderId ||
            !marketRequest ||
            !["TAKE_PROFIT", "STOP_LOSS"].includes(triggeredExit) ||
            !["BUY", "SELL"].includes(entrySide) ||
            !["BUY", "SELL"].includes(exitSide)
        ) {
            throw new ApiError(400, "Invalid prepared emergency market exit data");
        }

        // 1. Persist the emergency exit before contacting Binance.
        // 1. Atomically reserve the emergency MARKET exit.
        let localOrder;

        try {
            localOrder = await prisma.$transaction(async (tx) => {
                // Lock the StrategyLevel row.
                // Other workers attempting an emergency exit for this
                // level must wait until this transaction finishes.
                const lockedLevels = await tx.$queryRaw`
            SELECT id
            FROM StrategyLevel
            WHERE id = ${strategyLevelId}
            FOR UPDATE
        `;

                if (!lockedLevels.length) {
                    throw new ApiError(
                        404,
                        "Strategy level not found"
                    );
                }

                // Fetch every existing exit for this execution cycle.
                const existingExits = await tx.order.findMany({
                    where: {
                        strategyLevelId,
                        executionCycle,
                        role: {
                            in: ["TAKE_PROFIT", "STOP_LOSS"],
                        },
                    },
                    orderBy: {
                        attemptNumber: "asc",
                    },
                });

                // Emergency MARKET and normal OCO orders must not coexist.
                const existingOcoOrders = existingExits.filter(
                    (order) => order.type !== "MARKET"
                );

                if (existingOcoOrders.length > 0) {
                    throw new ApiError(
                        409,
                        "Existing OCO exits prevent emergency MARKET submission."
                    );
                }

                const marketAttempts = existingExits.filter(
                    (order) => order.type === "MARKET"
                );

                // All emergency attempts must retain the original exit reason.
                const existingRoles = new Set(
                    marketAttempts.map((order) => order.role)
                );

                if (
                    existingRoles.size > 0 &&
                    (
                        existingRoles.size !== 1 ||
                        !existingRoles.has(triggeredExit)
                    )
                ) {
                    throw new ApiError(
                        409,
                        "Emergency exit role does not match previous attempts."
                    );
                }

                // Never submit while another MARKET attempt is unresolved.
                const activeStatuses = [
                    "PENDING",
                    "NEW",
                    "PARTIALLY_FILLED",
                    "UNKNOWN",
                ];

                const hasActiveAttempt = marketAttempts.some(
                    (order) => activeStatuses.includes(order.status)
                );

                if (hasActiveAttempt) {
                    throw new ApiError(
                        409,
                        "An emergency MARKET exit is already active or awaiting reconciliation."
                    );
                }

                // Verify that the next attempt number is correct.
                const highestAttemptNumber = marketAttempts.reduce(
                    (highest, order) =>
                        Math.max(highest, order.attemptNumber),
                    0
                );

                const expectedAttemptNumber = highestAttemptNumber + 1;

                if (attemptNumber !== expectedAttemptNumber) {
                    throw new ApiError(
                        409,
                        "Emergency MARKET attempt number is outdated. Recalculate the next attempt."
                    );
                }

                // Reserve the attempt before contacting Binance.
                return tx.order.create({
                    data: {
                        userId,
                        strategyId,
                        strategyLevelId,
                        exchangeAccountId,

                        role: triggeredExit,
                        type: "MARKET",
                        side: exitSide,
                        status: "PENDING",

                        clientOrderId,

                        price: null,
                        stopPrice: null,

                        quantity,
                        executedQuantity: "0",
                        executedQuoteQty: "0",

                        executionCycle,
                        attemptNumber,
                    },
                });
            });
        } catch (error) {
            if (error.code === "P2002") {
                throw new ApiError(
                    409,
                    `Emergency MARKET exit attempt ${attemptNumber} already exists.`
                );
            }

            throw error;
        }

        // 2. Helpers for safely updating the local order.
        const markMarketOrderUnknown = async () => {
            await prisma.order.updateMany({
                where: {
                    id: localOrder.id,
                    status: {
                        in: ["PENDING", "UNKNOWN"],
                    },
                },
                data: {
                    status: "UNKNOWN",
                },
            });
        };

        // 3. Submit the MARKET order.
        let exchangeOrder;

        try {
            exchangeOrder = await adapter.placeOrder(marketRequest);
        } catch (submitError) {
            const errorType = classifyBinanceError(submitError);

            if (errorType === "DEFINITE_REJECTION") {
                await prisma.order.updateMany({
                    where: {
                        id: localOrder.id,
                        status: {
                            in: ["PENDING", "UNKNOWN"],
                        },
                    },
                    data: {
                        status: "REJECTED",
                    },
                });

                throw new ApiError(
                    400,
                    "Binance rejected the emergency market exit. The local order has been marked REJECTED."
                );
            }

            // Never blindly resubmit an uncertain MARKET order.
            // First check whether Binance accepted the original request.
            try {
                exchangeOrder = await adapter.getOrder({
                    symbol,
                    origClientOrderId: clientOrderId,
                });
            } catch (lookupError) {
                await markMarketOrderUnknown();

                throw new ApiError(
                    503,
                    "Emergency market exit outcome is unknown. The order has been marked UNKNOWN for reconciliation."
                );
            }
        }

        // 4. Validate the exchange response.
        if (
            !exchangeOrder ||
            exchangeOrder.orderId === undefined ||
            exchangeOrder.orderId === null ||
            !exchangeOrder.status
        ) {
            await markMarketOrderUnknown();

            throw new ApiError(
                502,
                "Binance returned incomplete emergency market order information. Reconciliation is required."
            );
        }

        const statusMap = {
            NEW: "NEW",
            PARTIALLY_FILLED: "PARTIALLY_FILLED",
            FILLED: "FILLED",
            CANCELED: "CANCELED",
            REJECTED: "REJECTED",
            EXPIRED: "EXPIRED",
            EXPIRED_IN_MATCH: "EXPIRED",
        };

        const exchangeStatus = statusMap[exchangeOrder.status];

        if (!exchangeStatus) {
            await markMarketOrderUnknown();

            throw new ApiError(
                502,
                "Binance returned an unrecognized emergency market order status. Reconciliation is required."
            );
        }

        // 5. Persist the Binance-confirmed order details.
        const updatedOrder = await prisma.order.update({
            where: {
                id: localOrder.id,
            },
            data: {
                status: exchangeStatus,

                exchangeOrderId: String(exchangeOrder.orderId),

                executedQuantity: exchangeOrder.executedQty ?? "0",

                executedQuoteQty:
                    exchangeOrder.cummulativeQuoteQty ?? "0",

                submittedAt: new Date(),

                filledAt:
                    exchangeStatus === "FILLED" ? new Date() : null,

                canceledAt:
                    ["CANCELED", "EXPIRED", "REJECTED"].includes(exchangeStatus)
                        ? new Date()
                        : null,
            },
        });

        // Synchronize Binance execution commissions.
        await syncOrderCommissions({
            adapter,
            symbol,
            exchangeOrderId: exchangeOrder.orderId,
            orderId: localOrder.id,
        });

        return {
            success: true,
            exitType: "MARKET",
            triggeredExit,
            order: updatedOrder,
        };
    }


    const {
        adapter,
        clientOrderListId,
        ocoRequest,
        symbol,
        aboveClientOrderId,
        belowClientOrderId,
    } = preparedOco;

    if (
        !adapter ||
        !clientOrderListId ||
        !ocoRequest ||
        !symbol ||
        !aboveClientOrderId ||
        !belowClientOrderId
    ) {
        throw new ApiError(400, "Invalid prepared OCO order data");
    }

    // Step 1: Persist both OCO legs before contacting Binance.
    const { aboveOrder, belowOrder } =
        await createPendingOcoRecords(preparedOco);

    const localOrderIds = [aboveOrder.id, belowOrder.id];

    // Only change records that are still awaiting confirmation.
    const markOrdersUnknown = async (orderListId = null) => {
        await prisma.order.updateMany({
            where: {
                id: { in: localOrderIds },
                status: { in: ["PENDING", "UNKNOWN"] },
            },
            data: {
                status: "UNKNOWN",
                ...(orderListId !== null && {
                    exchangeOrderListId: String(orderListId),
                }),
            },
        });
    };

    // Step 2: Submit the OCO order.
    let exchangeResponse;

    try {
        exchangeResponse = await adapter.placeOcoOrder(ocoRequest);
    } catch (submitError) {
        const errorType = classifyBinanceError(submitError);

        // Binance definitely rejected the request.
        // Do not perform another submission or treat it as uncertain.
        if (errorType === "DEFINITE_REJECTION") {
            await prisma.order.updateMany({
                where: {
                    id: { in: localOrderIds },
                    status: { in: ["PENDING", "UNKNOWN"] },
                },
                data: {
                    status: "REJECTED",
                },
            });

            throw new ApiError(
                400,
                "Binance rejected the OCO order. Both exit orders have been marked REJECTED."
            );
        }

        // Network/server errors may happen after Binance accepted the order.
        // Look up the original list ID before deciding its outcome.
        try {
            exchangeResponse = await adapter.getOcoOrder({
                origClientOrderId: clientOrderListId,
            });
        } catch (lookupError) {
            await markOrdersUnknown();

            throw new ApiError(
                503,
                "OCO submission outcome is unknown. Both orders have been marked UNKNOWN for reconciliation."
            );
        }
    }

    // Step 3: Fetch both individual OCO legs.
    let aboveExchangeOrder;
    let belowExchangeOrder;

    try {
        const {
            aboveOrder: fetchedAboveOrder,
            belowOrder: fetchedBelowOrder,
        } = await getOcoLegOrderDetails({
            adapter,
            symbol,
            aboveClientOrderId,
            belowClientOrderId,
        });

        aboveExchangeOrder = fetchedAboveOrder;
        belowExchangeOrder = fetchedBelowOrder;
    } catch (error) {
        const responseListId = exchangeResponse?.orderListId;

        await markOrdersUnknown(
            responseListId !== undefined && responseListId !== null
                ? responseListId
                : null
        );

        throw new ApiError(
            503,
            "Unable to retrieve both OCO legs from Binance. Reconciliation is required."
        );
    }

    // Step 4: Validate both exchange responses.
    if (
        !aboveExchangeOrder ||
        !belowExchangeOrder ||
        aboveExchangeOrder.orderId === undefined ||
        aboveExchangeOrder.orderId === null ||
        belowExchangeOrder.orderId === undefined ||
        belowExchangeOrder.orderId === null ||
        !aboveExchangeOrder.status ||
        !belowExchangeOrder.status
    ) {
        await markOrdersUnknown(exchangeResponse?.orderListId ?? null);

        throw new ApiError(
            502,
            "Binance returned incomplete OCO order information. Reconciliation is required."
        );
    }

    const statusMap = {
        NEW: "NEW",
        PARTIALLY_FILLED: "PARTIALLY_FILLED",
        FILLED: "FILLED",
        CANCELED: "CANCELED",
        REJECTED: "REJECTED",
        EXPIRED: "EXPIRED",
    };

    const aboveStatus = statusMap[aboveExchangeOrder.status];
    const belowStatus = statusMap[belowExchangeOrder.status];

    if (!aboveStatus || !belowStatus) {
        await markOrdersUnknown(exchangeResponse?.orderListId ?? null);

        throw new ApiError(
            502,
            "Binance returned an unrecognized OCO order status. Reconciliation is required."
        );
    }

    // Both legs must belong to the same valid Binance OCO list.
    const aboveListId = aboveExchangeOrder.orderListId;
    const belowListId = belowExchangeOrder.orderListId;

    const validListId = (id) =>
        id !== undefined &&
        id !== null &&
        Number.isFinite(Number(id)) &&
        Number(id) >= 0;

    if (
        !validListId(aboveListId) ||
        !validListId(belowListId) ||
        String(aboveListId) !== String(belowListId)
    ) {
        await markOrdersUnknown(exchangeResponse?.orderListId ?? null);

        throw new ApiError(
            502,
            "The OCO legs do not share a valid Binance order list ID. Reconciliation is required."
        );
    }

    const exchangeOrderListId = String(aboveListId);

    // If the list response includes an ID, it must match both legs.
    if (
        exchangeResponse?.orderListId !== undefined &&
        exchangeResponse?.orderListId !== null &&
        String(exchangeResponse.orderListId) !== exchangeOrderListId
    ) {
        await markOrdersUnknown(exchangeOrderListId);

        throw new ApiError(
            502,
            "Binance returned inconsistent OCO list information. Reconciliation is required."
        );
    }

    // Step 5: Prepare database updates.
    const getOrderUpdate = (exchangeOrder, status) => ({
        status,

        exchangeOrderId: String(exchangeOrder.orderId),

        executedQuantity: exchangeOrder.executedQty ?? "0",

        executedQuoteQty:
            exchangeOrder.cummulativeQuoteQty ?? "0",

        submittedAt: new Date(),

        filledAt:
            status === "FILLED" ? new Date() : null,

        canceledAt:
            status === "CANCELED" ? new Date() : null,

        exchangeOrderListId,
    });

    // Step 6: Persist both exchange-confirmed orders atomically.
    const [updatedAboveOrder, updatedBelowOrder] =
        await prisma.$transaction([
            prisma.order.update({
                where: { id: aboveOrder.id },
                data: getOrderUpdate(aboveExchangeOrder, aboveStatus),
            }),

            prisma.order.update({
                where: { id: belowOrder.id },
                data: getOrderUpdate(belowExchangeOrder, belowStatus),
            }),
        ]);

    // Synchronize commissions for both OCO legs independently.
    await Promise.all([
        syncOrderCommissions({
            adapter,
            symbol,
            exchangeOrderId: aboveExchangeOrder.orderId,
            orderId: aboveOrder.id,
        }),

        syncOrderCommissions({
            adapter,
            symbol,
            exchangeOrderId: belowExchangeOrder.orderId,
            orderId: belowOrder.id,
        }),
    ]);

    return {
        success: true,
        clientOrderListId,
        exchangeOrderListId,
        aboveOrder: updatedAboveOrder,
        belowOrder: updatedBelowOrder,
    };
};




export const createAndSubmitOcoForEntry = async ({
    userId,
    entryOrderId,
}) => {
    if (!userId || !entryOrderId) {
        throw new ApiError(
            400,
            "User ID and entry order ID are required"
        );
    }

    // Step 1: Prepare and validate the OCO exit.
    const preparedOco = await prepareOcoExitOrder({
        userId,
        entryOrderId,
    });

    // Step 2: Save both exit records and submit to Binance.
    const result = await submitOcoExitOrder(preparedOco);

    return result;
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
        adapter,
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

const createOcoForEntryIfMissing = async (entryOrder) => {
    const eligibleEntryStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    const activeMarketStatuses = [
        "PENDING",
        "NEW",
        "PARTIALLY_FILLED",
        "UNKNOWN",
    ];

    const terminalMarketStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    if (
        entryOrder.role !== "ENTRY" ||
        !eligibleEntryStatuses.includes(entryOrder.status) ||
        new Decimal(entryOrder.executedQuantity.toString()).lte(0)
    ) {
        return null;
    }

    const findExistingExits = () =>
        prisma.order.findMany({
            where: {
                strategyLevelId: entryOrder.strategyLevelId,
                executionCycle: entryOrder.executionCycle,
                role: {
                    in: ["TAKE_PROFIT", "STOP_LOSS"],
                },
            },
            orderBy: [
                { createdAt: "asc" },
                { attemptNumber: "asc" },
            ],
        });

    const resolveExistingExits = async (existingExits) => {
        if (!existingExits.length) {
            return null;
        }

        const marketAttempts = existingExits.filter(
            (order) => order.type === "MARKET"
        );

        const ocoOrders = existingExits.filter(
            (order) => order.type !== "MARKET"
        );

        // Never allow MARKET exits and OCO exits to coexist.
        if (marketAttempts.length && ocoOrders.length) {
            throw new ApiError(
                409,
                "Inconsistent exit records found: MARKET and OCO orders coexist for this execution cycle."
            );
        }

        // Handle emergency MARKET exit attempts.
        if (marketAttempts.length) {
            // All emergency attempts must represent the same exit reason.
            const exitRoles = new Set(
                marketAttempts.map((order) => order.role)
            );

            if (exitRoles.size !== 1) {
                throw new ApiError(
                    409,
                    "Inconsistent MARKET exit attempts found with different exit roles."
                );
            }

            // Never retry while any previous attempt may still be executing.
            const hasActiveAttempt = marketAttempts.some((order) =>
                activeMarketStatuses.includes(order.status)
            );

            if (hasActiveAttempt) {
                return marketAttempts;
            }

            // Unknown or unexpected statuses must be handled conservatively.
            const allAttemptsTerminal = marketAttempts.every((order) =>
                terminalMarketStatuses.includes(order.status)
            );

            if (!allAttemptsTerminal) {
                return marketAttempts;
            }

            // Calculate how much of the original entry quantity has been exited.
            const totalExitedQuantity = marketAttempts.reduce(
                (total, order) =>
                    total.plus(order.executedQuantity.toString()),
                new Decimal(0)
            );

            const entryQuantity = new Decimal(
                entryOrder.executedQuantity.toString()
            );

            if (totalExitedQuantity.gt(entryQuantity)) {
                throw new ApiError(
                    409,
                    "Emergency exit attempts executed more quantity than the original entry."
                );
            }

            // All exposure has been closed.
            if (totalExitedQuantity.gte(entryQuantity)) {
                return marketAttempts;
            }

            // All attempts are terminal, but residual exposure remains.
            // prepareOcoExitOrder() will calculate the remaining quantity
            // and assign the next attemptNumber.
            return null;
        }

        // Handle normal OCO exits.
        if (ocoOrders.length === 2) {
            const hasTakeProfit = ocoOrders.some(
                (order) => order.role === "TAKE_PROFIT"
            );

            const hasStopLoss = ocoOrders.some(
                (order) => order.role === "STOP_LOSS"
            );

            if (hasTakeProfit && hasStopLoss) {
                return ocoOrders;
            }

            throw new ApiError(
                409,
                "Invalid OCO exit records found. Manual reconciliation is required."
            );
        }

        if (ocoOrders.length === 1) {
            throw new ApiError(
                409,
                "Incomplete OCO records found. Manual reconciliation is required."
            );
        }

        throw new ApiError(
            409,
            "Unexpected exit records found. Manual reconciliation is required."
        );
    };

    // 1. Check existing exit records.
    const existingExits = await findExistingExits();

    const resolvedExits = await resolveExistingExits(existingExits);

    if (resolvedExits) {
        return resolvedExits;
    }

    // 2. No exits exist, or previous MARKET attempts are terminal
    // and residual exposure still needs to be closed.
    try {
        return await createAndSubmitOcoForEntry({
            userId: entryOrder.userId,
            entryOrderId: entryOrder.id,
        });
    } catch (error) {
        // Another worker may have created the next attempt first.
        if (error.code === "P2002") {
            const concurrentExits = await findExistingExits();

            const resolvedConcurrentExits =
                await resolveExistingExits(concurrentExits);

            if (resolvedConcurrentExits) {
                return resolvedConcurrentExits;
            }
        }

        throw error;
    }
};


const assertStrategyRunningForEntry = async ({
    userId,
    strategyId,
    executionCycle,
}) => {
    const strategy = await prisma.tradingStrategy.findFirst({
        where: {
            id: strategyId,
            userId,
        },
        select: {
            status: true,
            executionCycle: true,
        },
    });

    if (
        !strategy ||
        strategy.status !== "RUNNING" ||
        strategy.executionCycle !== executionCycle
    ) {
        throw new ApiError(
            409,
            "Strategy is stopped or its execution cycle has changed. Entry order was not submitted."
        );
    }
};
export const submitEntryOrder = async ({
    userId,
    strategyId,
    strategyLevelId,
    exchangeAccountId,
}) => {
    // 1. Prepare and validate the order.
    const preparedOrder = await prepareEntryOrder({
        userId,
        strategyId,
        strategyLevelId,
        exchangeAccountId,
    });

    const {
        adapter,
        symbol,
        side,
        price,
        quantity,
        strategyId: preparedStrategyId,
        strategyLevelId: preparedLevelId,
        exchangeAccountId: preparedAccountId,
        executionCycle,
    } = preparedOrder;

    await assertStrategyRunningForEntry({
        userId,
        strategyId: preparedStrategyId,
        executionCycle,
    });

    // 2. Generate a unique Binance client order ID.
    const clientOrderId = `bp${randomBytes(16).toString("hex")}`;

    // 3. Save the order before contacting Binance.
    const order = await prisma.order.create({
        data: {
            userId,
            strategyId: preparedStrategyId,
            strategyLevelId: preparedLevelId,
            exchangeAccountId: preparedAccountId,
            role: "ENTRY",
            type: "LIMIT",
            side,
            status: "PENDING",
            clientOrderId,
            price,
            quantity,
            executionCycle,
        },
    });

    // Recheck immediately before contacting Binance.
    try {
        await assertStrategyRunningForEntry({
            userId,
            strategyId: preparedStrategyId,
            executionCycle,
        });
    } catch (error) {
        await prisma.order.update({
            where: { id: order.id },
            data: {
                status: "CANCELED",
                canceledAt: new Date(),
            },
        });

        throw error;
    }

    let exchangeResponse;

    // 4. Submit the order to Binance.
    try {
        exchangeResponse = await adapter.placeOrder({
            symbol,
            side,
            type: "LIMIT",
            timeInForce: "GTC",
            quantity,
            price,
            newClientOrderId: clientOrderId,
        });
    } catch (submissionError) {
        const errorType = classifyBinanceError(submissionError);

        // Binance explicitly rejected the request.
        if (errorType === "DEFINITE_REJECTION") {
            await prisma.order.update({
                where: { id: order.id },
                data: {
                    status: "REJECTED",
                },
            });

            throw new ApiError(
                400,
                "Binance rejected the entry order. Check your exchange permissions and order parameters."
            );
        }

        // For uncertain outcomes, look up the original client order ID.
        try {
            exchangeResponse = await adapter.getOrder({
                symbol,
                origClientOrderId: clientOrderId,
            });
        } catch (reconciliationError) {
            await prisma.order.update({
                where: { id: order.id },
                data: {
                    status: "UNKNOWN",
                },
            });

            throw new ApiError(
                503,
                "Entry order submission outcome is unknown. The order has been marked UNKNOWN for reconciliation. Do not resubmit it."
            );
        }
    }

    // 5. Validate Binance's response before saving it.
    const exchangeStatusMap = {
        NEW: "NEW",
        PARTIALLY_FILLED: "PARTIALLY_FILLED",
        FILLED: "FILLED",
        CANCELED: "CANCELED",
        REJECTED: "REJECTED",
        EXPIRED: "EXPIRED",
    };

    const exchangeStatus =
        exchangeStatusMap[exchangeResponse?.status];

    const hasValidResponse =
        exchangeResponse &&
        exchangeResponse.orderId != null &&
        exchangeStatus;

    if (!hasValidResponse) {
        await prisma.order.update({
            where: { id: order.id },
            data: {
                status: "UNKNOWN",
            },
        });

        throw new ApiError(
            502,
            "Binance returned incomplete or unsupported order information. The order has been marked UNKNOWN for reconciliation."
        );
    }

    // 6. Persist the confirmed Binance order information.
    const now = new Date();

    const executedQuantity = new Decimal(
        exchangeResponse.executedQty ?? "0"
    );

    const executedQuoteQty = new Decimal(
        exchangeResponse.cummulativeQuoteQty ?? "0"
    );

    if (
        !executedQuantity.isFinite() ||
        executedQuantity.lt(0) ||
        !executedQuoteQty.isFinite() ||
        executedQuoteQty.lt(0)
    ) {
        await prisma.order.update({
            where: { id: order.id },
            data: {
                status: "UNKNOWN",
            },
        });

        throw new ApiError(
            502,
            "Binance returned invalid execution quantities. The order has been marked UNKNOWN for reconciliation."
        );
    }

    const updatedOrder = await prisma.order.update({
        where: { id: order.id },
        data: {
            status: exchangeStatus,
            exchangeOrderId: String(exchangeResponse.orderId),
            executedQuantity: executedQuantity.toFixed(),
            executedQuoteQty: executedQuoteQty.toFixed(),
            submittedAt: now,

            ...(exchangeStatus === "FILLED" && {
                filledAt: now,
            }),

            ...(exchangeStatus === "CANCELED" && {
                canceledAt: now,
            }),
        },
    });

    await syncOrderCommissions({
        adapter,
        symbol,
        exchangeOrderId: exchangeResponse.orderId,
        orderId: order.id,
    });

    // 7. Create OCO protection for confirmed executed quantities
    // when the entry order has reached a terminal state.
    const eligibleTerminalStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    if (
        eligibleTerminalStatuses.includes(updatedOrder.status) &&
        executedQuantity.gt(0)
    ) {
        try {
            await createOcoForEntryIfMissing(updatedOrder);
        } catch (error) {
            console.error(
                `Entry ${updatedOrder.id} was accepted, but OCO protection could not be established:`,
                error.message
            );

            throw new ApiError(
                503,
                "Entry order was confirmed by Binance, but its Take Profit and Stop Loss protection could not be established. Reconciliation is required."
            );
        }
    }

    return updatedOrder;
};



export const recoverMissingOcoOrders = async () => {
    const eligibleStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    // Step 1: Find terminal entry orders with actual executions.

    const entryOrders = await prisma.order.findMany({
        where: {
            role: "ENTRY",
            status: {
                in: eligibleStatuses,
            },
            executedQuantity: {
                gt: 0,
            },
        },
        select: {
            id: true,
            userId: true,
            role: true,
            status: true,
            executedQuantity: true,
            strategyLevelId: true,
            executionCycle: true,
        },
        orderBy: {
            updatedAt: "asc",
        },
        take: 100,
    });


    const results = {
        checked: entryOrders.length,
        recovered: 0,
        skipped: 0,
        needsAttention: 0,
        failed: 0,
    };

    if (entryOrders.length === 0) {
        return results;
    }

    // Step 2: Process every eligible entry.
    for (const entryOrder of entryOrders) {
        try {
            // Snapshot existing exits before recovery.
            const previousExits = await prisma.order.findMany({
                where: {
                    strategyLevelId: entryOrder.strategyLevelId,
                    executionCycle: entryOrder.executionCycle,
                    role: {
                        in: ["TAKE_PROFIT", "STOP_LOSS"],
                    },
                },
                select: {
                    id: true,
                },
            });

            const previousExitIds = new Set(
                previousExits.map((exit) => exit.id)
            );

            // The central helper decides whether to:
            // - Create initial OCO protection.
            // - Wait for an active MARKET attempt.
            // - Retry residual MARKET exposure.
            // - Skip an already completed exit.
            // - Reject inconsistent exit records.
            await createOcoForEntryIfMissing(entryOrder);

            // Check whether new exit records were created.
            const currentExits = await prisma.order.findMany({
                where: {
                    strategyLevelId: entryOrder.strategyLevelId,
                    executionCycle: entryOrder.executionCycle,
                    role: {
                        in: ["TAKE_PROFIT", "STOP_LOSS"],
                    },
                },
                select: {
                    id: true,
                },
            });

            const createdNewExit = currentExits.some(
                (exit) => !previousExitIds.has(exit.id)
            );

            if (createdNewExit) {
                results.recovered++;

                console.log(
                    `Exit recovery completed for entry ${entryOrder.id}`
                );
            } else {
                results.skipped++;
            }
        } catch (error) {
            if (error.statusCode === 409) {
                results.needsAttention++;

                console.error(
                    `Exit recovery needs attention for entry ${entryOrder.id}:`,
                    error.message
                );

                continue;
            }

            results.failed++;

            console.error(
                `Exit recovery failed for entry ${entryOrder.id}:`,
                error
            );
        }
    }

    return results;
};



const statusMap = {
    NEW: "NEW",
    PARTIALLY_FILLED: "PARTIALLY_FILLED",
    FILLED: "FILLED",
    CANCELED: "CANCELED",
    REJECTED: "REJECTED",
    EXPIRED: "EXPIRED",
    EXPIRED_IN_MATCH: "EXPIRED",
};




export const syncOrderStatus = async ({
    userId,
    orderId,
}) => {
    if (!userId || !orderId) {
        throw new ApiError(401, "Unauthorized");
    }

    // 1. Find the order belonging to this user.
    const order = await prisma.order.findFirst({
        where: {
            id: orderId,
            userId,
        },
        include: {
            strategy: {
                select: {
                    symbol: true,
                },
            },
        },
    });

    if (!order) {
        throw new ApiError(404, "Order not found");
    }

    // 2. Get the user's exchange adapter.
    const { adapter } = await getExchangeAdapterForUser(
        userId,
        order.exchangeAccountId
    );

    // 3. Retrieve the latest Binance order status.
    let exchangeOrder;

    try {
        exchangeOrder = await adapter.getOrder({
            symbol: order.strategy.symbol,
            origClientOrderId: order.clientOrderId,
        });
    } catch (error) {
        throw new ApiError(
            502,
            "Unable to synchronize order status with Binance"
        );
    }

    // 4. Validate Binance response.
    if (
        !exchangeOrder ||
        exchangeOrder.orderId == null ||
        !exchangeOrder.status
    ) {
        throw new ApiError(
            502,
            "Binance returned incomplete order information"
        );
    }

    const executedQty = new Decimal(
        exchangeOrder.executedQty ?? "0"
    );

    const executedQuoteQty = new Decimal(
        exchangeOrder.cummulativeQuoteQty ?? "0"
    );

    if (
        !executedQty.isFinite() ||
        executedQty.lt(0) ||
        !executedQuoteQty.isFinite() ||
        executedQuoteQty.lt(0)
    ) {
        throw new ApiError(
            502,
            "Binance returned invalid execution quantities"
        );
    }

    // 5. Handle partially filled ENTRY orders.
    // Cancel the remaining entry quantity before protecting
    // the confirmed executed quantity.
    if (
        order.role === "ENTRY" &&
        exchangeOrder.status === "PARTIALLY_FILLED"
    ) {
        const result = await cancelAndConfirmPartialEntry({
            adapter,
            order,
            symbol: order.strategy.symbol,
        });

        if (
            new Decimal(
                result.order.executedQuantity.toString()
            ).gt(0)
        ) {
            await createOcoForEntryIfMissing(result.order);
        }

        return result.order;
    }

    // 6. Map Binance statuses.
    const newStatus = statusMap[exchangeOrder.status];

    if (!newStatus) {
        throw new ApiError(
            502,
            `Unsupported Binance order status: ${exchangeOrder.status}`
        );
    }

    // 7. Prepare database update.
    const updateData = {
        status: newStatus,
        exchangeOrderId: String(exchangeOrder.orderId),
        executedQuantity: executedQty.toFixed(),
        executedQuoteQty: executedQuoteQty.toFixed(),
    };

    if (!order.submittedAt) {
        updateData.submittedAt = new Date();
    }

    if (newStatus === "FILLED" && !order.filledAt) {
        updateData.filledAt = new Date();
    }

    if (
        ["CANCELED", "EXPIRED", "REJECTED"].includes(newStatus) &&
        !order.canceledAt
    ) {
        updateData.canceledAt = new Date();
    }

    // 8. Persist the exchange-confirmed status.
    const updatedOrder = await prisma.order.update({
        where: {
            id: order.id,
        },
        data: updateData,
    });

    await syncOrderCommissions({
        adapter,
        symbol: order.strategy.symbol,
        exchangeOrderId: exchangeOrder.orderId,
        orderId: order.id,
    });

    const terminalStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    // 9. ENTRY order protection.
    if (
        updatedOrder.role === "ENTRY" &&
        terminalStatuses.includes(updatedOrder.status) &&
        new Decimal(
            updatedOrder.executedQuantity.toString()
        ).gt(0)
    ) {
        await createOcoForEntryIfMissing(updatedOrder);
    }

    // 10. MARKET exit recovery.
    // Once Binance confirms a MARKET exit attempt is terminal,
    // check whether any entry exposure remains.
    if (
        updatedOrder.type === "MARKET" &&
        ["TAKE_PROFIT", "STOP_LOSS"].includes(updatedOrder.role) &&
        terminalStatuses.includes(updatedOrder.status)
    ) {
        const entryOrder = await prisma.order.findFirst({
            where: {
                userId: updatedOrder.userId,
                strategyLevelId: updatedOrder.strategyLevelId,
                executionCycle: updatedOrder.executionCycle,
                role: "ENTRY",
            },
        });

        if (!entryOrder) {
            throw new ApiError(
                404,
                "Original entry order not found for MARKET exit recovery"
            );
        }

        // This function checks all MARKET attempts:
        // - Fully exited: no action.
        // - Residual exposure: prepare the next MARKET attempt.
        // - Active/uncertain attempt: no duplicate submission.
        await createOcoForEntryIfMissing(entryOrder);
    }

    return updatedOrder;
};






export const syncOcoOrderList = async ({
    userId,
    clientOrderListId,
}) => {
    if (!userId || !clientOrderListId) {
        throw new ApiError(
            400,
            "User ID and OCO client order list ID are required"
        );
    }

    // Step 1: Find both OCO legs belonging to this user.
    const ocoOrders = await prisma.order.findMany({
        where: {
            userId,
            clientOrderListId,
            role: {
                in: ["TAKE_PROFIT", "STOP_LOSS"],
            },
        },
        include: {
            strategy: {
                select: {
                    symbol: true,
                },
            },
        },
    });

    if (ocoOrders.length !== 2) {
        throw new ApiError(
            404,
            "Both OCO order records could not be found"
        );
    }

    const takeProfitOrder = ocoOrders.find(
        (order) => order.role === "TAKE_PROFIT"
    );

    const stopLossOrder = ocoOrders.find(
        (order) => order.role === "STOP_LOSS"
    );

    if (
        !takeProfitOrder ||
        !stopLossOrder ||
        takeProfitOrder.exchangeAccountId !== stopLossOrder.exchangeAccountId ||
        takeProfitOrder.strategy.symbol !== stopLossOrder.strategy.symbol ||
        takeProfitOrder.strategyLevelId !== stopLossOrder.strategyLevelId ||
        takeProfitOrder.executionCycle !== stopLossOrder.executionCycle
    ) {
        throw new ApiError(
            400,
            "OCO order records do not belong to the same valid OCO pair"
        );
    }

    const symbol = takeProfitOrder.strategy.symbol;

    // Step 2: Get the exchange adapter.
    const { adapter } = await getExchangeAdapterForUser(
        userId,
        takeProfitOrder.exchangeAccountId
    );

    // Step 3: Retrieve the OCO list.
    // Individual order lookups are still attempted if this fails.
    let exchangeOcoList = null;

    try {
        exchangeOcoList = await adapter.getOcoOrder({
            origClientOrderId: clientOrderListId,
        });
    } catch (error) {
        console.warn(
            `OCO list lookup failed for ${clientOrderListId}. Trying individual order lookups.`,
            error.message
        );
    }

    // Step 4: Fetch both individual legs.
    const exchangeOrderResults = await Promise.allSettled([
        adapter.getOrder({
            symbol,
            origClientOrderId: takeProfitOrder.clientOrderId,
        }),
        adapter.getOrder({
            symbol,
            origClientOrderId: stopLossOrder.clientOrderId,
        }),
    ]);

    const lookupFailed = exchangeOrderResults.some(
        (result) => result.status === "rejected"
    );

    if (lookupFailed) {
        await markOcoPairUnknown(ocoOrders);

        throw new ApiError(
            503,
            "Unable to confirm both OCO legs with Binance. The pair remains eligible for reconciliation."
        );
    }

    const takeProfitExchangeOrder =
        exchangeOrderResults[0].value;

    const stopLossExchangeOrder =
        exchangeOrderResults[1].value;

    // Step 5: Validate individual exchange responses.
    const isValidExchangeOrder = (order) => {
        if (
            !order ||
            order.orderId === undefined ||
            order.orderId === null ||
            !order.status ||
            order.orderListId === undefined ||
            order.orderListId === null
        ) {
            return false;
        }

        const executedQty = Number(order.executedQty ?? 0);
        const executedQuoteQty = Number(
            order.cummulativeQuoteQty ?? 0
        );

        return (
            Number.isFinite(executedQty) &&
            executedQty >= 0 &&
            Number.isFinite(executedQuoteQty) &&
            executedQuoteQty >= 0
        );
    };

    if (
        !isValidExchangeOrder(takeProfitExchangeOrder) ||
        !isValidExchangeOrder(stopLossExchangeOrder)
    ) {
        await markOcoPairUnknown(ocoOrders);

        throw new ApiError(
            502,
            "Binance returned incomplete or invalid OCO order information."
        );
    }

    // Step 6: Verify both orders belong to the same valid OCO list.
    const takeProfitListId =
        takeProfitExchangeOrder.orderListId;

    const stopLossListId =
        stopLossExchangeOrder.orderListId;

    const isValidListId = (id) =>
        Number.isFinite(Number(id)) &&
        Number(id) >= 0;

    if (
        !isValidListId(takeProfitListId) ||
        !isValidListId(stopLossListId) ||
        String(takeProfitListId) !== String(stopLossListId)
    ) {
        await markOcoPairUnknown(ocoOrders);

        throw new ApiError(
            502,
            "Binance orders could not be verified as belonging to the same OCO list."
        );
    }

    const exchangeOrderListId = String(takeProfitListId);

    // If Binance returned the OCO list, its ID must match both legs.
    if (
        exchangeOcoList?.orderListId !== undefined &&
        exchangeOcoList?.orderListId !== null &&
        String(exchangeOcoList.orderListId) !== exchangeOrderListId
    ) {
        await markOcoPairUnknown(ocoOrders);

        throw new ApiError(
            502,
            "Binance OCO list ID does not match the individual order records."
        );
    }

    // Step 7: Validate statuses before preparing database updates.
    const getValidatedStatus = (exchangeOrder) => {
        const status = statusMap[exchangeOrder.status];

        if (!status) {
            throw new ApiError(
                502,
                `Unsupported Binance OCO leg status: ${exchangeOrder.status}`
            );
        }

        return status;
    };

    let takeProfitStatus;
    let stopLossStatus;

    try {
        takeProfitStatus = getValidatedStatus(
            takeProfitExchangeOrder
        );

        stopLossStatus = getValidatedStatus(
            stopLossExchangeOrder
        );
    } catch (error) {
        await markOcoPairUnknown(ocoOrders);
        throw error;
    }

    // Step 8: Prepare each database update.
    const getOrderUpdate = (localOrder, exchangeOrder, status) => {
        const data = {
            status,
            exchangeOrderId: String(exchangeOrder.orderId),
            executedQuantity: exchangeOrder.executedQty ?? "0",
            executedQuoteQty:
                exchangeOrder.cummulativeQuoteQty ?? "0",
            exchangeOrderListId,
        };

        if (!localOrder.submittedAt) {
            data.submittedAt = new Date();
        }

        if (status === "FILLED" && !localOrder.filledAt) {
            data.filledAt = new Date();
        }

        if (status === "CANCELED" && !localOrder.canceledAt) {
            data.canceledAt = new Date();
        }

        return data;
    };

    // Step 9: Update both records atomically.
    const updatedOrders = await prisma.$transaction([
        prisma.order.update({
            where: {
                id: takeProfitOrder.id,
            },
            data: getOrderUpdate(
                takeProfitOrder,
                takeProfitExchangeOrder,
                takeProfitStatus
            ),
        }),

        prisma.order.update({
            where: {
                id: stopLossOrder.id,
            },
            data: getOrderUpdate(
                stopLossOrder,
                stopLossExchangeOrder,
                stopLossStatus
            ),
        }),
    ]);

    await Promise.all([
        syncOrderCommissions({
            adapter,
            symbol,
            exchangeOrderId: takeProfitExchangeOrder.orderId,
            orderId: takeProfitOrder.id,
        }),

        syncOrderCommissions({
            adapter,
            symbol,
            exchangeOrderId: stopLossExchangeOrder.orderId,
            orderId: stopLossOrder.id,
        }),
    ]);

    return {
        success: true,
        clientOrderListId,
        exchangeOrderListId,
        listStatus: exchangeOcoList?.listStatusType ?? null,
        orders: updatedOrders,
    };
};



export const syncActiveOcoOrders = async () => {
    const activeOcoLists = await prisma.order.findMany({
        where: {
            role: {
                in: ["TAKE_PROFIT", "STOP_LOSS"],
            },
            clientOrderListId: {
                not: null,
            },
            status: {
                in: [
                    "PENDING",
                    "UNKNOWN",
                    "NEW",
                    "PARTIALLY_FILLED",
                ],
            },
        },
        select: {
            userId: true,
            clientOrderListId: true,
        },
        distinct: ["userId", "clientOrderListId"],
    });

    let synchronized = 0;
    let failed = 0;

    for (const ocoList of activeOcoLists) {
        try {
            await syncOcoOrderList({
                userId: ocoList.userId,
                clientOrderListId: ocoList.clientOrderListId,
            });

            synchronized++;
        } catch (error) {
            failed++;

            console.error(
                `OCO reconciliation failed for ${ocoList.clientOrderListId}:`,
                error.message
            );
        }
    }

    return {
        total: activeOcoLists.length,
        synchronized,
        failed,
    };
};



export const syncActiveOrders = async () => {
    // 1. Find active ENTRY orders and emergency MARKET exits.
    const activeOrders = await prisma.order.findMany({
        where: {
            OR: [
                {
                    role: "ENTRY",
                    status: {
                        in: ["NEW", "PARTIALLY_FILLED"],
                    },
                },
                {
                    role: {
                        in: ["TAKE_PROFIT", "STOP_LOSS"],
                    },
                    type: "MARKET",
                    status: {
                        in: ["NEW", "PARTIALLY_FILLED"],
                    },
                },
            ],
        },
        select: {
            id: true,
            userId: true,
            role: true,
            type: true,
        },
        orderBy: {
            createdAt: "asc",
        },
        take: 100,
    });

    const results = {
        checked: activeOrders.length,
        synchronized: 0,
        failed: 0,
    };

    // 2. Synchronize each active order with Binance.
    for (const order of activeOrders) {
        try {
            await syncOrderStatus({
                userId: order.userId,
                orderId: order.id,
            });

            results.synchronized++;
        } catch (error) {
            results.failed++;

            console.error(
                `Failed to synchronize ${order.type} ${order.role} order ${order.id}:`,
                error.message
            );
        }
    }

    return results;
};





export const reconcileUncertainOrders = async () => {
    // Avoid checking freshly-created PENDING orders.
    const olderThan = new Date(Date.now() - 60 * 1000);

    const uncertainStatuses = [
        { status: "UNKNOWN" },
        {
            status: "PENDING",
            createdAt: { lt: olderThan },
        },
    ];

    // 1. Find uncertain ENTRY and emergency MARKET orders.
    const uncertainOrders = await prisma.order.findMany({
        where: {
            OR: [
                {
                    role: "ENTRY",
                    OR: uncertainStatuses,
                },
                {
                    role: {
                        in: ["TAKE_PROFIT", "STOP_LOSS"],
                    },
                    type: "MARKET",
                    OR: uncertainStatuses,
                },
            ],
        },
        select: {
            id: true,
            userId: true,
            clientOrderId: true,
            role: true,
            type: true,
        },
        orderBy: {
            createdAt: "asc",
        },
        take: 25,
    });

    // 2. Find uncertain normal OCO legs.
    const uncertainOcoOrders = await prisma.order.findMany({
        where: {
            role: {
                in: ["TAKE_PROFIT", "STOP_LOSS"],
            },
            type: {
                not: "MARKET",
            },
            clientOrderListId: {
                not: null,
            },
            OR: uncertainStatuses,
        },
        select: {
            userId: true,
            clientOrderListId: true,
        },
        orderBy: {
            createdAt: "asc",
        },
        take: 50,
    });

    // 3. Group by OCO list ID.
    // We only need one uncertain leg to identify the list.
    // syncOcoOrderList fetches BOTH legs from the database.
    const ocoGroups = new Map();

    for (const order of uncertainOcoOrders) {
        const groupKey = `${order.userId}:${order.clientOrderListId}`;

        if (!ocoGroups.has(groupKey)) {
            ocoGroups.set(groupKey, {
                userId: order.userId,
                clientOrderListId: order.clientOrderListId,
            });
        }
    }

    const results = {
        checked: uncertainOrders.length + ocoGroups.size,
        reconciled: 0,
        unresolved: 0,
    };

    // 4. Reconcile ENTRY and emergency MARKET orders.
    for (const order of uncertainOrders) {
        try {
            const updatedOrder = await syncOrderStatus({
                userId: order.userId,
                orderId: order.id,
            });

            results.reconciled++;

            console.log(
                `${order.type} ${order.role} order ${order.clientOrderId} reconciled: ${updatedOrder.status}`
            );
        } catch (error) {
            results.unresolved++;

            console.error(
                `${order.type} ${order.role} order ${order.clientOrderId} remains unresolved:`,
                error.message
            );
        }
    }

    // 5. Reconcile each OCO list once.
    for (const group of ocoGroups.values()) {
        const { userId, clientOrderListId } = group;

        try {
            const result = await syncOcoOrderList({
                userId,
                clientOrderListId,
            });

            results.reconciled++;

            console.log(
                `OCO list ${clientOrderListId} reconciled successfully. Exchange list ID: ${result.exchangeOrderListId}`
            );
        } catch (error) {
            results.unresolved++;

            console.error(
                `OCO list ${clientOrderListId} remains unresolved:`,
                error.message
            );
        }
    }

    return results;
};





// Cancel the unfilled remainder of a partially filled entry order
// and confirm its final execution quantity with Binance.

export const cancelAndConfirmPartialEntry = async ({
    adapter,
    order,
    symbol,
}) => {
    if (!adapter || !order || !symbol) {
        throw new ApiError(400, "Adapter, order and symbol are required");
    }

    if (order.role !== "ENTRY") {
        throw new ApiError(400, "Only entry orders can use partial-fill cancellation");
    }

    if (!["PENDING", "UNKNOWN", "NEW", "PARTIALLY_FILLED"].includes(order.status)) {
        throw new ApiError(400, "Entry order has an invalid status for partial-fill cancellation");
    }

    // 1. Request cancellation of the remaining entry quantity.
    // Cancellation can fail if Binance has already filled the order.
    try {
        await adapter.cancelOrder({
            symbol,
            origClientOrderId: order.clientOrderId,
        });
    } catch (cancelError) {
        console.warn(
            `Cancellation request for entry ${order.id} returned an error. Checking final exchange status.`,
            cancelError.message
        );
    }

    // 2. Always retrieve the exchange-confirmed order state.
    let exchangeOrder;

    try {
        exchangeOrder = await adapter.getOrder({
            symbol,
            origClientOrderId: order.clientOrderId,
        });
    } catch (error) {
        throw new ApiError(
            502,
            "Unable to confirm the final entry order status with Binance"
        );
    }

    if (
        !exchangeOrder ||
        exchangeOrder.orderId == null ||
        !exchangeOrder.status
    ) {
        throw new ApiError(
            502,
            "Binance returned incomplete entry order information"
        );
    }

    // 3. Map Binance statuses.
    const statusMap = {
        NEW: "NEW",
        PARTIALLY_FILLED: "PARTIALLY_FILLED",
        FILLED: "FILLED",
        CANCELED: "CANCELED",
        REJECTED: "REJECTED",
        EXPIRED: "EXPIRED",
        EXPIRED_IN_MATCH: "EXPIRED",
    };

    const finalStatus = statusMap[exchangeOrder.status];

    if (!finalStatus) {
        throw new ApiError(
            502,
            `Unsupported Binance order status: ${exchangeOrder.status}`
        );
    }

    // 4. Do not protect an order whose remaining quantity
    // has not been confirmed as canceled.
    const terminalStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    if (!terminalStatuses.includes(finalStatus)) {
        throw new ApiError(
            409,
            "Entry order is still active. Its remaining quantity has not been confirmed as canceled."
        );
    }

    // 5. Validate final executed quantities.
    const executedQuantity = new Decimal(
        exchangeOrder.executedQty ?? "0"
    );

    const executedQuoteQty = new Decimal(
        exchangeOrder.cummulativeQuoteQty ?? "0"
    );

    if (
        !executedQuantity.isFinite() ||
        executedQuantity.lt(0) ||
        !executedQuoteQty.isFinite() ||
        executedQuoteQty.lt(0)
    ) {
        throw new ApiError(
            502,
            "Binance returned invalid final execution quantities"
        );
    }

    const originalQuantity = new Decimal(order.quantity.toString());

    if (executedQuantity.gt(originalQuantity)) {
        throw new ApiError(
            502,
            "Binance reported an executed quantity greater than the original entry quantity"
        );
    }

    // 6. Persist the exchange-confirmed final state.
    const updateData = {
        status: finalStatus,
        exchangeOrderId: String(exchangeOrder.orderId),
        executedQuantity: executedQuantity.toFixed(),
        executedQuoteQty: executedQuoteQty.toFixed(),
    };

    if (!order.submittedAt) {
        updateData.submittedAt = new Date();
    }

    if (finalStatus === "FILLED" && !order.filledAt) {
        updateData.filledAt = new Date();
    }

    if (
        ["CANCELED", "EXPIRED", "REJECTED"].includes(finalStatus) &&
        !order.canceledAt
    ) {
        updateData.canceledAt = new Date();
    }

    const updatedOrder = await prisma.order.update({
        where: {
            id: order.id,
        },
        data: updateData,
    });

    await syncOrderCommissions({
        adapter,
        symbol,
        exchangeOrderId: exchangeOrder.orderId,
        orderId: order.id,
    });

    return {
        order: updatedOrder,
        executedQuantity: executedQuantity.toFixed(),
        hasFilledQuantity: executedQuantity.gt(0),
        isFullyFilled: finalStatus === "FILLED",
        isCanceled: ["CANCELED", "EXPIRED", "REJECTED"].includes(finalStatus),
    };
};
