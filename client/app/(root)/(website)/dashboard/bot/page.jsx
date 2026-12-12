"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import StrategyCard from "@/components/dashboard/Strategies/StrategyCard";
import EmptyStrategiesState from "@/components/dashboard/Strategies/EmptyStrategiesState";
import CreateStrategyModal from "@/components/dashboard/Strategies/CreateStrategyModal";

import {
  useStrategies,
  useCreateStrategy,
  useUpdateStrategy,
  useStartStrategy,
  useStopStrategy,
  useDeleteStrategy,
  useResetStrategyTriggers,
} from "@/lib/hooks/useStrategies";
import { useMarketPrices } from "@/lib/hooks/useMarketPrices";
export default function StrategiesPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedStrategy, setSelectedStrategy] = useState(null);
  // Fetch strategies from backend
  const {
    data: strategies = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useStrategies();
  const { marketPrices, connectionStatus } = useMarketPrices(strategies);
  // Create strategy mutation
  const createStrategyMutation = useCreateStrategy();
  const startMutation = useStartStrategy();
  const stopMutation = useStopStrategy();
  const deleteMutation = useDeleteStrategy();
  const resetMutation = useResetStrategyTriggers();
  const updateMutation = useUpdateStrategy();

  const handleSaveStrategy = async (strategyData) => {
    if (selectedStrategy) {
      return await updateMutation.mutateAsync({
        strategyId: selectedStrategy.id,
        strategyData,
      });
    }

    return await createStrategyMutation.mutateAsync(strategyData);
  };
  const handleStartStrategy = (strategy) => {
    startMutation.mutate(strategy.id);
  };

  const handleStopStrategy = (strategy) => {
    stopMutation.mutate(strategy.id);
  };

  const handleDeleteStrategy = (strategy) => {
    deleteMutation.mutate(strategy.id);
  };

  const handleResetStrategy = (strategy) => {
    resetMutation.mutate(strategy.id);
  };
  return (
    <main className="bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Strategies
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              Create and manage your automated trading strategies.
            </p>
          </div>

          <Button
            onClick={() => {
              setSelectedStrategy(null);
              setIsCreateOpen(true);
            }}
            className="h-10 gap-1.5 self-start rounded-xl bg-emerald-600 px-4 font-semibold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500 dark:bg-emerald-400 dark:text-zinc-950 dark:shadow-emerald-400/15 dark:hover:bg-emerald-300 sm:self-auto"
          >
            <Plus className="h-4 w-4 stroke-[2.75]" />
            Create Strategy
          </Button>
        </header>

        {/* Strategies Content */}
        {isLoading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading strategies...
          </div>
        ) : isError ? (
          <div className="py-12 text-center">
            <p className="mb-3 text-sm text-red-500">
              {error?.response?.data?.message ||
                "Failed to load strategies. Please try again."}
            </p>

            <Button
              variant="outline"
              onClick={() => refetch()}
            >
              Retry
            </Button>
          </div>
        ) : strategies.length === 0 ? (
          <EmptyStrategiesState
            onCreateStrategy={() => setIsCreateOpen(true)}
          />
        ) : (
          <div>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Your Strategies
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Manage and monitor your automated trading strategies.
                </p>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Market feed:{" "}
                <span
                  className={
                    connectionStatus === "CONNECTED"
                      ? "font-semibold text-emerald-500"
                      : "font-semibold text-amber-500"
                  }
                >
                  {connectionStatus}
                </span>
              </p>
              <span className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                {strategies.length} Total
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {strategies.map((strategy) => (
                <StrategyCard
                  key={strategy.id}
                  strategy={strategy}
                  marketPrice={marketPrices[strategy.symbol?.toUpperCase()]}

                  onStart={handleStartStrategy}
                  onStop={handleStopStrategy}
                  onDelete={handleDeleteStrategy}
                  onReset={handleResetStrategy}
                  onUpdate={(strategy) => {
                    setSelectedStrategy(strategy);
                    setIsCreateOpen(true);
                  }}
                  isStarting={
                    startMutation.isPending &&
                    startMutation.variables === strategy.id
                  }

                  isStopping={
                    stopMutation.isPending &&
                    stopMutation.variables === strategy.id
                  }

                  isDeleting={
                    deleteMutation.isPending &&
                    deleteMutation.variables === strategy.id
                  }

                  isResetting={
                    resetMutation.isPending &&
                    resetMutation.variables === strategy.id
                  }
                />
              ))}
            </div>
          </div>
        )}

        {/* Create Strategy Modal */}
        <CreateStrategyModal
          open={isCreateOpen}
          onOpenChange={(open) => {
            setIsCreateOpen(open);
            if (!open) setSelectedStrategy(null);
          }}
          onClick={() => {
            setSelectedStrategy(null);
            setIsCreateOpen(true);
          }}
          initialData={selectedStrategy}
          onCreateStrategy={handleSaveStrategy}
          isCreating={
            createStrategyMutation.isPending || updateMutation.isPending
          }
          createError={createStrategyMutation.error || updateMutation.error}
        />

      </div>
    </main>
  );
}