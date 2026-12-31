import api from "../api";

export const getMarketWatchlist = async () => {
  const response = await api.get("/api/dashboard/market-watchlist");
  return response.data;
};