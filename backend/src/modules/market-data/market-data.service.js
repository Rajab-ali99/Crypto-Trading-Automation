
import BinanceMarketDataAdapter from "./adapters/binance-market-data.adapter.js";
import axios from "axios";
class MarketDataService {
  constructor() {
    this.streams = new Map();
  }

  async subscribe(symbol, callback, isTestnet = true) {
    const normalizedSymbol = symbol.toUpperCase();

    const streamKey = `${isTestnet ? "TESTNET" : "MAINNET"}:${normalizedSymbol}`;

    let stream = this.streams.get(streamKey);

    // Reuse existing connection
    if (stream) {
      stream.subscribers.add(callback);

      return () => this.unsubscribe(streamKey, callback);
    }

    // Create new Binance WebSocket adapter
    const adapter = new BinanceMarketDataAdapter({
      isTestnet,
    });

    stream = {
      adapter,
      subscribers: new Set([callback]),
      latestPrice: null,
    };

    this.streams.set(streamKey, stream);

    try {
      await adapter.connect(
        normalizedSymbol,

        (priceData) => {
          // Store the latest received market price
          stream.latestPrice = priceData;

          // Distribute price to all subscribers
          for (const subscriber of stream.subscribers) {
            try {
              subscriber(priceData);
            } catch (error) {
              console.error(
                "Market data subscriber error:",
                error
              );
            }
          }
        },

        (error) => {
          console.error(
            `Market data error for ${normalizedSymbol}:`,
            error.message
          );
        }
      );
    } catch (error) {
      this.streams.delete(streamKey);
      adapter.disconnect();
      throw error;
    }

    return () => this.unsubscribe(streamKey, callback);
  }

  unsubscribe(streamKey, callback) {
    const stream = this.streams.get(streamKey);

    if (!stream) {
      return;
    }

    stream.subscribers.delete(callback);

    // Close connection when no subscribers remain
    if (stream.subscribers.size === 0) {
      stream.adapter.disconnect();
      this.streams.delete(streamKey);
    }
  }

  getLatestPrice(symbol, isTestnet = true) {
    const streamKey = `${isTestnet ? "TESTNET" : "MAINNET"}:${symbol.toUpperCase()}`;

    return this.streams.get(streamKey)?.latestPrice ?? null;
  }

  async get24HourTickers(symbols) {
    if (!Array.isArray(symbols) || symbols.length === 0) {
      return [];
    }

    const baseUrl = "https://api.binance.com";

    const response = await axios.get(
      `${baseUrl}/api/v3/ticker/24hr`,
      {
        params: {
          symbols: JSON.stringify(
            symbols.map((symbol) => symbol.toUpperCase())
          ),
        },
        timeout: 5000,
      }
    );

    return response.data.map((ticker) => ({
      symbol: ticker.symbol,
      price: Number(ticker.lastPrice),
      change24h: Number(ticker.priceChangePercent),
      high24h: Number(ticker.highPrice),
      low24h: Number(ticker.lowPrice),
      volume24h: Number(ticker.volume),
    }));
  }

  async subscribeWatchlist(symbols, callback, isTestnet = true) {
    if (!Array.isArray(symbols) || typeof callback !== "function") {
      throw new Error("Symbols and callback are required");
    }

    const unsubscribeFunctions = [];

    try {
      for (const symbol of symbols) {
        const unsubscribe = await this.subscribe(
          symbol,
          (priceData) => {
            callback(priceData);
          },
          isTestnet
        );

        unsubscribeFunctions.push(unsubscribe);
      }
    } catch (error) {
      unsubscribeFunctions.forEach((unsubscribe) => unsubscribe());
      throw error;
    }

    return () => {
      unsubscribeFunctions.forEach((unsubscribe) => unsubscribe());
    };
  }
}

const marketDataService = new MarketDataService();

export default marketDataService;
