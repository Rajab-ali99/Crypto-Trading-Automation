import prisma from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import {
    groupLogicalTrades,
    calculateTradeStatistics,
} from "./order.query.service.js";

// Parse and validate date filters.
const parseDateFilter = (value, fieldName, isEndDate = false) => {
    if (!value) return null;

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new ApiError(400, `Invalid ${fieldName} date`);
    }

    // A date-only "to" value includes the entire selected day.
    if (
        isEndDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        date.setUTCDate(date.getUTCDate() + 1);
        return date;
    }

    return date;
};

// Get historical trades for the authenticated user.
export const getTradeHistory = async (
    userId,
    {
        from,
        to,
        strategyId,
        symbol,
        result,
        page = 1,
        limit = 10,
    } = {}
) => {
    if (!userId) {
        throw new ApiError(401, "Unauthorized");
    }

    const normalizedPage = Math.max(
        1,
        Number(page) || 1
    );

    const normalizedLimit = Math.min(
        50,
        Math.max(1, Number(limit) || 10)
    );

    if (result && !["profit", "loss"].includes(result)) {
        throw new ApiError(
            400,
            "Result must be either profit or loss"
        );
    }

    const startDate = parseDateFilter(from, "from");
    const endDate = parseDateFilter(to, "to", true);

    if (startDate && endDate && startDate >= endDate) {
        throw new ApiError(
            400,
            "The from date must be before the to date"
        );
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            currency: true,
        },
    });

    if (!user) {
        throw new ApiError(404, "User not found");
    }

    // Fetch all orders so each logical trade can be calculated
    // using its complete execution history.
    const orders = await prisma.order.findMany({
        where: {
            userId,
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

    const currency = user.currency || "USD";

    // Group individual orders into logical trades.
    const allTrades = await groupLogicalTrades(
        orders,
        currency
    );

    // Calculate all-time statistics before applying filters.
    const statistics = calculateTradeStatistics(allTrades);

    // Apply history filters.
    let filteredTrades = allTrades;

    if (startDate) {
        filteredTrades = filteredTrades.filter(
            (trade) => trade.latestActivity >= startDate
        );
    }

    if (endDate) {
        filteredTrades = filteredTrades.filter(
            (trade) => trade.latestActivity < endDate
        );
    }

    if (strategyId) {
        filteredTrades = filteredTrades.filter(
            (trade) => trade.strategy?.id === strategyId
        );
    }

    if (symbol) {
        filteredTrades = filteredTrades.filter(
            (trade) =>
                trade.strategy?.symbol?.toUpperCase() ===
                symbol.toUpperCase()
        );
    }

    if (result === "profit") {
        filteredTrades = filteredTrades.filter(
            (trade) =>
                trade.status === "COMPLETED" &&
                trade.pnl.gross.amount !== null &&
                Number(trade.pnl.gross.amount) > 0
        );
    }

    if (result === "loss") {
        filteredTrades = filteredTrades.filter(
            (trade) =>
                trade.status === "COMPLETED" &&
                trade.pnl.gross.amount !== null &&
                Number(trade.pnl.gross.amount) < 0
        );
    }

    // Newest activity first.
    filteredTrades.sort(
        (a, b) => b.latestActivity - a.latestActivity
    );

    // Paginate logical trades, not individual orders.
    const total = filteredTrades.length;
    const totalPages = Math.ceil(total / normalizedLimit);

    const skip = (normalizedPage - 1) * normalizedLimit;

    const trades = filteredTrades.slice(
        skip,
        skip + normalizedLimit
    );

    return {
        currency,

        statistics,

        trades,

        filters: {
            from: from || null,
            to: to || null,
            strategyId: strategyId || null,
            symbol: symbol || null,
            result: result || null,
        },

        pagination: {
            page: normalizedPage,
            limit: normalizedLimit,
            total,
            totalPages,
        },
    };
};