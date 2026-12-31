import api from "../api";

export const getTodayOrders = async ({ page = 1, limit = 10 } = {}) => {
  const response = await api.get("/api/orders", {
    params: { page, limit },
  });

  return response.data;
};