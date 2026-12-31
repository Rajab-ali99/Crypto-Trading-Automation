
"use client";

import React, { useState } from "react";
import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiBarChart2,
  FiCheckCircle,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiChevronUp,
  FiClock,
  FiDollarSign,
  FiLayers,
  FiRefreshCw,
  FiTrendingDown,
  FiTrendingUp,
  FiXCircle,
} from "react-icons/fi";

import { useOrders } from "@/lib/hooks/useOrders";

const PAGE_LIMIT = 10;

const filters = [
  { label: "All Trades", value: "ALL" },
  { label: "Running", value: "RUNNING" },
  { label: "Pending", value: "PENDING" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Incomplete", value: "INCOMPLETE" },
];

// ------------------------------------------------------
// MAIN PAGE
// ------------------------------------------------------

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [expandedTrade, setExpandedTrade] = useState(null);

  const {
    data,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useOrders({
    page,
    limit: PAGE_LIMIT,
  });

  const statistics = data?.statistics ?? {};
  const trades = data?.trades ?? [];
  const pagination = data?.pagination ?? {};

  const currency = data?.currency || "USD";

  const filteredTrades =
    activeFilter === "ALL"
      ? trades
      : trades.filter((trade) => trade.status === activeFilter);

  const totalTrades = statistics.totalTrades ?? 0;
  const completedTrades = statistics.completedTrades ?? 0;
  const winningTrades = statistics.winningTrades ?? 0;
  const losingTrades = statistics.losingTrades ?? 0;
  const winRate = Number(statistics.winRate ?? 0);

  const grossProfit = Number(statistics.grossProfit ?? 0);
  const grossLoss = Number(statistics.grossLoss ?? 0);
  const grossPnl = grossProfit - grossLoss;

  const netPnlAvailable = statistics.netPnlAvailable === true;
  const netPnl = statistics.netPnl;

  const activeTrades = totalTrades - completedTrades;

  const toggleTrade = (id) => {
    setExpandedTrade((current) => (current === id ? null : id));
  };

  const handleFilterChange = (value) => {
    setActiveFilter(value);
    setExpandedTrade(null);
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    setExpandedTrade(null);
  };

  // ----------------------------------------------------
  // LOADING
  // ----------------------------------------------------

  if (isLoading) {
    return <OrdersLoading />;
  }

  // ----------------------------------------------------
  // ERROR
  // ----------------------------------------------------

  if (isError) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
          <FiXCircle size={25} />
        </div>

        <h2 className="mt-4 text-lg font-bold">
          Unable to load today's orders
        </h2>

        <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          {error?.response?.data?.message ||
            error?.message ||
            "Something went wrong while fetching your orders."}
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

  // ----------------------------------------------------
  // PAGE
  // ----------------------------------------------------

  return (
    <div className="min-h-full space-y-5 pb-6 text-slate-900 dark:text-slate-100 animate-in fade-in duration-500">

      {/* PAGE HEADER */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Orders
            </h1>

            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
              Today
            </span>
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Monitor your trades, execution activity and daily performance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Trading Engine Active
          </span>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh orders"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-emerald-400 hover:text-emerald-500 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900"
          >
            <FiRefreshCw className={isFetching ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* STATISTICS */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">
              Today's Performance
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Overview of your trading activity
            </p>
          </div>

          <span className="text-xs text-slate-400 dark:text-slate-500">
            {data?.date
              ? formatDate(data.date)
              : "Daily overview"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Trades"
            value={totalTrades}
            subtitle="Trades executed today"
            icon={<FiLayers />}
            iconColor="text-blue-500"
            iconBg="bg-blue-500/10"
            footer={`${completedTrades} completed · ${activeTrades} active`}
          />

          <StatCard
            title="Completed Trades"
            value={completedTrades}
            subtitle="Successfully closed"
            icon={<FiCheckCircle />}
            iconColor="text-emerald-500"
            iconBg="bg-emerald-500/10"
            footer={`${winningTrades} profitable · ${losingTrades} losing`}
          />

          <StatCard
            title="Win Rate"
            value={`${winRate.toFixed(2)}%`}
            subtitle="Based on completed trades"
            icon={<FiBarChart2 />}
            iconColor="text-violet-500"
            iconBg="bg-violet-500/10"
            footer={`${winningTrades} wins out of ${completedTrades} trades`}
          />

          <StatCard
            title="Gross P&L"
            value={formatMoney(grossPnl, currency, true)}
            subtitle="Today's realized result"
            icon={<FiDollarSign />}
            iconColor="text-rose-500"
            iconBg="bg-rose-500/10"
            footer="Before trading commissions"
            negative={grossPnl < 0}
            positive={grossPnl > 0}
          />
        </div>
      </section>

      {/* P&L OVERVIEW */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">

        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
              <FiActivity size={17} />
            </div>

            <div>
              <h2 className="text-sm font-bold">
                Daily P&L Overview
              </h2>
              <p className="text-[11px] text-slate-400">
                Today's realized trading performance
              </p>
            </div>
          </div>

          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            {currency}
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_220px]">

          {/* REAL PROFIT / LOSS CHART */}
          <div className="flex min-h-[190px] flex-col justify-center p-4 sm:p-5">
            <ProfitLossChart
              profit={grossProfit}
              loss={grossLoss}
              currency={currency}
            />
          </div>

          {/* SUMMARY */}
          <div className="grid grid-cols-3 border-t border-slate-100 dark:border-slate-800 xl:grid-cols-1 xl:border-l xl:border-t-0">

            <PnlSummary
              title="Gross Profit"
              value={formatMoney(grossProfit, currency, true)}
              icon={<FiTrendingUp />}
              positive
              footer="Winning trades"
            />

            <PnlSummary
              title="Gross Loss"
              value={formatMoney(-grossLoss, currency, true)}
              icon={<FiTrendingDown />}
              negative
              footer="Losing trades"
            />

            <PnlSummary
              title="Net P&L"
              value={
                netPnlAvailable
                  ? formatMoney(Number(netPnl), currency, true)
                  : "Unavailable"
              }
              footer={
                netPnlAvailable
                  ? "After commissions"
                  : "Commission conversion is not configured"
              }
            />
          </div>
        </div>
      </section>

      {/* TODAY'S TRADES */}
      <section className="space-y-4">

        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">
                Today's Trades
              </h2>

              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {pagination.total ?? totalTrades} TRADES
              </span>
            </div>

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Individual trading cycles with their execution details.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {filters.map((filter) => (
              <button
                key={filter.value}
                onClick={() => handleFilterChange(filter.value)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                  activeFilter === filter.value
                    ? "bg-emerald-500 text-white shadow-sm shadow-emerald-500/20"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* TRADES */}
        <div className="space-y-3">
          {filteredTrades.length === 0 ? (
            <EmptyTrades />
          ) : (
            filteredTrades.map((trade) => (
              <TradeCard
                key={trade.id}
                trade={trade}
                currency={currency}
                expanded={expandedTrade === trade.id}
                onToggle={() => toggleTrade(trade.id)}
              />
            ))
          )}
        </div>

        {/* PAGINATION */}
        {(pagination.totalPages ?? 1) > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Page {pagination.page} of {pagination.totalPages}
              {" · "}
              {pagination.total} total trades
            </p>

            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => handlePageChange(page - 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              >
                <FiChevronLeft />
                Previous
              </button>

              <button
                disabled={page >= pagination.totalPages}
                onClick={() => handlePageChange(page + 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              >
                Next
                <FiChevronRight />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ------------------------------------------------------
// STATISTIC CARD
// ------------------------------------------------------

function StatCard({
  title,
  value,
  subtitle,
  icon,
  iconColor,
  iconBg,
  footer,
  negative,
  positive,
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-500/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-500/30">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {title}
          </p>

          <h3
            className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
              negative
                ? "text-rose-500"
                : positive
                ? "text-emerald-500"
                : "text-slate-900 dark:text-white"
            }`}
          >
            {value}
          </h3>

          <p className="mt-1 text-[11px] text-slate-400">
            {subtitle}
          </p>
        </div>

        <div className={`flex h-10 w-10 items-center justify-center rounded-xl text-xl ${iconBg} ${iconColor}`}>
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {footer}
        </p>
      </div>

      <div className="absolute -bottom-10 -right-8 h-24 w-24 rounded-full bg-emerald-500/[0.035] blur-2xl transition-all group-hover:bg-emerald-500/10" />
    </div>
  );
}

// ------------------------------------------------------
// REAL P&L VISUALIZATION
// ------------------------------------------------------

function ProfitLossChart({ profit, loss, currency }) {
  const total = profit + loss;
  const max = Math.max(profit, loss, 1);

  const profitWidth = (profit / max) * 100;
  const lossWidth = (loss / max) * 100;

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Profit / Loss Distribution
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Based on completed trades
          </p>
        </div>

        <div className="text-right">
          <p className="text-[10px] text-slate-400">
            Total gross activity
          </p>
          <p className="mt-1 text-sm font-bold tabular-nums">
            {formatMoney(total, currency)}
          </p>
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Gross Profit
            </span>
            <span className="text-xs font-bold tabular-nums text-emerald-500">
              {formatMoney(profit, currency)}
            </span>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-700"
              style={{ width: `${profitWidth}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Gross Loss
            </span>
            <span className="text-xs font-bold tabular-nums text-rose-500">
              {formatMoney(loss, currency)}
            </span>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-700"
              style={{ width: `${lossWidth}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <span className="text-[10px] text-slate-400">
          {currency} · Daily realized results
        </span>

        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          {profit === 0 && loss === 0
            ? "No realized P&L yet"
            : `${profit > loss ? "Profit exceeds loss" : profit < loss ? "Loss exceeds profit" : "Profit and loss are equal"}`}
        </span>
      </div>
    </div>
  );
}

// ------------------------------------------------------
// P&L SUMMARY
// ------------------------------------------------------

function PnlSummary({ title, value, icon, positive, negative, footer }) {
  return (
    <div className="border-r border-slate-100 p-3 last:border-r-0 dark:border-slate-800 xl:border-b xl:border-r-0 xl:p-4">
      <p className="text-[11px] text-slate-400">{title}</p>

      <p
        className={`mt-1.5 text-lg font-bold tabular-nums ${
          positive
            ? "text-emerald-500"
            : negative
            ? "text-rose-500"
            : "text-slate-500 dark:text-slate-300"
        }`}
      >
        {value}
      </p>

      <div
        className={`mt-1 flex items-center gap-1 text-[10px] ${
          positive
            ? "text-emerald-500"
            : negative
            ? "text-rose-500"
            : "text-slate-400"
        }`}
      >
        {icon}
        {footer}
      </div>
    </div>
  );
}

// ------------------------------------------------------
// TRADE CARD
// ------------------------------------------------------

function TradeCard({ trade, currency, expanded, onToggle }) {
  const orders = trade.orders ?? [];

  const entryOrder = orders.find((order) => order.role === "ENTRY");

  const exitOrders = orders.filter(
    (order) => order.role !== "ENTRY"
  );

  const filledExit = exitOrders.find(
    (order) => order.status === "FILLED"
  );

  const side = trade.strategyLevel?.side || entryOrder?.side || "BUY";
  const isLong = side === "BUY";

  const entryPrice = getOrderPrice(entryOrder);
  const exitPrice = filledExit ? getOrderPrice(filledExit) : null;

  const grossAmount = trade.pnl?.gross?.amount;
  const grossAvailable = trade.pnl?.gross?.isAvailable === true;
  const grossValue = grossAmount == null ? null : Number(grossAmount);

  const commissions = trade.pnl?.commissions ?? [];

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white transition-all duration-300 dark:bg-slate-900 ${
        expanded
          ? "border-emerald-300 shadow-md shadow-emerald-500/5 dark:border-emerald-500/30"
          : "border-slate-200 shadow-sm dark:border-slate-800"
      }`}
    >
      {/* MAIN TRADE ROW */}
      <button
        onClick={onToggle}
        className="w-full text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
      >
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  isLong
                    ? "bg-emerald-500/10 text-emerald-500"
                    : "bg-rose-500/10 text-rose-500"
                }`}
              >
                {isLong ? (
                  <FiArrowUpRight size={20} />
                ) : (
                  <FiArrowDownRight size={20} />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold tracking-tight">
                    {formatSymbol(trade.strategy?.symbol)}
                  </h3>

                  <StatusBadge status={trade.status} />

                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    CYCLE #{trade.executionCycle}
                  </span>
                </div>

                <p className="mt-1 truncate text-xs text-slate-400">
                  {trade.strategy?.name || "Trading Strategy"}
                  {trade.strategyLevel?.levelNumber
                    ? ` · Level ${trade.strategyLevel.levelNumber}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Gross P&L
                </p>

                <p
                  className={`mt-1 text-base font-bold tabular-nums ${
                    grossValue === null || !grossAvailable
                      ? "text-slate-400"
                      : grossValue > 0
                      ? "text-emerald-500"
                      : grossValue < 0
                      ? "text-rose-500"
                      : "text-slate-500"
                  }`}
                >
                  {grossAvailable && grossValue !== null
                    ? formatMoney(grossValue, currency, true)
                    : "—"}
                </p>
              </div>

              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 dark:border-slate-700">
                {expanded ? <FiChevronUp /> : <FiChevronDown />}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <TradeMetric
              label="Entry Price"
              value={entryPrice !== null ? formatPrice(entryPrice) : "—"}
            />

            <TradeMetric
              label="Exit Price"
              value={exitPrice !== null ? formatPrice(exitPrice) : "Not exited"}
            />

            <TradeMetric
              label="Executed Quantity"
              value={`${trade.exposure?.entryQuantity ?? "0"} ${getBaseAsset(trade.strategy?.symbol)}`}
            />

            <TradeMetric
              label="Last Activity"
              value={formatTime(trade.latestActivity, dataTimeZone(trade))}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <FiLayers />
                {orders.length} executions
              </span>

              <span className="hidden h-3 w-px bg-slate-200 dark:bg-slate-700 sm:block" />

              <span>{isLong ? "LONG" : "SHORT"} POSITION</span>
            </div>

            <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {expanded ? "Hide details" : "View execution details"}
              <FiChevronDown size={12} />
            </span>
          </div>
        </div>
      </button>

      {/* EXPANDED EXECUTION DETAILS */}
      {expanded && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold">
                Execution Details
              </h4>

              <p className="mt-1 text-[11px] text-slate-400">
                Orders associated with this trading cycle
              </p>
            </div>

            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              {orders.length} ORDERS
            </span>
          </div>

          <div className="space-y-2">
            {orders.map((order) => (
              <ExecutionRow
                key={order.id}
                order={order}
                currency={currency}
              />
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
              color="text-slate-500 dark:text-slate-300"
            />

            <DetailMetric
              title="Commission Records"
              value={`${commissions.length} assets`}
              color="text-slate-500 dark:text-slate-300"
            />
          </div>

          {commissions.length > 0 && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Recorded Commissions
              </p>

              <div className="flex flex-wrap gap-2">
                {commissions.map((commission) => (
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

          {!trade.pnl?.net?.isAvailable &&
            trade.status === "COMPLETED" && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/20 dark:bg-amber-500/5">
                <FiActivity className="mt-0.5 shrink-0 text-amber-500" />

                <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
                  {trade.pnl?.net?.reason ||
                    "Net P&L is currently unavailable."}
                  {" "}Gross P&L is displayed separately.
                </p>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------
// EXECUTION ROW
// ------------------------------------------------------

function ExecutionRow({ order }) {
  const isBuy = order.side === "BUY";
  const orderPrice = getOrderPrice(order);

  const roleLabels = {
    ENTRY: "ENTRY",
    TAKE_PROFIT: "TAKE PROFIT",
    STOP_LOSS: "STOP LOSS",
  };

  const role = roleLabels[order.role] || order.role;

  const roleStyle =
    order.role === "ENTRY"
      ? "bg-blue-500/10 text-blue-500"
      : order.role === "TAKE_PROFIT"
      ? "bg-emerald-500/10 text-emerald-500"
      : "bg-rose-500/10 text-rose-500";

  return (
    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-[1.4fr_0.7fr_1fr_1fr_1fr] sm:items-center sm:gap-2 sm:px-4">
      <div className="flex items-center gap-2">
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${roleStyle}`}>
          <FiActivity size={15} />
        </div>

        <div>
          <p className="text-xs font-bold">
            {role}
          </p>

          <p className="mt-0.5 text-[10px] text-slate-400">
            {order.type}
            {order.attemptNumber > 1
              ? ` · Attempt ${order.attemptNumber}`
              : ""}
          </p>
        </div>
      </div>

      <div>
        <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
          Side
        </p>

        <span className={`text-xs font-bold ${
          isBuy ? "text-emerald-500" : "text-rose-500"
        }`}>
          {order.side}
        </span>
      </div>

      <div>
        <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
          Price
        </p>

        <p className="text-xs font-semibold tabular-nums">
          {orderPrice !== null ? formatPrice(orderPrice) : "Market"}
        </p>
      </div>

      <div>
        <p className="text-[9px] font-semibold uppercase text-slate-400 sm:hidden">
          Executed / Quantity
        </p>

        <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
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
// SMALL COMPONENTS
// ------------------------------------------------------

function TradeMetric({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
      <p className="text-[10px] font-medium text-slate-400">
        {label}
      </p>

      <p className="mt-1 truncate text-xs font-bold text-slate-700 dark:text-slate-200">
        {value}
      </p>
    </div>
  );
}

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

function EmptyTrades() {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-slate-700 dark:bg-slate-900">
      <FiLayers className="mx-auto text-3xl text-slate-300 dark:text-slate-600" />

      <p className="mt-3 text-sm font-semibold">
        No trades found
      </p>

      <p className="mt-1 text-xs text-slate-400">
        There are no trades matching this filter.
      </p>
    </div>
  );
}

function OrdersLoading() {
  return (
    <div className="min-h-full space-y-5 pb-6">
      <div className="h-12 w-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-40 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
          />
        ))}
      </div>

      <div className="h-56 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />

      <div className="h-52 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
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

  const executedQuantity = Number(order.executedQuantity ?? 0);
  const executedQuoteQty = Number(order.executedQuoteQty ?? 0);

  if (executedQuantity > 0 && executedQuoteQty > 0) {
    return executedQuoteQty / executedQuantity;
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

function formatDate(date) {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Daily overview";

  return parsed.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Kept as a helper for the trade card's timestamp formatting.
function dataTimeZone() {
  return undefined;
}
