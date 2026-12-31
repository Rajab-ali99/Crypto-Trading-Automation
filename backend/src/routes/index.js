
import { Router } from "express";

import authRoutes from "../modules/auth/auth.routes.js";
import exchangeRoutes from "../modules/exchange/exchange.routes.js";
import strategyRoutes from "../modules/strategy/strategy.routes.js";
import orderRoutes from "../modules/order/order.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";

const router = Router();

router.get("/", (req, res) => {
  res.json({
    message: "Bullish Pixel API",
  });
});

router.use("/auth", authRoutes);
router.use("/exchanges", exchangeRoutes);
router.use("/strategies", strategyRoutes);
router.use("/orders", orderRoutes);
router.use("/dashboard", dashboardRoutes);
export default router;
