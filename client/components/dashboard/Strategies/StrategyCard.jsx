
"use client";

import React from "react";
import {
  Activity,
  Play,
  Square,
  Pencil,
  Trash2,
  RotateCcw,
  Layers,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const formatPrice = (value) => {
  if (value === null || value === undefined || value === "") return "—";

  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: 8,
  });
};

const formatMode = (mode, value) => {
  if (value === null || value === undefined) return "—";

  return mode === "PERCENTAGE"
    ? `${formatPrice(value)}%`
    : `${formatPrice(value)} USDT`;
};

const getStatusStyles = (status) => {
  switch (status?.toUpperCase()) {
    case "RUNNING":
      return "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400";
    case "PAUSED":
      return "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400";
    case "STOPPED":
      return "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400";
    default:
      return "bg-blue-500/10 text-blue-600 ring-blue-500/20 dark:text-blue-400";
  }
};

const getStatusLabel = (status) => {
  const normalized = status?.toUpperCase();

  if (normalized === "RUNNING") return "Running";
  if (normalized === "PAUSED") return "Paused";
  if (normalized === "STOPPED") return "Stopped";

  return status || "Unknown";
};

function StatItem({ label, value }) {
  return (
    <div className="min-w-0 rounded-lg bg-muted/50 px-3 py-2">
      <p className="text-[10px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-mono text-sm font-bold text-foreground">
        {value}
      </p>
    </div>
  );
}

function LadderSection({ strategy, type }) {
  const isUpper = type === "upper";

  const config = isUpper
    ? {
      enabled: strategy.upperEnabled,
      trigger: strategy.upperTrigger,
      orders: strategy.upperOrderCount,
      spacingMode: strategy.upperSpacingMode,
      spacingValue: strategy.upperSpacingValue,
      capital: strategy.upperCapital,
      tpMode: strategy.upperTakeProfitMode,
      tpValue: strategy.upperTakeProfitValue,
      slMode: strategy.upperStopLossMode,
      slValue: strategy.upperStopLossValue,
    }
    : {
      enabled: strategy.lowerEnabled,
      trigger: strategy.lowerTrigger,
      orders: strategy.lowerOrderCount,
      spacingMode: strategy.lowerSpacingMode,
      spacingValue: strategy.lowerSpacingValue,
      capital: strategy.lowerCapital,
      tpMode: strategy.lowerTakeProfitMode,
      tpValue: strategy.lowerTakeProfitValue,
      slMode: strategy.lowerStopLossMode,
      slValue: strategy.lowerStopLossValue,
    };

  const accent = isUpper
    ? "text-rose-600 dark:text-rose-400"
    : "text-emerald-600 dark:text-emerald-400";

  const Icon = isUpper ? TrendingUp : TrendingDown;

  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-background/70 p-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className={`flex min-w-0 items-center gap-1.5 text-[11px] font-bold ${accent}`}>
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{isUpper ? "UPPER" : "LOWER"} LADDER</span>
        </div>

        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${config.enabled
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-muted text-muted-foreground"
            }`}
        >
          {config.enabled ? "ON" : "OFF"}
        </span>
      </div>

      {config.enabled ? (
        <>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">Trigger</span>
              <span className="truncate text-xs font-bold tabular-nums text-foreground">
                {formatPrice(config.trigger)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">Levels</span>
              <span className="text-xs font-semibold text-foreground">
                {config.orders ?? "—"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">Spacing</span>
              <span className="truncate text-xs font-semibold text-foreground">
                {formatMode(config.spacingMode, config.spacingValue)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">Capital</span>
              <span className="truncate text-xs font-semibold text-foreground">
                {formatPrice(config.capital)} USDT
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-border/60 pt-3">
            <div className="rounded-lg bg-emerald-500/5 px-2 py-2">
              <p className="text-[9px] font-medium text-muted-foreground">Take Profit</p>
              <p className="mt-1 truncate text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                {formatMode(config.tpMode, config.tpValue)}
              </p>
            </div>

            <div className="rounded-lg bg-rose-500/5 px-2 py-2">
              <p className="text-[9px] font-medium text-muted-foreground">Stop Loss</p>
              <p className="mt-1 truncate text-[11px] font-bold text-rose-600 dark:text-rose-400">
                {formatMode(config.slMode, config.slValue)}
              </p>
            </div>
          </div>
        </>
      ) : (
        <div className="flex min-h-[145px] items-center justify-center">
          <p className="text-xs text-muted-foreground">Ladder disabled</p>
        </div>
      )}
    </div>
  );
}

export default function StrategyCard({
  strategy,
  marketPrice,
  onStart,
  onStop,
  onUpdate,
  onDelete,
  onReset,
  isStarting = false,
  isStopping = false,
  isDeleting = false,
  isResetting = false,
}) {
  const status = strategy.status?.toUpperCase();

  const isRunning = status === "RUNNING";
  const isPaused = status === "PAUSED";
  const isStopped = status === "STOPPED";

  const canStart = isStopped || isPaused;
  const canStop = isRunning || isPaused;
  const canModify = isStopped;

  const totalLevels =
    (strategy.upperEnabled ? Number(strategy.upperOrderCount || 0) : 0) +
    (strategy.lowerEnabled ? Number(strategy.lowerOrderCount || 0) : 0);

  const executionCycle = strategy.executionCycle ?? 1;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/30 hover:shadow-xl hover:shadow-emerald-950/5 dark:hover:shadow-black/20">

      {/* Ambient Accent */}
      <div className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-emerald-500/5 blur-3xl transition-all group-hover:bg-emerald-500/10" />

      {/* Header */}
      <div className="relative border-b border-border/60 px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-bold tracking-tight text-foreground">
                {strategy.name}
              </h3>

              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold ring-1 ring-inset ${getStatusStyles(status)}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {getStatusLabel(status)}
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Activity className="h-3 w-3 text-emerald-500" />
              <span className="font-mono font-bold text-foreground">
                {strategy.symbol}
              </span>
              <span>·</span>
              <span>SPOT</span>
            </div>
          </div>

          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/15 bg-emerald-500/5">
            <Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          {isRunning && (
            <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground">
                    LIVE MARKET PRICE
                  </p>

                  <p className="mt-1 font-mono  font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {marketPrice?.price != null
                      ? formatPrice(marketPrice.price)
                      : "Waiting for price..."}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  LIVE
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Statistics */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <StatItem
            label="Reference"
            value={formatPrice(strategy.referencePrice)}
          />
          <StatItem
            label="Total Levels"
            value={totalLevels}
          />
          <StatItem
            label="Cycle"
            value={`#${executionCycle}`}
          />
        </div>
      </div>

      {/* Ladder Configuration */}
      <div className="relative flex-1 p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <LadderSection strategy={strategy} type="upper" />
          <LadderSection strategy={strategy} type="lower" />
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
          <span className="text-[10px] text-muted-foreground">
            Risk Configuration
          </span>
          <span className="text-[10px] font-semibold text-foreground">
            Independent TP / SL
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="relative border-t border-border/60 bg-muted/20 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {canStart && (
            <Button
              size="sm"
              onClick={() => onStart?.(strategy)}
              disabled={isStarting}
              className="h-8 gap-1.5 rounded-lg bg-emerald-600 px-2 text-xs font-semibold text-white hover:bg-emerald-500 dark:bg-emerald-400 dark:text-zinc-950 dark:hover:bg-emerald-300"
            >
              <Play className="h-3 w-3" />
              {isStarting ? "Starting..." : "Start"}
            </Button>
          )}

          {canStop && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onStop?.(strategy)}
              disabled={isStopping}
              className="h-8 gap-1.5 rounded-lg px-2 text-xs"
            >
              <Square className="h-3 w-3" />
              {isStopping ? "Stopping..." : "Stop"}
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={() => onUpdate?.(strategy)}
            disabled={!canModify}
            className="h-8 gap-1.5 rounded-lg px-2 text-xs"
            title={!canModify ? "Stop the strategy before updating it" : "Update strategy"}
          >
            <Pencil className="h-3 w-3" />
            Update
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => onReset?.(strategy)}
            disabled={!canModify || isResetting}
            className="h-8 gap-1.5 rounded-lg px-2 text-xs"
            title={!canModify ? "Stop the strategy before resetting triggers" : "Reset triggers"}
          >
            <RotateCcw className="h-3 w-3" />
            {isResetting ? "Resetting..." : "Reset"}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (
                window.confirm(
                  `Are you sure you want to delete "${strategy.name}"?`
                )
              ) {
                onDelete?.(strategy);
              }
            }}
            disabled={!canModify || isDeleting}
            className="h-8 gap-1.5 rounded-lg border-rose-500/20 px-2 text-xs text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400"
            title={!canModify ? "Stop the strategy before deleting it" : "Delete strategy"}
          >
            <Trash2 className="h-3 w-3" />
            {isDeleting ? "Deleting..." : "Delete"}
          </Button>
        </div>

        {!canModify && (
          <p className="mt-2 text-center text-[10px] text-muted-foreground">
            Stop this strategy before updating, resetting, or deleting it.
          </p>
        )}
      </div>
    </article>
  );
}
