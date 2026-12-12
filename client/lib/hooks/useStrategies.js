
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import {
  createStrategy,
  getUserStrategies,
  getStrategyById,
  updateStrategy,
  deleteStrategy,
  startStrategy,
  stopStrategy,
  resetStrategyTriggers,
} from "../api/strategy.api";

import { strategyKeys } from "../queries/strategy";

// Fetch all user strategies
export const useStrategies = () => {
  return useQuery({
    queryKey: strategyKeys.lists(),
    queryFn: getUserStrategies,
    select: (response) => response?.data?.strategies ?? [],
  });
};

// Fetch a single strategy
export const useStrategy = (strategyId) => {
  return useQuery({
    queryKey: strategyKeys.detail(strategyId),
    queryFn: () => getStrategyById(strategyId),
    enabled: !!strategyId,
    select: (response) => response?.data?.strategy ?? null,
  });
};

// Create strategy
export const useCreateStrategy = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: strategyKeys.all,
      });
    },
  });
};

// Update strategy
export const useUpdateStrategy = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: strategyKeys.all,
      });
    },
  });
};

// Delete strategy
export const useDeleteStrategy = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: strategyKeys.all,
      });
    },
  });
};

// Start strategy
export const useStartStrategy = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: startStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: strategyKeys.all,
      });
    },
  });
};

// Stop strategy
export const useStopStrategy = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: stopStrategy,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: strategyKeys.all,
      });
    },
  });
};

// Reset strategy triggers
export const useResetStrategyTriggers = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: resetStrategyTriggers,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: strategyKeys.all,
      });
    },
  });
};
