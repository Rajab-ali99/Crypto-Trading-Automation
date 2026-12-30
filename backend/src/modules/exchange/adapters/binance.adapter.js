import { Spot } from "@binance/spot";

import ExchangeAdapter from "./exchange.adapter.js";
import { BINANCE_CONFIG } from "../../../config/exchange.config.js";

class BinanceAdapter extends ExchangeAdapter {
  constructor({ apiKey, apiSecret, isTestnet = true }) {
    super();

    if (!apiKey || !apiSecret) {
      throw new Error("Binance API key and secret are required.");
    }

    this.isTestnet = isTestnet;

    const configurationRestAPI = {
      apiKey,
      apiSecret,
      basePath: isTestnet
        ? BINANCE_CONFIG.TESTNET_BASE_URL
        : BINANCE_CONFIG.MAINNET_BASE_URL,

      timeout: 5000,
      retries: 3,
      backoff: 1000,
      keepAlive: true,
    };

    this.client = new Spot({
      configurationRestAPI,
    });
  }

  async getAccountInfo() {
    const response = await this.client.restAPI.getAccount();

    return response.data();
  }

  async validateCredentials() {
    const account = await this.getAccountInfo();

    return {
      valid: true,
      canTrade: account.canTrade === true,
      accountType: account.accountType,
      spotEnabled:
        Array.isArray(account.permissions) &&
        account.permissions.includes("SPOT"),
    };
  }

  async getBalances() {
    const account = await this.getAccountInfo();

    return account.balances
      .map((balance) => ({
        asset: balance.asset,
        free: balance.free,
        locked: balance.locked,
      }))
      .filter(
        (balance) =>
          Number(balance.free) > 0 ||
          Number(balance.locked) > 0
      );
  }

  async getSymbols() {
    const response = await this.client.restAPI.exchangeInfo();

    const data = await response.data();

    return data.symbols
      .filter((symbol) => symbol.status === "TRADING")
      .map((symbol) => ({
        symbol: symbol.symbol,
        baseAsset: symbol.baseAsset,
        quoteAsset: symbol.quoteAsset,
        status: symbol.status,
      }));
  }


  // Place a new order on Binance
  async placeOrder(orderParams) {
    const response = await this.client.restAPI.newOrder(orderParams);
    return response.data();
  }

  // Retrieve an existing order
  async getOrder(orderParams) {
    const response = await this.client.restAPI.getOrder(orderParams);
    return response.data();
  }

  // Cancel an existing order
  async cancelOrder(orderParams) {
    const response = await this.client.restAPI.deleteOrder(orderParams);
    return response.data();
  }

  // Retrieve currently open orders
  async getOpenOrders(orderParams = {}) {
    const response = await this.client.restAPI.getOpenOrders(orderParams);
    return response.data();
  }
  // Retrieve trading rules for a specific symbol
  async getSymbolInfo(symbol) {
    if (!symbol) {
      throw new Error("Symbol is required");
    }

    const response = await this.client.restAPI.exchangeInfo({
      symbol: symbol.toUpperCase(),
    });

    const data = await response.data();

    const symbolInfo = data.symbols?.[0];

    if (!symbolInfo) {
      throw new Error(`Trading rules not found for ${symbol}`);
    }

    const filters = symbolInfo.filters.reduce((result, filter) => {
      result[filter.filterType] = filter;
      return result;
    }, {});

    return {
      symbol: symbolInfo.symbol,
      status: symbolInfo.status,
      baseAsset: symbolInfo.baseAsset,
      quoteAsset: symbolInfo.quoteAsset,

      priceFilter: filters.PRICE_FILTER
        ? {
          minPrice: filters.PRICE_FILTER.minPrice,
          maxPrice: filters.PRICE_FILTER.maxPrice,
          tickSize: filters.PRICE_FILTER.tickSize,
        }
        : null,

      lotSize: filters.LOT_SIZE
        ? {
          minQty: filters.LOT_SIZE.minQty,
          maxQty: filters.LOT_SIZE.maxQty,
          stepSize: filters.LOT_SIZE.stepSize,
        }
        : null,

      minNotional: filters.MIN_NOTIONAL?.minNotional
        ?? filters.NOTIONAL?.minNotional
        ?? null,
    };
  }

  async placeOcoOrder(orderParams) {
    const response = await this.client.restAPI.orderListOco(orderParams);
    return response.data();
  }

  async getOcoOrder(orderParams) {
    const response = await this.client.restAPI.getOrderList(orderParams);
    return response.data();
  }

  async cancelOcoOrder(orderParams) {
    const response = await this.client.restAPI.deleteOrderList(orderParams);
    return response.data();
  }

  async getTickerPrice(symbol) {
    if (!symbol) {
      throw new Error("Symbol is required");
    }

    const response = await this.client.restAPI.tickerPrice({
      symbol: symbol.toUpperCase(),
    });

    return response.data();
  }

  // Retrieve executions and commissions for a specific order
  async getMyTrades(tradeParams) {
    const response = await this.client.restAPI.myTrades(tradeParams);
    return response.data();
  }
}

export default BinanceAdapter;