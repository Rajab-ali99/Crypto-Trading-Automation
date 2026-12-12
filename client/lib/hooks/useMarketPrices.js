
"use client";

import { useEffect, useState } from "react";

const getWebSocketUrl = () => {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

  if (!backendUrl) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is not configured");
  }

  const url = new URL(backendUrl);

  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws/market-data";
  url.search = "";

  return url.toString();
};

export const useMarketPrices = (strategies = []) => {
  const [marketPrices, setMarketPrices] = useState({});
  const [connectionStatus, setConnectionStatus] = useState("DISCONNECTED");

  // Connect only when at least one strategy is running.
  const hasRunningStrategies = strategies.some(
    (strategy) => strategy.status?.toUpperCase() === "RUNNING"
  );

  useEffect(() => {
    if (!hasRunningStrategies) {
      setConnectionStatus("DISCONNECTED");
      return;
    }

    let socket;

    try {
      socket = new WebSocket(getWebSocketUrl());
    } catch (error) {
      console.error("Market WebSocket initialization failed:", error);
      setConnectionStatus("ERROR");
      return;
    }

    socket.onopen = () => {
      setConnectionStatus("CONNECTED");
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);

        if (message.type === "market:initial") {
          setMarketPrices((previous) => {
            const updated = { ...previous };

            message.data.forEach((item) => {
              updated[item.symbol.toUpperCase()] = item;
            });

            return updated;
          });
        }

        if (message.type === "market:price") {
          const priceData = message.data;

          setMarketPrices((previous) => ({
            ...previous,
            [priceData.symbol.toUpperCase()]: priceData,
          }));
        }
      } catch (error) {
        console.error("Invalid market price message:", error);
      }
    };

    socket.onerror = (error) => {
      console.error("Market WebSocket error:", error);
      setConnectionStatus("ERROR");
    };

    socket.onclose = () => {
      setConnectionStatus("DISCONNECTED");
    };

    return () => {
      socket.close();
    };
  }, [hasRunningStrategies]);

  return {
    marketPrices,
    connectionStatus,
  };
};
