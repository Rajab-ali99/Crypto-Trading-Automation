
import prisma from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import Decimal from "decimal.js";
import { randomBytes } from "node:crypto";
import {
    getExchangeAdapterForUser,
} from "../exchange/exchange.service.js";
import { classifyBinanceError } from "../exchange/adapters/binance-error.util.js";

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

    // Round trigger prices to Binance's valid tick size.
    const roundToTick = (price) =>
        price
            .div(tickSize)
            .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
            .mul(tickSize);

    const roundedTakeProfit = roundToTick(takeProfit);
    const roundedStopLoss = roundToTick(stopLoss);

    // BUY entry -> SELL exits.
    if (entrySide === "BUY") {
        if (!roundedTakeProfit.gt(market)) {
            throw new ApiError(
                400,
                "SELL exit Take Profit must be above the current market price"
            );
        }

        if (!roundedStopLoss.lt(market)) {
            throw new ApiError(
                400,
                "SELL exit Stop Loss must be below the current market price"
            );
        }
    }

    // SELL entry -> BUY exits.
    if (entrySide === "SELL") {
        if (!roundedTakeProfit.lt(market)) {
            throw new ApiError(
                400,
                "BUY exit Take Profit must be below the current market price"
            );
        }

        if (!roundedStopLoss.gt(market)) {
            throw new ApiError(
                400,
                "BUY exit Stop Loss must be above the current market price"
            );
        }
    }

    return {
        exitSide: entrySide === "BUY" ? "SELL" : "BUY",

        takeProfitPrice: roundedTakeProfit.toFixed(),
        stopLossPrice: roundedStopLoss.toFixed(),

        marketPrice: market.toFixed(),
        tickSize: tickSize.toFixed(),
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


// Prepare a complete Binance OCO request for a confirmed entry fill.
// This function does NOT submit the OCO order.
export const prepareOcoExitOrder = async ({
    userId,
    entryOrderId,
}) => {
    if (!userId || !entryOrderId) {
        throw new ApiError(
            400,
            "User ID and entry order ID are required"
        );
    }

    // 1. Fetch the entry order and its related strategy/level.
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

    // 2. Only finalized entry orders can receive OCO exits.
    const eligibleEntryStatuses = [
        "FILLED",
        "CANCELED",
        "EXPIRED",
        "REJECTED",
    ];

    if (!eligibleEntryStatuses.includes(entryOrder.status)) {
        throw new ApiError(
            400,
            "Entry order is not in an eligible terminal state for OCO protection"
        );
    }

    if (Number(entryOrder.executedQuantity) <= 0) {
        throw new ApiError(
            400,
            "Entry order has no executed quantity to protect"
        );
    }

    const executedQuantity = new Decimal(
        entryOrder.executedQuantity.toString()
    );

    if (!executedQuantity.isFinite() || executedQuantity.lte(0)) {
        throw new ApiError(
            400,
            "Entry order has no confirmed executed quantity"
        );
    }

    const level = entryOrder.strategyLevel;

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

    // 3. Prevent duplicate exit-order preparation.
    const existingExitOrders = await prisma.order.findFirst({
        where: {
            strategyLevelId: level.id,
            executionCycle: entryOrder.executionCycle,
            role: {
                in: ["TAKE_PROFIT", "STOP_LOSS"],
            },
        },
    });

    if (existingExitOrders) {
        throw new ApiError(
            409,
            "OCO exit orders already exist for this strategy level and execution cycle"
        );
    }

    // 4. Retrieve the user's exchange adapter.
    const { adapter } = await getExchangeAdapterForUser(
        userId,
        entryOrder.exchangeAccountId
    );

    // 5. Get Binance symbol trading rules.
    const symbolInfo = await getValidatedSymbolInfo({
        adapter,
        symbol: entryOrder.strategy.symbol,
    });

    // 6. Fetch the latest Binance ticker price.
    let ticker;

    try {
        ticker = await adapter.getTickerPrice(symbolInfo.symbol);
    } catch (error) {
        throw new ApiError(
            502,
            "Unable to fetch current market price for OCO validation"
        );
    }

    const marketPrice = ticker?.price;

    if (!marketPrice) {
        throw new ApiError(
            502,
            "Binance returned an invalid market price"
        );
    }

    // 7. Calculate and validate TP/SL prices.
    const ocoPrices = calculateOcoExitPrices({
        entrySide: entryOrder.side,
        takeProfitPrice: takeProfitPrice.toString(),
        stopLossPrice: stopLossPrice.toString(),
        marketPrice,
        symbolInfo,
    });

    // 8. Calculate a safe exit quantity.
    const quantityResult = await calculateOcoExitQuantity({
        adapter,
        entrySide: entryOrder.side,
        executedQuantity: executedQuantity.toString(),
        ocoPrices,
        symbolInfo,
    });

    // 9. Generate unique client IDs.
    const clientOrderListId = `bp${randomBytes(16).toString("hex")}`;
    const aboveClientOrderId = `bp${randomBytes(16).toString("hex")}`;
    const belowClientOrderId = `bp${randomBytes(16).toString("hex")}`;

    // 10. Build the exact Binance OCO request.
    const ocoRequest = {
        symbol: symbolInfo.symbol,
        side: ocoPrices.exitSide,
        quantity: quantityResult.quantity,

        listClientOrderId: clientOrderListId,
        aboveClientOrderId,
        belowClientOrderId,

        newOrderRespType: "RESULT",
    };

    if (entryOrder.side === "BUY") {
        // BUY entry -> SELL exits.
        // Above market: Take Profit.
        // Below market: Stop Loss.
        Object.assign(ocoRequest, {
            aboveType: "TAKE_PROFIT",
            aboveStopPrice: ocoPrices.takeProfitPrice,

            belowType: "STOP_LOSS",
            belowStopPrice: ocoPrices.stopLossPrice,
        });
    } else {
        // SELL entry -> BUY exits.
        // Above market: Stop Loss.
        // Below market: Take Profit.
        Object.assign(ocoRequest, {
            aboveType: "STOP_LOSS",
            aboveStopPrice: ocoPrices.stopLossPrice,

            belowType: "TAKE_PROFIT",
            belowStopPrice: ocoPrices.takeProfitPrice,
        });
    }


    return {
        adapter,
        userId,

        entryOrderId: entryOrder.id,
        entrySide: entryOrder.side,

        strategyId: entryOrder.strategyId,
        strategyLevelId: level.id,
        exchangeAccountId: entryOrder.exchangeAccountId,

        executionCycle: entryOrder.executionCycle,

        symbol: symbolInfo.symbol,
        exitSide: ocoPrices.exitSide,

        quantity: quantityResult.quantity,

        takeProfitPrice: ocoPrices.takeProfitPrice,
        stopLossPrice: ocoPrices.stopLossPrice,

        clientOrderListId,
        aboveClientOrderId,
        belowClientOrderId,

        ocoRequest,
    };

};



export const createPendingOcoRecords = async (preparedOco) => {
    if (!preparedOco?.ocoRequest) {
        throw new ApiError(
            400,
            "Prepared OCO order data is required"
        );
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
        !clientOrderListId
    ) {
        throw new ApiError(
            400,
            "Incomplete OCO record information"
        );
    }

    const isBuyEntry = entrySide === "BUY";

    // BUY entry:
    // Above = Take Profit, Below = Stop Loss.
    //
    // SELL entry:
    // Above = Stop Loss, Below = Take Profit.
    const aboveRole = isBuyEntry
        ? "TAKE_PROFIT"
        : "STOP_LOSS";

    const belowRole = isBuyEntry
        ? "STOP_LOSS"
        : "TAKE_PROFIT";

    try {
        const [aboveOrder, belowOrder] =
            await prisma.$transaction([
                prisma.order.create({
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
                        stopPrice:
                            ocoRequest.aboveStopPrice ?? null,

                        quantity,
                        executionCycle,
                    },
                }),

                prisma.order.create({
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
                        stopPrice:
                            ocoRequest.belowStopPrice ?? null,

                        quantity,
                        executionCycle,
                    },
                }),
            ]);

        return {
            aboveOrder,
            belowOrder,
            clientOrderListId,
        };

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

    if (
        entryOrder.role !== "ENTRY" ||
        !eligibleEntryStatuses.includes(entryOrder.status) ||
        Number(entryOrder.executedQuantity) <= 0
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
        });

    // Step 1: Check for existing exit records.
    const existingExits = await findExistingExits();

    if (existingExits.length === 2) {
        return existingExits;
    }

    // A single record indicates an inconsistent pair.
    // Do not create another OCO automatically.
    if (existingExits.length === 1) {
        throw new ApiError(
            409,
            "Incomplete OCO records found. Manual reconciliation is required."
        );
    }

    // Step 2: Attempt OCO creation.
    try {
        return await createAndSubmitOcoForEntry({
            userId: entryOrder.userId,
            entryOrderId: entryOrder.id,
        });
    } catch (error) {
        // Step 3: Another worker may have created the records first.
        if (error.code === "P2002") {
            const concurrentExits = await findExistingExits();

            if (concurrentExits.length === 2) {
                return concurrentExits;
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
        failed: 0,
    };

    if (entryOrders.length === 0) {
        return results;
    }

    // Step 2: Find existing TP/SL records for these entries.
    const existingExits = await prisma.order.findMany({
        where: {
            OR: entryOrders.map((entry) => ({
                strategyLevelId: entry.strategyLevelId,
                executionCycle: entry.executionCycle,
                role: {
                    in: ["TAKE_PROFIT", "STOP_LOSS"],
                },
            })),
        },
        select: {
            strategyLevelId: true,
            executionCycle: true,
        },
    });

    // Build a set of strategy-level/execution-cycle combinations
    // that already have at least one exit record.
    const existingExitKeys = new Set(
        existingExits.map(
            (order) =>
                `${order.strategyLevelId}:${order.executionCycle}`
        )
    );

    // Step 3: Only process entries with no existing exit records.
    const missingProtectionEntries = entryOrders.filter(
        (entry) =>
            !existingExitKeys.has(
                `${entry.strategyLevelId}:${entry.executionCycle}`
            )
    );

    results.skipped =
        entryOrders.length - missingProtectionEntries.length;

    // Process a limited batch per worker cycle.
    const batch = missingProtectionEntries.slice(0, 25);

    for (const entryOrder of batch) {
        try {
            await createOcoForEntryIfMissing(entryOrder);

            results.recovered++;

            console.log(
                `OCO protection recovered for entry order ${entryOrder.id}`
            );
        } catch (error) {
            results.failed++;

            console.error(
                `OCO recovery failed for entry order ${entryOrder.id}:`,
                error.message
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

    const executedQty = Number(exchangeOrder.executedQty ?? 0);
    const executedQuoteQty = Number(
        exchangeOrder.cummulativeQuoteQty ?? 0
    );

    if (
        !Number.isFinite(executedQty) ||
        executedQty < 0 ||
        !Number.isFinite(executedQuoteQty) ||
        executedQuoteQty < 0
    ) {
        throw new ApiError(
            502,
            "Binance returned invalid execution quantities"
        );
    }

    // 5. Handle partially filled entry orders.
    if (
        order.role === "ENTRY" &&
        exchangeOrder.status === "PARTIALLY_FILLED"
    ) {
        const result = await cancelAndConfirmPartialEntry({
            adapter,
            order,
            symbol: order.strategy.symbol,
        });

        // Protect the confirmed executed quantity.
        if (Number(result.order.executedQuantity) > 0) {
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

    // 7. Update the local order.
    const updateData = {
        status: newStatus,
        exchangeOrderId: String(exchangeOrder.orderId),
        executedQuantity: String(executedQty),
        executedQuoteQty: String(executedQuoteQty),
    };

    if (!order.submittedAt) {
        updateData.submittedAt = new Date();
    }

    if (newStatus === "FILLED" && !order.filledAt) {
        updateData.filledAt = new Date();
    }

    if (newStatus === "CANCELED" && !order.canceledAt) {
        updateData.canceledAt = new Date();
    }

    const updatedOrder = await prisma.order.update({
        where: {
            id: order.id,
        },
        data: updateData,
    });

    // 8. Create TP/SL protection for executed terminal entries.
    if (
        updatedOrder.role === "ENTRY" &&
        ["FILLED", "CANCELED", "EXPIRED", "REJECTED"].includes(
            updatedOrder.status
        ) &&
        Number(updatedOrder.executedQuantity) > 0
    ) {
        await createOcoForEntryIfMissing(updatedOrder);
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
    // 1. Find all orders that are still active.
    const activeOrders = await prisma.order.findMany({
        where: {
            role: "ENTRY",
            status: {
                in: ["NEW", "PARTIALLY_FILLED"],
            },
        },
        select: {
            id: true,
            userId: true,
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

    // 2. Synchronize each order with its exchange.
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
                `Failed to synchronize order ${order.id}:`,
                error.message
            );
        }
    }

    return results;
};

export const reconcileUncertainOrders = async () => {
    // Avoid checking freshly-created PENDING orders.
    const olderThan = new Date(Date.now() - 60 * 1000);

    const uncertainOrders = await prisma.order.findMany({
        where: {
            role: "ENTRY",
            OR: [
                { status: "UNKNOWN" },
                {
                    status: "PENDING",
                    createdAt: { lt: olderThan },
                },
            ],
        },
        select: {
            id: true,
            userId: true,
            clientOrderId: true,
        },
        orderBy: {
            createdAt: "asc",
        },
        take: 25,
    });

    const results = {
        checked: uncertainOrders.length,
        reconciled: 0,
        unresolved: 0,
    };

    for (const order of uncertainOrders) {
        try {
            // Query Binance using the original client order ID.
            const updatedOrder = await syncOrderStatus({
                userId: order.userId,
                orderId: order.id,
            });

            results.reconciled++;

            console.log(
                `Order ${order.clientOrderId} reconciled: ${updatedOrder.status}`
            );
        } catch (error) {
            // Do not automatically resubmit an uncertain order.
            results.unresolved++;

            console.error(
                `Order ${order.clientOrderId} remains unresolved:`,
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
        throw new ApiError(
            400,
            "Adapter, order and symbol are required"
        );
    }

    if (order.role !== "ENTRY") {
        throw new ApiError(
            400,
            "Only entry orders can use partial-fill cancellation"
        );
    }

    if (!["PENDING", "UNKNOWN", "NEW", "PARTIALLY_FILLED"].includes(order.status)) {
        throw new ApiError(
            400,
            "Entry order has an invalid status for partial-fill cancellation"
        );
    }

    // 1. Request cancellation of the remaining quantity.
    // If the order filled just before cancellation, Binance may reject
    // the cancellation. We still fetch its final status below.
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

    // 2. Always fetch the latest order state from Binance.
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

    // 3. Map the exchange status to our database enum.
    const statusMap = {
        NEW: "NEW",
        PARTIALLY_FILLED: "PARTIALLY_FILLED",
        FILLED: "FILLED",
        CANCELED: "CANCELED",
        REJECTED: "REJECTED",
        EXPIRED: "EXPIRED",
    };

    const finalStatus = statusMap[exchangeOrder.status];

    if (!finalStatus) {
        throw new ApiError(
            502,
            `Unsupported Binance order status: ${exchangeOrder.status}`
        );
    }

    // 4. Do not proceed while the order is still active.
    // We cannot safely create exits until the remaining quantity
    // is confirmed as canceled or the order is completely filled.
    if (
        finalStatus === "NEW" ||
        finalStatus === "PARTIALLY_FILLED"
    ) {
        throw new ApiError(
            409,
            "Entry order is still active. Its remaining quantity has not been confirmed as canceled."
        );
    }

    // 5. Persist the final exchange state.
    const executedQuantity = new Decimal(
        exchangeOrder.executedQty ?? "0"
    );

    const updateData = {
        status: finalStatus,
        exchangeOrderId: String(exchangeOrder.orderId),
        executedQuantity: executedQuantity.toFixed(),
        executedQuoteQty: exchangeOrder.cummulativeQuoteQty ?? "0",
    };

    if (!order.submittedAt) {
        updateData.submittedAt = new Date();
    }

    if (finalStatus === "FILLED" && !order.filledAt) {
        updateData.filledAt = new Date();
    }

    if (finalStatus === "CANCELED" && !order.canceledAt) {
        updateData.canceledAt = new Date();
    }

    const updatedOrder = await prisma.order.update({
        where: {
            id: order.id,
        },
        data: updateData,
    });

    return {
        order: updatedOrder,
        executedQuantity: executedQuantity.toFixed(),
        hasFilledQuantity: executedQuantity.gt(0),
        isFullyFilled: finalStatus === "FILLED",
        isCanceled: finalStatus === "CANCELED",
    };
};