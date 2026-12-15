
import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/database.js";

import { createServer } from "http";
import { startOrderMonitor } from "./workers/order-monitor.worker.js";
import strategyEngineService from "./modules/strategy/services/strategy-engine.service.js";
import initializeMarketDataWebSocket from "./modules/market-data/market-data.websocket.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    await strategyEngineService.initialize();
    startOrderMonitor();

    // Create HTTP server using Express.
    const httpServer = createServer(app);

    // Attach market data WebSocket.
    initializeMarketDataWebSocket(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Failed to initialize server:", error);
    process.exit(1);
  }
};

startServer();
