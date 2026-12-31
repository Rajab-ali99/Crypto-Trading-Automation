import { useQuery } from "@tanstack/react-query";
import { getDashboardMonitoring } from "../api/strategy.api";
import { strategyKeys } from "../queries/strategy";

export const useDashboardMonitoring = () => {
  return useQuery({
    queryKey: strategyKeys.monitoring(),
    queryFn: getDashboardMonitoring,
    select: (response) => response?.data ?? {},
    refetchInterval: 10000,
  });
};