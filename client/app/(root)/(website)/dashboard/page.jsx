
"use client";

import React from "react";
import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCheckCircle,
  FiClock,
  FiRefreshCw,
  FiTrendingUp,
  FiXCircle,
} from "react-icons/fi";

import { useOrders } from "@/lib/hooks/useOrders";

export default function DashboardOverview() {
  const {
    data,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useOrders({ page: 1, limit: 5 });

  const statistics = data?.statistics ?? {};
  const trades = data?.trades ?? [];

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

  if (isLoading) {
    return (
      <div className="p-6 text-slate-500">
        Loading dashboard...
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-6">
        <p className="text-red-500 font-medium">
          Unable to load dashboard data.
        </p>
        <button
          onClick={() => refetch()}
          className="mt-3 text-sm text-blue-500"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Your trading performance at a glance.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <FiRefreshCw className={isFetching ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Performance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <StatCard
          title="Today's Net P&L"
          value={pnl === null ? "N/A" : formatMoney(pnl)}
          subtitle={
            pnl === null
              ? "Commission conversion unavailable"
              : "Completed trades"
          }
          icon={<FiTrendingUp />}
          color={pnl === null ? "slate" : pnl >= 0 ? "green" : "red"}
        />

        <StatCard
          title="Active Trades"
          value={activeTrades.length}
          subtitle="Running and pending"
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

      {/* Recent Trading Activity */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">

        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Recent Trading Activity
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Your latest logical trades and executions.
            </p>
          </div>

          <a
            href="/dashboard/orders"
            className="text-sm font-medium text-blue-500 hover:text-blue-600"
          >
            View all
          </a>
        </div>

        {trades.length === 0 ? (
          <div className="py-14 text-center">
            <FiActivity className="mx-auto text-3xl text-slate-400 mb-3" />
            <p className="font-medium text-slate-700 dark:text-slate-200">
              No trading activity yet
            </p>
            <p className="text-sm text-slate-500 mt-1">
              Your recent trades will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {trades.map((trade, index) => {
              const gross = trade.pnl?.gross;
              const net = trade.pnl?.net;

              const tradePnl = net?.isAvailable
                ? Number(net.amount)
                : gross?.isAvailable
                  ? Number(gross.amount)
                  : null;

              const isPositive = tradePnl !== null && tradePnl >= 0;
              const isRunning = ["RUNNING", "PENDING"].includes(trade.status);

              return (
                <div
                  key={trade.id ?? `${trade.symbol}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2.5 rounded-xl ${
                      isRunning
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-500"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}>
                      {isRunning ? <FiClock /> : <FiActivity />}
                    </div>

                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {trade.symbol}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {trade.strategy?.name ?? "Trading Strategy"} ·{" "}
                        {formatDate(trade.latestActivity)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                      isRunning
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                        : trade.status === "COMPLETED"
                          ? "bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}>
                      {trade.status}
                    </span>

                    <div className="text-right min-w-[95px]">
                      <p className={`font-semibold text-sm ${
                        tradePnl === null
                          ? "text-slate-400"
                          : isPositive
                            ? "text-green-500"
                            : "text-red-500"
                      }`}>
                        {tradePnl === null
                          ? "N/A"
                          : `${isPositive ? "+" : ""}${formatMoney(tradePnl)}`}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {net?.isAvailable ? "Net P&L" : "Gross P&L"}
                      </p>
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

function StatCard({ title, value, subtitle, icon, color }) {
  const colors = {
    green: "text-green-500 bg-green-50 dark:bg-green-900/20",
    red: "text-red-500 bg-red-50 dark:bg-red-900/20",
    blue: "text-blue-500 bg-blue-50 dark:bg-blue-900/20",
    purple: "text-purple-500 bg-purple-50 dark:bg-purple-900/20",
    amber: "text-amber-500 bg-amber-50 dark:bg-amber-900/20",
    slate: "text-slate-500 bg-slate-100 dark:bg-slate-800",
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:border-blue-400/50 transition-colors">
      <div className="flex items-center justify-between mb-5">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>
        <div className={`p-2.5 rounded-xl ${colors[color]}`}>
          {icon}
        </div>
      </div>

      <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
        {value}
      </h3>

      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
        {subtitle}
      </p>
    </div>
  );
}
