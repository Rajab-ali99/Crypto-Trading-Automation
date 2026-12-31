import express from "express";
import authenticate from "../../middleware/auth.middleware.js";
import * as dashboardController from "./dashboard.controller.js";

const router = express.Router();

router.get(
  "/market-watchlist",
  authenticate,
  dashboardController.getMarketWatchlist
);

export default router;