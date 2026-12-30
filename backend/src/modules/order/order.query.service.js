
import prisma from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import {
    calculateTradeMetrics,
} from "./order-calculation.service.js";
import Decimal from "decimal.js";
// Default pagination
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// Convert a date into the local calendar date for a timezone.
const getLocalDateParts = (date, timeZone) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);

    const values = Object.fromEntries(
        parts.map(({ type, value }) => [type, value])
    );

    return {
        year: Number(values.year),
        month: Number(values.month),
        day: Number(values.day),
    };
};

// Convert local midnight in a timezone to its UTC timestamp.
// This also handles daylight-saving transitions.
const getUtcStartOfLocalDay = (year, month, day, timeZone) => {
    const targetUtc = Date.UTC(year, month - 1, day);

    let timestamp = targetUtc;

    for (let i = 0; i < 4; i++) {
        const formatted = new Intl.DateTimeFormat("en-US", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        }).formatToParts(new Date(timestamp));

        const values = Object.fromEntries(
            formatted.map(({ type, value }) => [type, value])
        );

        const representedUtc = Date.UTC(
            Number(values.year),
            Number(values.month) - 1,
            Number(values.day),
            Number(values.hour),
            Number(values.minute),
            Number(values.second)
        );

        const difference = targetUtc - representedUtc;

        if (difference === 0) break;

        timestamp += difference;
    }

    return new Date(timestamp);
};

const getTodayRange = (timeZone) => {
    const now = new Date();

    const { year, month, day } = getLocalDateParts(
        now,
        timeZone
    );

    const start = getUtcStartOfLocalDay(
        year,
        month,
        day,
        timeZone
    );

    // Calculate tomorrow using the calendar, not 24 hours,
    // so daylight-saving transitions are handled correctly.
    const tomorrow = new Date(
        Date.UTC(year, month - 1, day + 1)
    );

    const nextDate = {
        year: tomorrow.getUTCFullYear(),
        month: tomorrow.getUTCMonth() + 1,
        day: tomorrow.getUTCDate(),
    };

    const end = getUtcStartOfLocalDay(
        nextDate.year,
        nextDate.month,
        nextDate.day,
        timeZone
    );

    return { start, end };
};

// Identify orders belonging to the same logical trade.
const getTradeKey = (order) =>
    `${order.strategyId}:${order.strategyLevelId ?? "NO_LEVEL"}:${order.executionCycle}`;

// Get the most recent activity timestamp for a logical trade.
const getLatestActivity = (orders) => {
    return orders.reduce((latest, order) => {
        const timestamps = [
            order.createdAt,
            order.updatedAt,
            order.submittedAt,
            order.filledAt,
            order.canceledAt,
        ];

        for (const timestamp of timestamps) {
            if (timestamp && timestamp > latest) {
                latest = timestamp;
            }
        }

        return latest;
    }, new Date(0));
};



// Serialize Decimal fields without losing precision.
const serializeOrder = (order) => ({
    ...order,
    price: order.price?.toString() ?? null,
    stopPrice: order.stopPrice?.toString() ?? null,
    quantity: order.quantity.toString(),
    executedQuantity: order.executedQuantity.toString(),
    executedQuoteQty: order.executedQuoteQty.toString(),

    commissions: order.commissions.map((commission) => ({
        ...commission,
        amount: commission.amount.toString(),
    })),
});

// Group individual database orders into logical trades
// and calculate their financial metrics.
export const groupLogicalTrades = async (orders, currency) => {
    const groups = new Map();

    for (const order of orders) {
        const key = getTradeKey(order);

        if (!groups.has(key)) {
            groups.set(key, []);
        }

        groups.get(key).push(order);
    }

    const trades = await Promise.all(
        Array.from(groups.entries()).map(
            async ([key, tradeOrders]) => {
                const sortedOrders = [...tradeOrders].sort(
                    (a, b) =>
                        new Date(a.createdAt) -
                        new Date(b.createdAt)
                );

                const metrics = await calculateTradeMetrics({
                    orders: sortedOrders,
                    currency,
                });

                return {
                    id: key,

                    strategyLevelId:
                        sortedOrders[0].strategyLevelId,

                    executionCycle:
                        sortedOrders[0].executionCycle,

                    strategy: sortedOrders[0].strategy,

                    strategyLevel:
                        sortedOrders[0].strategyLevel,

                    status: metrics.status,

                    latestActivity:
                        getLatestActivity(sortedOrders),

                    exposure: metrics.exposure,

                    pnl: metrics.pnl,

                    orders: sortedOrders.map(serializeOrder),
                };
            }
        )
    );

    return trades;
};

// Calculate today's performance across all logical trades.
export const calculateTradeStatistics = (trades) => {
    const completedTrades = trades.filter(
        (trade) => trade.status === "COMPLETED"
    );

    let grossProfit = new Decimal(0);
    let grossLoss = new Decimal(0);
    let netPnl = new Decimal(0);

    let winningTrades = 0;
    let losingTrades = 0;

    let netPnlAvailable = true;

    for (const trade of completedTrades) {
        // Check net P&L availability independently of gross P&L.
        if (trade.pnl.net.isAvailable) {
            netPnl = netPnl.plus(
                new Decimal(trade.pnl.net.amount)
            );
        } else {
            netPnlAvailable = false;
        }

        // Calculate gross profit and loss.
        const grossAmount = trade.pnl.gross.amount;

        if (grossAmount === null) {
            continue;
        }

        const gross = new Decimal(grossAmount);

        if (gross.gt(0)) {
            grossProfit = grossProfit.plus(gross);
            winningTrades++;
        } else if (gross.lt(0)) {
            grossLoss = grossLoss.plus(gross.abs());
            losingTrades++;
        }
    }

    const classifiedTrades =
        winningTrades + losingTrades;

    const winRate =
        classifiedTrades > 0
            ? new Decimal(winningTrades)
                .div(classifiedTrades)
                .mul(100)
                .toDecimalPlaces(2)
                .toNumber()
            : 0;

    return {
        totalTrades: trades.length,
        completedTrades: completedTrades.length,

        winningTrades,
        losingTrades,

        winRate,

        grossProfit: grossProfit.toFixed(),
        grossLoss: grossLoss.toFixed(),

        netPnl: netPnlAvailable
            ? netPnl.toFixed()
            : null,

        netPnlAvailable,
    };
};

// Today's Orders page query.
export const getTodayOrders = async (
    userId,
    { page = DEFAULT_PAGE, limit = DEFAULT_LIMIT } = {}
) => {
    if (!userId) {
        throw new ApiError(401, "Unauthorized");
    }

    const normalizedPage = Math.max(
        1,
        Number(page) || DEFAULT_PAGE
    );

    const normalizedLimit = Math.min(
        MAX_LIMIT,
        Math.max(1, Number(limit) || DEFAULT_LIMIT)
    );

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            timezone: true,
            currency: true,
        },
    });

    if (!user) {
        throw new ApiError(404, "User not found");
    }

    const timeZone = user.timezone || "UTC";

    // Validate the user's configured timezone.
    try {
        new Intl.DateTimeFormat("en-US", {
            timeZone,
        });
    } catch {
        throw new ApiError(400, "Invalid user timezone configuration");
    }

    const { start, end } = getTodayRange(timeZone);

    // Step 1: Find all orders with activity today.
    const activityOrders = await prisma.order.findMany({
        where: {
            userId,
            OR: [
                { createdAt: { gte: start, lt: end } },
                { updatedAt: { gte: start, lt: end } },
                { submittedAt: { gte: start, lt: end } },
                { filledAt: { gte: start, lt: end } },
                { canceledAt: { gte: start, lt: end } },
            ],
        },
        select: {
            strategyLevelId: true,
            executionCycle: true,
        },
    });

    // Step 2: Extract unique logical trade identifiers.
    const tradeKeys = new Map();

    for (const order of activityOrders) {
        const key = getTradeKey(order);

        tradeKeys.set(key, {
            strategyLevelId: order.strategyLevelId,
            executionCycle: order.executionCycle,
        });
    }

    const allTradeIdentifiers = Array.from(tradeKeys.values());

    if (allTradeIdentifiers.length === 0) {
        return {
            date: start.toISOString(),
            timeZone,
            currency: user.currency || "USD",
            statistics: {
                totalTrades: 0,
                completedTrades: 0,
                winningTrades: 0,
                losingTrades: 0,
                winRate: 0,
                grossProfit: "0",
                grossLoss: "0",
                netPnl: "0",
                netPnlAvailable: true,
            },
            trades: [],
            pagination: {
                page: normalizedPage,
                limit: normalizedLimit,
                total: 0,
                totalPages: 0,
            },
        };
    }

    // Step 3: Fetch all orders belonging to today's logical trades.
    // This intentionally includes older orders from the same trade.
    const allOrders = await prisma.order.findMany({
        where: {
            userId,
            OR: allTradeIdentifiers,
        },
        include: {
            commissions: true,
            strategy: {
                select: {
                    id: true,
                    name: true,
                    symbol: true,
                },
            },
            strategyLevel: {
                select: {
                    id: true,
                    side: true,
                    levelNumber: true,
                    executionCycle: true,
                    price: true,
                    amount: true,
                    takeProfitPrice: true,
                    stopLossPrice: true,
                },
            },
        },
        orderBy: {
            createdAt: "asc",
        },
    });

    // Step 4: Group orders and calculate trade metrics.
    const allTrades = await groupLogicalTrades(
        allOrders,
        user.currency || "USD"
    );

    // Newest activity first.
    allTrades.sort(
        (a, b) => b.latestActivity - a.latestActivity
    );

    // Step 5: Calculate statistics across ALL today's trades.
    const statistics = calculateTradeStatistics(allTrades);

    // Step 6: Paginate logical trades.
    const total = allTrades.length;
    const totalPages = Math.ceil(total / normalizedLimit);
    const skip = (normalizedPage - 1) * normalizedLimit;

    const trades = allTrades.slice(
        skip,
        skip + normalizedLimit
    );

    return {
        date: start.toISOString(),
        timeZone,
        currency: user.currency || "USD",

        statistics,

        trades,

        pagination: {
            page: normalizedPage,
            limit: normalizedLimit,
            total,
            totalPages,
        },
    };
};
