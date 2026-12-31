import asyncHandler from "../../utils/asyncHandler.js";
import * as dashboardService from "./dashboard.service.js";

export const getMarketWatchlist = asyncHandler(async (req, res) => {
  const watchlist = await dashboardService.getMarketWatchlist();

  res.status(200).json({
    success: true,
    message: "Market watchlist fetched successfully",
    data: {
      watchlist,
    },
  });
});