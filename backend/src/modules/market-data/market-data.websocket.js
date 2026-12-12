
import { WebSocketServer, WebSocket } from "ws";
import jwt from "jsonwebtoken";

import prisma from "../../config/database.js";
import strategyEngineService from "../strategy/services/strategy-engine.service.js";

// Read Token_Access from the browser's cookie header.
const getAccessToken = (request) => {
  const cookieHeader = request.headers.cookie;

  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";");

  const accessCookie = cookies.find((cookie) =>
    cookie.trim().startsWith("Token_Access=")
  );

  if (!accessCookie) return null;

  return decodeURIComponent(
    accessCookie.trim().substring("Token_Access=".length)
  );
};

const authenticateSocket = async (request) => {
  const token = getAccessToken(request);

  if (!token) {
    throw new Error("Authentication required");
  }

  const decoded = jwt.verify(
    token,
    process.env.ACCESS_TOKEN_SECRET
  );

  const user = await prisma.user.findUnique({
    where: {
      id: decoded.userId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw new Error("Invalid or inactive user");
  }

  return user;
};

const initializeMarketDataWebSocket = (httpServer) => {
  const wss = new WebSocketServer({
    server: httpServer,
    path: "/ws/market-data",
  });

  wss.on("connection", async (socket, request) => {
    let unsubscribe = null;

    try {
      // Authenticate the browser connection.
      const user = await authenticateSocket(request);

      console.log(
        `Market WebSocket connected: User ${user.id}`
      );

      // Send the latest available prices immediately.
      socket.send(
        JSON.stringify({
          type: "market:initial",
          data: strategyEngineService.getLatestPrices(),
        })
      );

      // Subscribe to future price updates.
      unsubscribe = strategyEngineService.subscribeToPrices(
        (priceData) => {
          if (socket.readyState !== WebSocket.OPEN) return;

          socket.send(
            JSON.stringify({
              type: "market:price",
              data: priceData,
            })
          );
        }
      );

      socket.on("close", () => {
        unsubscribe?.();

        console.log(
          `Market WebSocket disconnected: User ${user.id}`
        );
      });

    } catch (error) {
      console.error(
        "Market WebSocket authentication failed:",
        error.message
      );

      socket.close(1008, "Authentication failed");
    }

    socket.on("error", (error) => {
      console.error("Market WebSocket error:", error.message);
      unsubscribe?.();
    });
  });

  console.log("Market Data WebSocket initialized.");

  return wss;
};

export default initializeMarketDataWebSocket;
