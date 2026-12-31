import api from "../api";

export const getTradeHistory = async ({
  from,
  to,
  strategyId,
  symbol,
  result,
  page = 1,
  limit = 10,
} = {}) => {
  const response = await api.get("/api/orders/history", {
    params: {
      from: from || undefined,
      to: to || undefined,
      strategyId: strategyId || undefined,
      symbol: symbol || undefined,
      result: result || undefined,
      page,
      limit,
    },
  });

  return response.data;
};