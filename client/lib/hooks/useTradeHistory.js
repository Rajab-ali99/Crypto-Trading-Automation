import { useQuery } from "@tanstack/react-query";
import { getTradeHistory } from "../api/history.api";
import { historyKeys } from "../queries/history";

export const useTradeHistory = (filters = {}) => {
  return useQuery({
    queryKey: historyKeys.list(filters),
    queryFn: () => getTradeHistory(filters),
    select: (response) => response?.data ?? {},
    placeholderData: (previousData) => previousData,
  });
};