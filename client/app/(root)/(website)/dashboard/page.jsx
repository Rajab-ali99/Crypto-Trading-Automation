
"use client";

import React from "react";
import {
  FiActivity,
  FiCheckCircle,
  FiClock,
  FiRefreshCw,
  FiTrendingUp,
  FiArrowUpRight,
  FiArrowDownRight,
  FiBarChart2,
  FiCpu,
} from "react-icons/fi";

import TradingViewChart from "@/components/dashboard/TradingViewChart";
import { useOrders } from "@/lib/hooks/useOrders";
import { useMarketWatchlist } from "@/lib/hooks/useMarketWatchlist";
import { useDashboardMonitoring } from "@/lib/hooks/useDashboardMonitoring";

export default function DashboardOverview() {
  const {
    data,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useOrders({ page: 1, limit: 5 });

  const {
    data: watchlist = [],
    isLoading: isWatchlistLoading,
    isError: isWatchlistError,
    refetch: refetchWatchlist,
    isFetching: isWatchlistFetching,
  } = useMarketWatchlist();

  const {
    data: botMonitoring,
    isLoading: isBotMonitoringLoading,
    isError: isBotMonitoringError,
    error: botMonitoringError,
    refetch: refetchBotMonitoring,
    isFetching: isBotMonitoringFetching,
  } = useDashboardMonitoring();

  const statistics = data?.statistics ?? {};
  const trades = data?.trades ?? [];

  const botSummary = botMonitoring?.summary ?? {};
  const monitoredStrategies = botMonitoring?.strategies ?? [];

  const activeTrades = trades.filter((trade) =>
    ["RUNNING", "PENDING"].includes(trade.status)
  );

  const completedTrades = Number(statistics.completedTrades ?? 0);
  const winRate = Number(statistics.winRate ?? 0);

  const netPnlAvailable = statistics.netPnlAvailable === true;
  const pnl = netPnlAvailable
    ? Number(statistics.netPnl ?? 0)
    : null;

  const formatMoney = (value) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: data?.currency ?? "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);

  const formatDate = (date) => {
    if (!date) return "Recently";
    return new Date(date).toLocaleString();
  };

  const formatPrice = (value) =>
    Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 8,
    });

  const handleRefresh = () => {
    refetch();
    refetchWatchlist();
    refetchBotMonitoring();
  };

  const isRefreshing =
    isFetching || isWatchlistFetching || isBotMonitoringFetching;

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <FiRefreshCw className="animate-spin text-emerald-500" />
          Loading your trading dashboard...
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-6">
        <p className="font-medium text-red-500">
          Unable to load dashboard data.
        </p>
        <button
          onClick={() => refetch()}
          className="mt-3 text-sm font-medium text-blue-500 hover:text-blue-600"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5 animate-in fade-in duration-500">

      {/* Dashboard Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Trading Performance
            </span>
          </div>

          <p className="text-xs text-slate-400 mt-1">
            Your trading activity at a glance.
          </p>
        </div>

        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-sm hover:border-emerald-400 transition disabled:opacity-50"
        >
          <FiRefreshCw className={isRefreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Performance Statistics */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard
          title="Today's Net P&L"
          value={pnl === null ? "N/A" : formatMoney(pnl)}
          subtitle={pnl === null ? "Conversion unavailable" : "Completed trades"}
          icon={<FiTrendingUp />}
          color={pnl === null ? "slate" : pnl >= 0 ? "green" : "red"}
        />

        <StatCard
          title="Active Trades"
          value={activeTrades.length}
          subtitle="Running and pending (loaded trades)"
          icon={<FiActivity />}
          color="blue"
        />

        <StatCard
          title="Completed Trades"
          value={completedTrades}
          subtitle={`${statistics.totalTrades ?? 0} total trades today`}
          icon={<FiCheckCircle />}
          color="purple"
        />

        <StatCard
          title="Win Rate"
          value={`${winRate.toFixed(2)}%`}
          subtitle={`${statistics.winningTrades ?? 0} winning trades`}
          icon={<FiTrendingUp />}
          color="amber"
        />
      </div>

      {/* Main Workspace: Equal Height Chart + Bot Monitoring */}
     <div className="grid grid-cols-1 2xl:grid-cols-3 gap-4 items-stretch 2xl:h-[480px]">

        {/* TradingView Chart */}
        <div className="min-w-0 2xl:col-span-2 h-full">
          <TradingViewChart />
        </div>

        {/* Bot Monitoring */}
        <section className="min-w-0 h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">

          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 dark:bg-blue-500/10 p-2.5 text-blue-600 dark:text-blue-400">
                <FiCpu className="text-lg" />
              </div>

              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Bot Monitoring
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your strategy overview
                </p>
              </div>
            </div>

            <button
              onClick={() => refetchBotMonitoring()}
              disabled={isBotMonitoringFetching}
              title="Refresh bot monitoring"
              className="rounded-lg p-2 text-slate-500 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
            >
              <FiRefreshCw
                className={isBotMonitoringFetching ? "animate-spin" : ""}
              />
            </button>
          </div>

          {/* Monitoring Content */}
          {isBotMonitoringLoading ? (
            <div className="flex flex-1 items-center justify-center gap-2 py-12">
              <FiRefreshCw className="animate-spin text-blue-500" />
              <span className="text-xs text-slate-500">
                Loading bot monitoring...
              </span>
            </div>
          ) : isBotMonitoringError ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 px-4 text-center">
              <FiActivity className="text-2xl text-red-400 mb-2" />

              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Unable to load bot monitoring
              </p>

              <p className="text-xs text-slate-500 mt-1">
                {botMonitoringError?.message || "Please try again."}
              </p>

              <button
                onClick={() => refetchBotMonitoring()}
                className="mt-3 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col p-4">

              {/* Strategy Summary */}
              <div className="grid grid-cols-2 gap-3 mb-5">
                <MonitoringStat
                  label="Total Bots"
                  value={botSummary.total ?? 0}
                  color="slate"
                />

                <MonitoringStat
                  label="Running"
                  value={botSummary.running ?? 0}
                  color="green"
                />

                <MonitoringStat
                  label="Stopped"
                  value={botSummary.stopped ?? 0}
                  color="slate"
                />

                <MonitoringStat
                  label="Paused / Errors"
                  value={`${botSummary.paused ?? 0} / ${botSummary.errors ?? 0}`}
                  color="amber"
                />
              </div>

              {/* Strategies List */}
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Your Strategies
                </h3>

                <span className="text-[11px] text-slate-500">
                  {monitoredStrategies.length} strategies
                </span>
              </div>

              {monitoredStrategies.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 px-3 text-center">
                  <FiCpu className="text-2xl text-slate-400 mb-2" />

                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    No strategies created yet
                  </p>

                  <p className="text-xs text-slate-500 mt-1">
                    Your strategies will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 flex-1 min-h-0 overflow-y-auto pr-1">
                  {monitoredStrategies.map((strategy) => {
                    const statusStyles = {
                      RUNNING:
                        "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
                      STOPPED:
                        "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
                      PAUSED:
                        "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
                      ERROR:
                        "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
                    };

                    return (
                      <div
                        key={strategy.id}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {strategy.name}
                            </p>

                            <p className="text-xs text-slate-500 mt-1">
                              {strategy.symbol}
                            </p>
                          </div>

                          <span
                            className={`shrink-0 text-[10px] font-semibold px-2 py-1 rounded-full ${
                              statusStyles[strategy.status] || statusStyles.STOPPED
                            }`}
                          >
                            {strategy.status}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-xs text-slate-500">
                            Engine registration
                          </span>

                          <span
                            className={`text-xs font-medium ${
                              strategy.engineRegistered
                                ? "text-green-600 dark:text-green-400"
                                : "text-slate-500"
                            }`}
                          >
                            {strategy.engineRegistered
                              ? "Registered"
                              : "Not registered"}
                          </span>
                        </div>

                        <p className="text-[10px] text-slate-400 mt-2">
                          Updated: {formatDate(strategy.updatedAt)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Recent Trading Activity */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">

        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Trading Activity
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest trading cycles
            </p>
          </div>

          <a
            href="/dashboard/orders"
            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-500"
          >
            View all →
          </a>
        </div>

        {trades.length === 0 ? (
          <div className="flex min-h-[180px] flex-col items-center justify-center text-center p-5">
            <FiActivity className="text-2xl text-slate-400 mb-2" />

            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No trading activity yet
            </p>

            <p className="text-xs text-slate-500 mt-1">
              Your recent trades will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800">
            {trades.slice(0, 4).map((trade, index) => {
              const gross = trade.pnl?.gross;
              const net = trade.pnl?.net;

              const tradePnl = net?.isAvailable
                ? Number(net.amount)
                : gross?.isAvailable
                  ? Number(gross.amount)
                  : null;

              const isPositive = tradePnl !== null && tradePnl >= 0;

              const isRunning = ["RUNNING", "PENDING"].includes(
                trade.status
              );

              return (
                <div
                  key={trade.id ?? `${trade.symbol}-${index}`}
                  className="flex items-start justify-between gap-3 px-4 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`shrink-0 rounded-lg p-2.5 ${
                        isRunning
                          ? "bg-blue-50 dark:bg-blue-900/20 text-blue-500"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {isRunning ? <FiClock /> : <FiActivity />}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {trade.symbol}
                      </p>

                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {trade.strategy?.name ?? "Trading Strategy"}
                      </p>

                      <p className="text-[10px] text-slate-400 mt-1">
                        {formatDate(trade.latestActivity)}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block text-[9px] px-2 py-1 rounded-full font-semibold ${
                        isRunning
                          ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                          : trade.status === "COMPLETED"
                            ? "bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {trade.status}
                    </span>

                    <p
                      className={`text-xs font-semibold mt-2 ${
                        tradePnl === null
                          ? "text-slate-400"
                          : isPositive
                            ? "text-green-500"
                            : "text-red-500"
                      }`}
                    >
                      {tradePnl === null
                        ? "N/A"
                        : `${isPositive ? "+" : ""}${formatMoney(tradePnl)}`}
                    </p>

                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {net?.isAvailable ? "Net P&L" : "Gross P&L"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Market Watchlist */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">

        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400">
              <FiBarChart2 className="text-lg" />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Market Watchlist
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cryptocurrency market overview
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:flex items-center gap-1.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Auto refreshing
            </span>

            <button
              onClick={() => refetchWatchlist()}
              disabled={isWatchlistFetching}
              title="Refresh market data"
              className="rounded-lg p-2 text-slate-500 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
            >
              <FiRefreshCw
                className={isWatchlistFetching ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {isWatchlistLoading ? (
          <div className="flex items-center justify-center gap-2 py-12">
            <FiRefreshCw className="animate-spin text-emerald-500" />
            <span className="text-xs text-slate-500">
              Loading market data...
            </span>
          </div>
        ) : isWatchlistError ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <FiActivity className="text-2xl text-slate-400 mb-2" />

            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Unable to load market data
            </p>

            <button
              onClick={() => refetchWatchlist()}
              className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Try again
            </button>
          </div>
        ) : watchlist.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No market data available.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
            {watchlist.map((coin) => {
              const change = Number(coin.change24h ?? 0);
              const isPositive = change >= 0;

              return (
                <div
                  key={coin.symbol}
                  className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {coin.baseAsset}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {coin.baseAsset}
                      </p>

                      <p className="text-xs text-slate-500">
                        {coin.quoteAsset} Market
                      </p>
                    </div>
                  </div>

                  <div className="text-right min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      ${formatPrice(coin.price)}
                    </p>

                    <div
                      className={`flex items-center justify-end gap-1 mt-1 text-xs font-semibold ${
                        isPositive ? "text-emerald-500" : "text-red-500"
                      }`}
                    >
                      {isPositive ? <FiArrowUpRight /> : <FiArrowDownRight />}

                      <span>
                        {isPositive ? "+" : ""}
                        {change.toFixed(2)}%
                      </span>

                      <span className="text-slate-400 font-normal">
                        24h
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function MonitoringStat({ label, value, color }) {
  const colors = {
    green: "text-emerald-600 dark:text-emerald-400",
    amber: "text-amber-600 dark:text-amber-400",
    slate: "text-slate-900 dark:text-white",
  };

  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-xl font-semibold mt-1 ${colors[color]}`}>
        {value}
      </p>
    </div>
  );
}

function StatCard({ title, value, subtitle, icon, color }) {
  const colors = {
    green: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 ring-emerald-100 dark:ring-emerald-500/20",
    red: "text-red-500 bg-red-50 dark:bg-red-500/10 ring-red-100 dark:ring-red-500/20",
    blue: "text-blue-500 bg-blue-50 dark:bg-blue-500/10 ring-blue-100 dark:ring-blue-500/20",
    purple: "text-purple-500 bg-purple-50 dark:bg-purple-500/10 ring-purple-100 dark:ring-purple-500/20",
    amber: "text-amber-500 bg-amber-50 dark:bg-amber-500/10 ring-amber-100 dark:ring-amber-500/20",
    slate: "text-slate-500 bg-slate-100 dark:bg-slate-800 ring-slate-200 dark:ring-slate-700",
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm transition-all duration-300 hover:border-emerald-300 dark:hover:border-emerald-500/30">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>

        <div className={`shrink-0 rounded-lg p-2 ring-1 ${colors[color]}`}>
          {icon}
        </div>
      </div>

      <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {value}
      </h3>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
        {subtitle}
      </p>
    </div>
  );
}
