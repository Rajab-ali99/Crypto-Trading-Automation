import marketDataService from "../market-data/market-data.service.js";

const DEFAULT_WATCHLIST = [
  "BTCUSDT",
  "ETHUSDT",
  "BNBUSDT",
];

export const getMarketWatchlist = async () => {
  const tickers = await marketDataService.get24HourTickers(
    DEFAULT_WATCHLIST
  );

  return tickers.map((ticker) => ({
    ...ticker,
    baseAsset: ticker.symbol.replace("USDT", ""),
    quoteAsset: "USDT",
  }));
};