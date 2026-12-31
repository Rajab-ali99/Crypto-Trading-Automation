import { useQuery } from "@tanstack/react-query";
import { getMarketWatchlist } from "../api/dashboard.api";
import { dashboardKeys } from "../queries/dashboard";

export const useMarketWatchlist = () => {
  return useQuery({
    queryKey: dashboardKeys.marketWatchlist(),
    queryFn: getMarketWatchlist,
    select: (response) => response?.data?.watchlist ?? [],
    refetchInterval: 10000,
  });
};