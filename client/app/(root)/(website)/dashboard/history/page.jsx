
"use client";

import React, { useMemo, useState } from "react";
import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCalendar,
  FiCheckCircle,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiChevronUp,
  FiClock,
  FiFilter,
  FiLayers,
  FiRefreshCw,
  FiSearch,
  FiTrendingDown,
  FiTrendingUp,
  FiX,
  FiXCircle,
} from "react-icons/fi";

import { useTradeHistory } from "@/lib/hooks/useTradeHistory";
import { useStrategies } from "@/lib/hooks/useStrategies";

const PAGE_LIMIT = 10;

export default function HistoryPage() {
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [strategyId, setStrategyId] = useState("");
  const [symbol, setSymbol] = useState("");
  const [result, setResult] = useState("");

  const [appliedFilters, setAppliedFilters] = useState({
    from: "",
    to: "",
    strategyId: "",
    symbol: "",
    result: "",
  });

  const [expandedTrade, setExpandedTrade] = useState(null);

  const filters = useMemo(
    () => ({
      ...appliedFilters,
      page,
      limit: PAGE_LIMIT,
    }),
    [appliedFilters, page]
  );

  const {
    data,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useTradeHistory(filters);

  const { data: strategies = [] } = useStrategies();

  const statistics = data?.statistics ?? {};
  const trades = data?.trades ?? [];
  const pagination = data?.pagination ?? {};
  const currency = data?.currency || "USD";

  const totalTrades = Number(statistics.totalTrades ?? 0);
  const completedTrades = Number(statistics.completedTrades ?? 0);
  const winningTrades = Number(statistics.winningTrades ?? 0);
  const losingTrades = Number(statistics.losingTrades ?? 0);
  const winRate = Number(statistics.winRate ?? 0);

  const grossProfit = Number(statistics.grossProfit ?? 0);
  const grossLoss = Number(statistics.grossLoss ?? 0);
  const grossPnl = grossProfit - grossLoss;

  const netPnlAvailable = statistics.netPnlAvailable === true;
  const netPnl = statistics.netPnl;

  const activeFilterCount = Object.values(appliedFilters).filter(Boolean).length;

  const applyFilters = () => {
    setPage(1);
    setExpandedTrade(null);

    setAppliedFilters({
      from,
      to,
      strategyId,
      symbol: symbol.trim().toUpperCase(),
      result,
    });
  };

  const clearFilters = () => {
    setFrom("");
    setTo("");
    setStrategyId("");
    setSymbol("");
    setResult("");
    setPage(1);
    setExpandedTrade(null);

    setAppliedFilters({
      from: "",
      to: "",
      strategyId: "",
      symbol: "",
      result: "",
    });
  };

  const toggleTrade = (id) => {
    setExpandedTrade((current) => current === id ? null : id);
  };

  if (isLoading) {
    return <HistoryLoading />;
  }

  if (isError) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
          <FiXCircle size={25} />
        </div>

        <h2 className="mt-4 text-lg font-bold">
          Unable to load trade history
        </h2>

        <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          {error?.response?.data?.message ||
            error?.message ||
            "Something went wrong while fetching your trade history."}
        </p>

        <button
          onClick={() => refetch()}
          className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600"
        >
          <FiRefreshCw />
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-full space-y-5 pb-6 text-slate-900 dark:text-slate-100 animate-in fade-in duration-500">

      {/* HEADER */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Trade History
            </h1>

            <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-400">
              All Time
            </span>
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review your trading performance and explore previous executions.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-violet-400 hover:text-violet-500 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          <FiRefreshCw className={isFetching ? "animate-spin" : ""} />
          Refresh History
        </button>
      </div>

      {/* ALL-TIME PERFORMANCE */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold">
              Overall Performance
            </h2>
            <p className="mt-1 text-[11px] text-slate-400">
              Your complete trading record
            </p>
          </div>

          <span className="rounded-lg bg-violet-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-500">
            Lifetime Statistics
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-100 dark:divide-slate-800 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-[1.15fr_1fr_1fr_1fr]">

          {/* PRIMARY P&L */}
          <div className="relative overflow-hidden p-5 sm:col-span-2 xl:col-span-1">
            <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-violet-500/[0.07] blur-2xl" />

            <p className="relative text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Gross P&L
            </p>

            <h3 className={`relative mt-3 text-3xl font-bold tracking-tight tabular-nums ${
              grossPnl > 0
                ? "text-emerald-500"
                : grossPnl < 0
                ? "text-rose-500"
                : "text-slate-900 dark:text-white"
            }`}>
              {formatMoney(grossPnl, currency, true)}
            </h3>

            <div className="relative mt-4 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-500">
                <FiActivity size={14} />
              </span>

              <span className="text-[11px] text-slate-400">
                Combined realized profit and loss
              </span>
            </div>
          </div>

          {/* TRADE COUNTS */}
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Trade Activity
            </p>

            <div className="mt-3 flex items-end gap-2">
              <span className="text-3xl font-bold tabular-nums">
                {totalTrades}
              </span>
              <span className="mb-1 text-[11px] text-slate-400">
                total trades
              </span>
            </div>

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-violet-500 transition-all"
                style={{
                  width: `${totalTrades ? (completedTrades / totalTrades) * 100 : 0}%`,
                }}
              />
            </div>

            <p className="mt-2 text-[10px] text-slate-400">
              {completedTrades} completed trades
            </p>
          </div>

          {/* WIN RATE */}
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Win Rate
            </p>

            <div className="mt-3 flex items-center gap-3">
              <div
                className="relative flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#10b981 ${winRate}%, rgb(148 163 184 / 0.15) 0)`,
                }}
              >
                <div className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-white text-xs font-bold dark:bg-slate-900">
                  {winRate.toFixed(1)}%
                </div>
              </div>

              <div>
                <p className="text-sm font-bold">
                  {winningTrades} Wins
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {losingTrades} Losses
                </p>
              </div>
            </div>

            <div className="mt-4 flex gap-3 text-[10px]">
              <span className="flex items-center gap-1 text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Winning
              </span>
              <span className="flex items-center gap-1 text-rose-500">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                Losing
              </span>
            </div>
          </div>

          {/* GROSS PROFIT / LOSS */}
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Profit & Loss Breakdown
            </p>

            <div className="mt-3 space-y-3">
              <div>
                <div className="mb-1 flex justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Gross Profit</span>
                  <span className="font-bold text-emerald-500">
                    {formatMoney(grossProfit, currency)}
                  </span>
                </div>

                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{
                      width: `${grossProfit + grossLoss > 0 ? (grossProfit / (grossProfit + grossLoss)) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Gross Loss</span>
                  <span className="font-bold text-rose-500">
                    {formatMoney(grossLoss, currency)}
                  </span>
                </div>

                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-rose-500"
                    style={{
                      width: `${grossProfit + grossLoss > 0 ? (grossLoss / (grossProfit + grossLoss)) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* NET P&L FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              <FiLayers size={14} />
            </span>

            <div>
              <p className="text-[11px] font-semibold">
                Net Profit / Loss
              </p>
              <p className="text-[10px] text-slate-400">
                After trading commissions
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className={`text-sm font-bold ${
              netPnlAvailable
                ? Number(netPnl) >= 0
                  ? "text-emerald-500"
                  : "text-rose-500"
                : "text-amber-500"
            }`}>
              {netPnlAvailable
                ? formatMoney(Number(netPnl), currency, true)
                : "Currently unavailable"}
            </p>

            {!netPnlAvailable && (
              <p className="mt-0.5 text-[10px] text-slate-400">
                Commission conversion is not configured
              </p>
            )}
          </div>
        </div>
      </section>

      {/* HISTORY LEDGER */}
      <section className="space-y-4">

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">
                Trade Ledger
              </h2>

              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {pagination.total ?? 0} RECORDS
              </span>
            </div>

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Search, filter and inspect your previous trading cycles.
            </p>
          </div>

          {activeFilterCount > 0 && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1.5 text-xs font-semibold text-violet-500 hover:text-violet-600"
            >
              <FiX size={13} />
              Clear all filters ({activeFilterCount})
            </button>
          )}
        </div>

        {/* FILTER PANEL */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <FiFilter className="text-violet-500" size={15} />
            <span className="text-xs font-bold">
              Filter Trade History
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <FilterField label="From Date">
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
                className="history-input"
              />
            </FilterField>

            <FilterField label="To Date">
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
                className="history-input"
              />
            </FilterField>

            <FilterField label="Strategy">
              <select
                value={strategyId}
                onChange={(e) => setStrategyId(e.target.value)}
                className="history-input"
              >
                <option value="">All Strategies</option>

                {strategies.map((strategy) => (
                  <option key={strategy.id} value={strategy.id}>
                    {strategy.name}
                  </option>
                ))}
              </select>
            </FilterField>

            <FilterField label="Trading Pair">
              <div className="relative">
                <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />

                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyFilters();
                  }}
                  placeholder="e.g. BTCUSDT"
                  className="history-input pl-9"
                />
              </div>
            </FilterField>

            <FilterField label="Trade Result">
              <select
                value={result}
                onChange={(e) => setResult(e.target.value)}
                className="history-input"
              >
                <option value="">All Results</option>
                <option value="profit">Profitable</option>
                <option value="loss">Loss</option>
              </select>
            </FilterField>

            <div className="flex items-end">
              <button
                onClick={applyFilters}
                className="flex h-[39px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-bold text-white shadow-sm shadow-violet-500/20 transition hover:bg-violet-700"
              >
                <FiFilter size={14} />
                Apply Filters
              </button>
            </div>
          </div>
        </div>

        {/* ACTIVE FILTER CHIPS */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Active:
            </span>

            {appliedFilters.from && (
              <FilterChip
                label={`From ${appliedFilters.from}`}
                onRemove={() => {
                  setFrom("");
                  setAppliedFilters((current) => ({ ...current, from: "" }));
                  setPage(1);
                }}
              />
            )}

            {appliedFilters.to && (
              <FilterChip
                label={`To ${appliedFilters.to}`}
                onRemove={() => {
                  setTo("");
                  setAppliedFilters((current) => ({ ...current, to: "" }));
                  setPage(1);
                }}
              />
            )}

            {appliedFilters.strategyId && (
              <FilterChip
                label={
                  strategies.find((s) => s.id === appliedFilters.strategyId)?.name ||
                  "Strategy"
                }
                onRemove={() => {
                  setStrategyId("");
                  setAppliedFilters((current) => ({ ...current, strategyId: "" }));
                  setPage(1);
                }}
              />
            )}

            {appliedFilters.symbol && (
              <FilterChip
                label={appliedFilters.symbol}
                onRemove={() => {
                  setSymbol("");
                  setAppliedFilters((current) => ({ ...current, symbol: "" }));
                  setPage(1);
                }}
              />
            )}

            {appliedFilters.result && (
              <FilterChip
                label={appliedFilters.result === "profit" ? "Profitable" : "Loss"}
                onRemove={() => {
                  setResult("");
                  setAppliedFilters((current) => ({ ...current, result: "" }));
                  setPage(1);
                }}
              />
            )}
          </div>
        )}

        {/* RESULTS */}
        <div className="space-y-3">
          {trades.length === 0 ? (
            <EmptyHistory />
          ) : (
            trades.map((trade) => (
              <HistoryTradeCard
                key={trade.id}
                trade={trade}
                currency={currency}
                expanded={expandedTrade === trade.id}
                onToggle={() => setExpandedTrade(
                  (current) => current === trade.id ? null : trade.id
                )}
              />
            ))
          )}
        </div>

        {/* PAGINATION */}
        {(pagination.totalPages ?? 1) > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing page {pagination.page} of {pagination.totalPages}
              {" · "}
              {pagination.total} trades
            </p>

            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1 || isFetching}
                onClick={() => {
                  setPage((current) => current - 1);
                  setExpandedTrade(null);
                }}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-violet-400 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              >
                <FiChevronLeft />
                Previous
              </button>

              <button
                disabled={page >= pagination.totalPages || isFetching}
                onClick={() => {
                  setPage((current) => current + 1);
                  setExpandedTrade(null);
                }}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-violet-400 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              >
                Next
                <FiChevronRight />
              </button>
            </div>
          </div>
        )}

        {isFetching && (
          <p className="text-center text-[11px] text-slate-400">
            Updating trade history...
          </p>
        )}
      </section>
    </div>
  );
}

// ------------------------------------------------------
// FILTER COMPONENTS
// ------------------------------------------------------

function FilterField({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </span>
      {children}
    </label>
  );
}

function FilterChip({ label, onRemove }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[10px] font-semibold text-violet-600 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-400">
      {label}
      <button onClick={onRemove} className="hover:text-rose-500">
        <FiX size={12} />
      </button>
    </span>
  );
}

// ------------------------------------------------------
// HISTORY TRADE CARD
// ------------------------------------------------------

function HistoryTradeCard({ trade, currency, expanded, onToggle }) {
  const orders = trade.orders ?? [];
  const entryOrder = orders.find((order) => order.role === "ENTRY");

  const exitOrders = orders.filter(
    (order) => order.role !== "ENTRY"
  );

  const filledExit = exitOrders.find(
    (order) => order.status === "FILLED"
  );

  const grossAvailable = trade.pnl?.gross?.isAvailable === true;
  const grossValue =
    trade.pnl?.gross?.amount == null
      ? null
      : Number(trade.pnl.gross.amount);

  const isLong = (entryOrder?.side || "BUY") === "BUY";

  const entryPrice = getOrderPrice(entryOrder);
  const exitPrice = getOrderPrice(filledExit);

  const strategyName = trade.strategy?.name || "Trading Strategy";
  const symbol = formatSymbol(trade.strategy?.symbol);

  return (
    <div className={`overflow-hidden rounded-2xl border bg-white transition-all dark:bg-slate-900 ${
      expanded
        ? "border-violet-300 shadow-md shadow-violet-500/5 dark:border-violet-500/30"
        : "border-slate-200 shadow-sm dark:border-slate-800"
    }`}>
      {/* LEDGER ROW */}
      <button
        onClick={onToggle}
        className="w-full text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
      >
        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto] sm:items-center sm:gap-3 sm:px-5">

          {/* TRADE IDENTITY */}
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isLong
                ? "bg-emerald-500/10 text-emerald-500"
                : "bg-rose-500/10 text-rose-500"
            }`}>
              {isLong ? <FiArrowUpRight size={20} /> : <FiArrowDownRight size={20} />}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">
                  {symbol}
                </p>
                <StatusBadge status={trade.status} />
              </div>

              <p className="mt-1 truncate text-[11px] text-slate-400">
                {strategyName} · Cycle #{trade.executionCycle}
              </p>
            </div>
          </div>

          {/* ENTRY / EXIT */}
          <div className="grid grid-cols-2 gap-3 sm:block">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                Entry
              </p>
              <p className="mt-1 text-xs font-bold tabular-nums">
                {entryPrice !== null ? formatPrice(entryPrice) : "—"}
              </p>
            </div>

            <div className="sm:hidden">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                Exit
              </p>
              <p className="mt-1 text-xs font-bold tabular-nums">
                {exitPrice !== null ? formatPrice(exitPrice) : "—"}
              </p>
            </div>
          </div>

          <div className="hidden sm:block">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Exit
            </p>
            <p className="mt-1 text-xs font-bold tabular-nums">
              {exitPrice !== null ? formatPrice(exitPrice) : "—"}
            </p>
          </div>

          {/* DATE */}
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Last Activity
            </p>
            <p className="mt-1 text-xs font-semibold">
              {formatDateTime(trade.latestActivity)}
            </p>
          </div>

          {/* P&L */}
          <div className="flex items-center justify-between gap-3 sm:block sm:text-right">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                Gross P&L
              </p>

              <p className={`mt-1 text-base font-bold tabular-nums ${
                !grossAvailable || grossValue === null
                  ? "text-slate-400"
                  : grossValue > 0
                  ? "text-emerald-500"
                  : grossValue < 0
                  ? "text-rose-500"
                  : "text-slate-500"
              }`}>
                {grossAvailable && grossValue !== null
                  ? formatMoney(grossValue, currency, true)
                  : "—"}
              </p>
            </div>

            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 dark:border-slate-700 sm:ml-auto sm:mt-2">
              {expanded ? <FiChevronUp /> : <FiChevronDown />}
            </span>
          </div>
        </div>
      </button>

      {/* EXECUTION DETAILS */}
      {expanded && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold">
                Execution Timeline
              </h4>
              <p className="mt-1 text-[11px] text-slate-400">
                Complete order activity for this trading cycle
              </p>
            </div>

            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              {orders.length} EXECUTIONS
            </span>
          </div>

          <div className="space-y-2">
            {orders.map((order) => (
              <HistoryExecutionRow key={order.id} order={order} />
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <DetailMetric
              title="Gross P&L"
              value={
                grossAvailable && grossValue !== null
                  ? formatMoney(grossValue, currency, true)
                  : "Unavailable"
              }
              color={
                grossValue > 0
                  ? "text-emerald-500"
                  : grossValue < 0
                  ? "text-rose-500"
                  : "text-slate-500"
              }
            />

            <DetailMetric
              title="Net P&L"
              value={
                trade.pnl?.net?.isAvailable
                  ? formatMoney(Number(trade.pnl.net.amount), currency, true)
                  : "Unavailable"
              }
              color="text-slate-600 dark:text-slate-300"
            />

            <DetailMetric
              title="Executed Quantity"
              value={`${trade.exposure?.entryQuantity ?? "0"} ${getBaseAsset(trade.strategy?.symbol)}`}
              color="text-slate-600 dark:text-slate-300"
            />
          </div>

          {(trade.pnl?.commissions ?? []).length > 0 && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Recorded Commissions
              </p>

              <div className="flex flex-wrap gap-2">
                {trade.pnl.commissions.map((commission) => (
                  <span
                    key={commission.asset}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {commission.asset}: {commission.amount}
                  </span>
                ))}
              </div>
            </div>
          )}

          {!trade.pnl?.net?.isAvailable && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/5 dark:text-amber-400">
              {trade.pnl?.net?.reason ||
                "Net P&L is currently unavailable because commission conversion is not configured."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------
// EXECUTION ROW
// ------------------------------------------------------

function HistoryExecutionRow({ order }) {
  const roleLabels = {
    ENTRY: "ENTRY",
    TAKE_PROFIT: "TAKE PROFIT",
    STOP_LOSS: "STOP LOSS",
  };

  const roleStyle =
    order.role === "ENTRY"
      ? "bg-blue-500/10 text-blue-500"
      : order.role === "TAKE_PROFIT"
      ? "bg-emerald-500/10 text-emerald-500"
      : "bg-rose-500/10 text-rose-500";

  const price = getOrderPrice(order);

  return (
    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-[1.4fr_0.7fr_1fr_1fr_1fr] sm:items-center sm:gap-2 sm:px-4">
      <div className="flex items-center gap-2">
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${roleStyle}`}>
          <FiActivity size={15} />
        </div>

        <div>
          <p className="text-xs font-bold">
            {roleLabels[order.role] || order.role}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {order.type}
          </p>
        </div>
      </div>

      <div>
        <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
          Side
        </p>
        <span className={`text-xs font-bold ${
          order.side === "BUY" ? "text-emerald-500" : "text-rose-500"
        }`}>
          {order.side}
        </span>
      </div>

      <div>
        <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
          Price
        </p>
        <p className="text-xs font-semibold tabular-nums">
          {price !== null ? formatPrice(price) : "Market"}
        </p>
      </div>

      <div>
        <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
          Executed / Quantity
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-300">
          {order.executedQuantity ?? "0"} / {order.quantity ?? "0"}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 sm:block">
        <div>
          <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
            Time
          </p>
          <p className="text-[11px] text-slate-400">
            {formatTime(order.filledAt || order.submittedAt)}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
    </div>
  );
}

// ------------------------------------------------------
// SHARED UI
// ------------------------------------------------------

function DetailMetric({ title, value, color }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
        {title}
      </p>
      <p className={`mt-2 text-base font-bold ${color}`}>
        {value}
      </p>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    COMPLETED: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    FILLED: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    RUNNING: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    NEW: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    PENDING: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    PARTIALLY_FILLED: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    INCOMPLETE: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    UNEXECUTED: "bg-slate-500/10 text-slate-500 dark:text-slate-400",
    RECONCILIATION_REQUIRED: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    CANCELED: "bg-slate-500/10 text-slate-500 dark:text-slate-400",
    CANCELLED: "bg-slate-500/10 text-slate-500 dark:text-slate-400",
    EXPIRED: "bg-slate-500/10 text-slate-500 dark:text-slate-400",
    REJECTED: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  };

  const icons = {
    COMPLETED: <FiCheckCircle />,
    FILLED: <FiCheckCircle />,
    RUNNING: <FiActivity />,
    NEW: <FiActivity />,
    PENDING: <FiClock />,
    PARTIALLY_FILLED: <FiClock />,
    INCOMPLETE: <FiClock />,
    UNEXECUTED: <FiClock />,
    RECONCILIATION_REQUIRED: <FiXCircle />,
    CANCELED: <FiXCircle />,
    CANCELLED: <FiXCircle />,
    EXPIRED: <FiXCircle />,
    REJECTED: <FiXCircle />,
  };

  const normalized = status || "PENDING";

  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide ${
      styles[normalized] || styles.PENDING
    }`}>
      {icons[normalized] || <FiClock />}
      {normalized.replaceAll("_", " ")}
    </span>
  );
}

function EmptyHistory() {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-slate-700 dark:bg-slate-900">
      <FiLayers className="mx-auto text-3xl text-slate-300 dark:text-slate-600" />
      <p className="mt-3 text-sm font-semibold">
        No trades found
      </p>
      <p className="mt-1 text-xs text-slate-400">
        Try changing your filters to see more trade records.
      </p>
    </div>
  );
}

function HistoryLoading() {
  return (
    <div className="min-h-full space-y-5 pb-6">
      <div className="h-12 w-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />

      <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />

      <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />

      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
        />
      ))}
    </div>
  );
}

// ------------------------------------------------------
// HELPERS
// ------------------------------------------------------

function formatMoney(value, currency = "USD", showSign = false) {
  const amount = Number(value ?? 0);

  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));

  if (showSign && amount > 0) return `+${formatted}`;
  if (amount < 0) return `-${formatted}`;

  return formatted;
}

function formatPrice(value) {
  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
}

function formatSymbol(symbol) {
  if (!symbol) return "—";
  return symbol.replace(/USDT$/, "/USDT");
}

function getBaseAsset(symbol) {
  if (!symbol) return "";
  return symbol.replace(/USDT$/, "");
}

function getOrderPrice(order) {
  if (!order) return null;

  if (order.price !== null && order.price !== undefined) {
    return Number(order.price);
  }

  if (order.stopPrice !== null && order.stopPrice !== undefined) {
    return Number(order.stopPrice);
  }

  const quantity = Number(order.executedQuantity ?? 0);
  const quote = Number(order.executedQuoteQty ?? 0);

  if (quantity > 0 && quote > 0) {
    return quote / quantity;
  }

  return null;
}

function formatTime(date) {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(date) {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
