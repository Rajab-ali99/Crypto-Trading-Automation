import express from "express";

import authenticate from "../../middleware/auth.middleware.js";
import * as orderController from "./order.controller.js";

const router = express.Router();

// Get today's orders and performance
router.get(
    "/",
    authenticate,
    orderController.getTodayOrders
);

router.get(
    "/history",
    authenticate,
    orderController.getTradeHistory
);

export default router;