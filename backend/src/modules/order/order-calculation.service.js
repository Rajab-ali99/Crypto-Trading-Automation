
import Decimal from "decimal.js";

const ACTIVE_STATUSES = [
    "PENDING",
    "NEW",
    "PARTIALLY_FILLED",
    "UNKNOWN",
];

const ZERO = () => new Decimal(0);

const toDecimal = (value) => {
    const result = new Decimal(value?.toString?.() ?? value ?? 0);

    if (!result.isFinite()) {
        throw new Error("Invalid numeric value in trade execution data");
    }

    return result;
};

const sumDecimals = (values) =>
    values.reduce(
        (total, value) => total.plus(toDecimal(value)),
        ZERO()
    );

const getExecutedQuantity = (order) =>
    toDecimal(order.executedQuantity);

const getExecutedQuote = (order) =>
    toDecimal(order.executedQuoteQty);

// Calculate the actual executed entry and exit quantities.
export const calculateTradeExposure = (orders) => {
    const entryOrders = orders.filter(
        (order) => order.role === "ENTRY"
    );

    const exitOrders = orders.filter(
        (order) => order.role === "TAKE_PROFIT" ||
            order.role === "STOP_LOSS"
    );

    const entryQuantity = sumDecimals(
        entryOrders.map(getExecutedQuantity)
    );

    const exitQuantity = sumDecimals(
        exitOrders.map(getExecutedQuantity)
    );

    const remainingQuantity = entryQuantity.minus(exitQuantity);

    return {
        entryQuantity: entryQuantity.toFixed(),
        exitQuantity: exitQuantity.toFixed(),
        remainingQuantity: remainingQuantity.toFixed(),

        hasEntryExecution: entryQuantity.gt(0),
        hasExitExecution: exitQuantity.gt(0),

        isFullyExited:
            entryQuantity.gt(0) &&
            remainingQuantity.isZero(),

        hasOverExit:
            remainingQuantity.lt(0),
    };
};

// Determine the logical trade status using executed quantities.
export const determineTradeStatus = (orders, exposure) => {
    const hasActiveOrders = orders.some((order) =>
        ACTIVE_STATUSES.includes(order.status)
    );

    if (exposure.hasOverExit) {
        return "RECONCILIATION_REQUIRED";
    }

    if (hasActiveOrders) {
        return exposure.hasEntryExecution ||
            exposure.hasExitExecution
            ? "RUNNING"
            : "PENDING";
    }

    if (!exposure.hasEntryExecution) {
        return "UNEXECUTED";
    }

    if (exposure.isFullyExited) {
        return "COMPLETED";
    }

    // Execution exists, but residual exposure remains.
    return "INCOMPLETE";
};

// Calculate realized gross P&L using weighted-average entry cost.
export const calculateRealizedGrossPnl = (
    orders,
    exposure
) => {
    const entryOrders = orders.filter(
        (order) =>
            order.role === "ENTRY" &&
            getExecutedQuantity(order).gt(0)
    );

    const exitOrders = orders.filter(
        (order) =>
            (order.role === "TAKE_PROFIT" ||
                order.role === "STOP_LOSS") &&
            getExecutedQuantity(order).gt(0)
    );

    const entryQuantity = toDecimal(exposure.entryQuantity);
    const exitQuantity = toDecimal(exposure.exitQuantity);

    const unavailable = {
        amount: null,
        isAvailable: false,
    };

    if (
        entryQuantity.lte(0) ||
        exitQuantity.lte(0) ||
        exitQuantity.gt(entryQuantity)
    ) {
        return unavailable;
    }

    // Every executed entry and exit must have valid quote data.
    const hasInvalidQuote = [...entryOrders, ...exitOrders].some(
        (order) => {
            if (order.executedQuoteQty == null) {
                return true;
            }

            const quote = toDecimal(order.executedQuoteQty);

            return quote.lte(0);
        }
    );

    if (hasInvalidQuote) {
        return unavailable;
    }

    const entrySides = [
        ...new Set(entryOrders.map((order) => order.side)),
    ];

    const exitSides = [
        ...new Set(exitOrders.map((order) => order.side)),
    ];

    if (
        entrySides.length !== 1 ||
        exitSides.length !== 1 ||
        !["BUY", "SELL"].includes(entrySides[0]) ||
        exitSides[0] !==
            (entrySides[0] === "BUY" ? "SELL" : "BUY")
    ) {
        return unavailable;
    }

    const entryQuote = sumDecimals(
        entryOrders.map(getExecutedQuote)
    );

    const exitQuote = sumDecimals(
        exitOrders.map(getExecutedQuote)
    );

    if (entryQuote.lte(0) || exitQuote.lte(0)) {
        return unavailable;
    }

    const allocatedEntryQuote = entryQuote
        .mul(exitQuantity)
        .div(entryQuantity);

    const grossPnl =
        entrySides[0] === "BUY"
            ? exitQuote.minus(allocatedEntryQuote)
            : allocatedEntryQuote.minus(exitQuote);

    return {
        amount: grossPnl.toFixed(),
        isAvailable: true,
    };
};

// Aggregate commissions separately for each asset.
export const calculateTradeCommissions = (orders) => {
    const commissions = new Map();

    for (const order of orders) {
        for (const commission of order.commissions || []) {
            const asset = commission.asset;

            if (!asset) continue;

            const amount = toDecimal(commission.amount);

            commissions.set(
                asset,
                (commissions.get(asset) || ZERO()).plus(amount)
            );
        }
    }

    return Array.from(commissions.entries()).map(
        ([asset, amount]) => ({
            asset,
            amount: amount.toFixed(),
        })
    );
};

// Calculate net P&L only when every commission can be converted.
export const calculateTradeNetPnl = async ({
    grossPnl,
    commissions,
    currency,
    convertCommission,
}) => {
    if (!grossPnl.isAvailable) {
        return {
            amount: null,
            currency,
            isAvailable: false,
            reason: "Realized gross P&L is unavailable",
        };
    }

    if (commissions.length === 0) {
        return {
            amount: grossPnl.amount,
            currency,
            isAvailable: true,
        };
    }

    if (typeof convertCommission !== "function") {
        return {
            amount: null,
            currency,
            isAvailable: false,
            reason: "Commission conversion is not configured",
        };
    }

    let totalCommission = ZERO();

    try {
        for (const commission of commissions) {
            const converted = await convertCommission({
                amount: commission.amount,
                asset: commission.asset,
                currency,
            });

            if (converted == null) {
                throw new Error("Commission conversion unavailable");
            }

            const convertedAmount = toDecimal(converted);

            if (convertedAmount.lt(0)) {
                throw new Error("Invalid converted commission");
            }

            totalCommission = totalCommission.plus(convertedAmount);
        }

        return {
            amount: toDecimal(grossPnl.amount)
                .minus(totalCommission)
                .toFixed(),
            currency,
            isAvailable: true,
        };
    } catch {
        return {
            amount: null,
            currency,
            isAvailable: false,
            reason: "One or more commission conversions are unavailable",
        };
    }
};

// Calculate all financial metrics for one logical trade.
export const calculateTradeMetrics = async ({
    orders,
    currency = "USD",
    convertCommission,
}) => {
    const exposure = calculateTradeExposure(orders);

    const status = determineTradeStatus(
        orders,
        exposure
    );

    const grossPnl = calculateRealizedGrossPnl(
        orders,
        exposure
    );

    const commissions = calculateTradeCommissions(orders);

    const netPnl = await calculateTradeNetPnl({
        grossPnl,
        commissions,
        currency,
        convertCommission,
    });

    return {
        status,
        exposure,

        pnl: {
            gross: {
                amount: grossPnl.isAvailable
                    ? grossPnl.amount
                    : null,
                currency,
                isAvailable: grossPnl.isAvailable,
            },

            commissions,

            net: netPnl,
        },
    };
};
