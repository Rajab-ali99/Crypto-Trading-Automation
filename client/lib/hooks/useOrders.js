import { useQuery } from "@tanstack/react-query";
import { getTodayOrders } from "../api/order.api";
import { orderKeys } from "../queries/order";

export const useOrders = ({ page = 1, limit = 10 } = {}) => {
  return useQuery({
    queryKey: orderKeys.today({ page, limit }),
    queryFn: () => getTodayOrders({ page, limit }),
    select: (response) => response?.data ?? {},
    refetchInterval: 10000,
  });
};