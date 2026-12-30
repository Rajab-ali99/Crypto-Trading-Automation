
import asyncHandler from "../../utils/asyncHandler.js";
import * as orderQueryService from "./order.query.service.js";
import * as historyQueryService from "./history.query.service.js";
// Get today's orders and performance statistics

export const getTodayOrders = asyncHandler(
    async (req, res) => {
        const result = await orderQueryService.getTodayOrders(
            req.user.id,
            {
                page: req.query.page,
                limit: req.query.limit,
            }
        );

        res.status(200).json({
            success: true,
            message: "Today's orders fetched successfully",
            data: result,
        });
    }
);

export const getTradeHistory = asyncHandler(async (req, res) => {
    const result = await historyQueryService.getTradeHistory(
        req.user.id,
        {
            from: req.query.from,
            to: req.query.to,
            strategyId: req.query.strategyId,
            symbol: req.query.symbol,
            result: req.query.result,
            page: req.query.page,
            limit: req.query.limit,
        }
    );

    res.status(200).json({
        success: true,
        message: "Trade history fetched successfully",
        data: result,
    });
});

