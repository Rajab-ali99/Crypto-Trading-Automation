
"use client";

import React, { useState, useMemo, useEffect } from "react"; import {
  SlidersHorizontal,
  TrendingUp,
  TrendingDown,
  Shield,
  Layers,
  Activity,
  Rocket,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const calculateRiskPrice = (entry,orderPrice, mode, value, direction, type) => {
  const price = Number(entry);
  const amount = Number(value);
  const order = Number(orderPrice);

  if (!Number.isFinite(price) || !Number.isFinite(amount) || amount <= 0) {
    return 0;
  }

  const adjustment =
    mode === "PERCENTAGE" ? order * (amount / 100) : amount;

  let result;

  if (type === "TP") {
    result = direction === "LONG"
      ?  adjustment
      :  adjustment;
  } else {
    result = direction === "LONG"
      ?  adjustment
      : adjustment;
  }

  return result > 0 ? Number(result.toFixed(12)) : 0;
};

const getSpacingMode = (spacingType) =>
  spacingType === "%" ? "PERCENTAGE" : "FIXED";

export default function CreateStrategyModal({
  open,
  onOpenChange,
  onCreateStrategy,
  isCreating = false,
  createError = null,
  initialData = null,
}) {
  // Base Settings
  const [baseConfig, setBaseConfig] = useState({
    name: "BTC Spot Strategy",
    pair: "BTC/USDT",
    referencePrice: "100",
    spacingType: "USDT",
  });

  // Upper Strategy: LONG / BUY entries
  const [upperConfig, setUpperConfig] = useState({
    enabled: true,
    trigger: "105",
    orders: "5",
    spacing: "1",
    capital: "250",
    takeProfitMode: "PERCENTAGE",
    takeProfitValue: "2",
    stopLossMode: "PERCENTAGE",
    stopLossValue: "1",
  });

  // Lower Strategy: Inventory-backed SHORT-style / SELL entries
  const [lowerConfig, setLowerConfig] = useState({
    enabled: true,
    trigger: "90",
    orders: "5",
    spacing: "1",
    capital: "250",
    takeProfitMode: "PERCENTAGE",
    takeProfitValue: "2",
    stopLossMode: "PERCENTAGE",
    stopLossValue: "1",
  });


  useEffect(() => {
    if (!open) return;

    if (!initialData) {
      // Create mode: restore default form values
      setBaseConfig({
        name: "BTC Spot Strategy",
        pair: "BTC/USDT",
        referencePrice: "100",
        spacingType: "USDT",
      });

      setUpperConfig({
        enabled: true,
        trigger: "105",
        orders: "5",
        spacing: "1",
        capital: "250",
        takeProfitMode: "PERCENTAGE",
        takeProfitValue: "2",
        stopLossMode: "PERCENTAGE",
        stopLossValue: "1",
      });

      setLowerConfig({
        enabled: true,
        trigger: "90",
        orders: "5",
        spacing: "1",
        capital: "250",
        takeProfitMode: "PERCENTAGE",
        takeProfitValue: "2",
        stopLossMode: "PERCENTAGE",
        stopLossValue: "1",
      });

      return;
    }

    const spacingType =
      initialData.upperSpacingMode === "PERCENTAGE" ? "%" : "USDT";

    const symbol = initialData.symbol || "";

    const formattedPair = symbol.replace(
      /(USDT|USDC|BUSD|FDUSD|BTC|ETH|BNB)$/,
      "/$1"
    );

    setBaseConfig({
      name: initialData.name ?? "",
      pair: formattedPair || symbol,
      referencePrice: String(initialData.referencePrice ?? ""),
      spacingType,
    });

    setUpperConfig({
      enabled: initialData.upperEnabled ?? false,
      trigger: String(initialData.upperTrigger ?? ""),
      orders: String(initialData.upperOrderCount ?? ""),
      spacing: String(initialData.upperSpacingValue ?? ""),
      capital: String(initialData.upperCapital ?? ""),
      takeProfitMode: initialData.upperTakeProfitMode ?? "PERCENTAGE",
      takeProfitValue: String(initialData.upperTakeProfitValue ?? ""),
      stopLossMode: initialData.upperStopLossMode ?? "PERCENTAGE",
      stopLossValue: String(initialData.upperStopLossValue ?? ""),
    });

    setLowerConfig({
      enabled: initialData.lowerEnabled ?? false,
      trigger: String(initialData.lowerTrigger ?? ""),
      orders: String(initialData.lowerOrderCount ?? ""),
      spacing: String(initialData.lowerSpacingValue ?? ""),
      capital: String(initialData.lowerCapital ?? ""),
      takeProfitMode: initialData.lowerTakeProfitMode ?? "PERCENTAGE",
      takeProfitValue: String(initialData.lowerTakeProfitValue ?? ""),
      stopLossMode: initialData.lowerStopLossMode ?? "PERCENTAGE",
      stopLossValue: String(initialData.lowerStopLossValue ?? ""),
    });
  }, [open, initialData]);


  const handleBaseChange = (e) => {
    const { name, value } = e.target;

    setBaseConfig((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleUpperChange = (e) => {
    const { name, value, type, checked } = e.target;

    setUpperConfig((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleLowerChange = (e) => {
    const { name, value, type, checked } = e.target;

    setLowerConfig((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  // Calculate both ladders dynamically
  const { upperLadder, lowerLadder } = useMemo(() => {
    const calculateLadder = (config, direction) => {
      const levels = [];

      const trigger = Number(config.trigger);
      const spacing = Number(config.spacing);
      const count = Math.min(
        Math.max(parseInt(config.orders, 10) || 0, 0),
        100
      );

      if (
        !Number.isFinite(trigger) ||
        trigger <= 0 ||
        !Number.isFinite(spacing) ||
        spacing <= 0
      ) {
        return levels;
      }

      let currentPrice = trigger;
      let orderCapital = config.capital / config.orders

      for (let i = 1; i <= count; i++) {
        const entryPrice = Number(currentPrice.toFixed(12));
        const orderPrice = Number(orderCapital.toFixed(12))
        const takeProfitPrice = calculateRiskPrice(
          entryPrice,
          orderPrice,
          config.takeProfitMode,
          config.takeProfitValue,
          direction,
          "TP"
        );

        const stopLossPrice = calculateRiskPrice(
          entryPrice,
          orderPrice,
          config.stopLossMode,
          config.stopLossValue,
          direction,
          "SL"
        );

        levels.push({
          level: i,
          price: entryPrice.toFixed(2),
          takeProfitPrice: takeProfitPrice.toFixed(2),
          stopLossPrice: stopLossPrice.toFixed(2),
          type: direction === "LONG" ? "BUY" : "SELL",
        });

        if (baseConfig.spacingType === "%") {
          const rate = spacing / 100;

          currentPrice =
            direction === "LONG"
              ? currentPrice * (1 + rate)
              : currentPrice * (1 - rate);
        } else {
          currentPrice =
            direction === "LONG"
              ? currentPrice + spacing
              : currentPrice - spacing;
        }

        if (currentPrice <= 0) break;
      }

      return levels;
    };

    return {
      upperLadder: calculateLadder(upperConfig, "LONG"),
      lowerLadder: calculateLadder(lowerConfig, "SHORT"),
    };
  }, [baseConfig.spacingType, upperConfig, lowerConfig]);

  // Build backend-compatible payload
  const handleSubmit = async (e) => {
    e.preventDefault();

    const symbol = baseConfig.pair
      .trim()
      .replace(/\s+/g, "")
      .replace("/", "")
      .toUpperCase();

    const payload = {
      name: baseConfig.name.trim(),
      symbol,
      referencePrice: Number(baseConfig.referencePrice),

      upperEnabled: upperConfig.enabled,
      upperTrigger: Number(upperConfig.trigger),
      upperOrderCount: Number(upperConfig.orders),
      upperSpacingMode: getSpacingMode(baseConfig.spacingType),
      upperSpacingValue: Number(upperConfig.spacing),
      upperCapital: Number(upperConfig.capital),

      upperTakeProfitMode: upperConfig.takeProfitMode,
      upperTakeProfitValue: Number(upperConfig.takeProfitValue),
      upperStopLossMode: upperConfig.stopLossMode,
      upperStopLossValue: Number(upperConfig.stopLossValue),

      lowerEnabled: lowerConfig.enabled,
      lowerTrigger: Number(lowerConfig.trigger),
      lowerOrderCount: Number(lowerConfig.orders),
      lowerSpacingMode: getSpacingMode(baseConfig.spacingType),
      lowerSpacingValue: Number(lowerConfig.spacing),
      lowerCapital: Number(lowerConfig.capital),

      lowerTakeProfitMode: lowerConfig.takeProfitMode,
      lowerTakeProfitValue: Number(lowerConfig.takeProfitValue),
      lowerStopLossMode: lowerConfig.stopLossMode,
      lowerStopLossValue: Number(lowerConfig.stopLossValue),
    };

    try {
      await onCreateStrategy?.(payload);
      onOpenChange(false);
    } catch (error) {
      // Keep modal open when the API request fails.
      console.error("Strategy creation failed:", error);
    }
  };

  const totalOrders =
    (upperConfig.enabled ? upperLadder.length : 0) +
    (lowerConfig.enabled ? lowerLadder.length : 0);

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-100 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20";

  const labelClass =
    "block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400";

  const renderRiskFields = (config, handleChange, prefix) => (
    <div className="mt-4 grid grid-cols-1 gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>TP Mode</label>
          <select
            name="takeProfitMode"
            value={config.takeProfitMode}
            onChange={handleChange}
            className={inputClass}
          >
            <option className="text-sm" value="FIXED">Fixed</option>
            <option className="text-sm" value="PERCENTAGE">Percent</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>TP Value</label>
          <input
            type="number"
            name="takeProfitValue"
            min="0.00000001"
            step="any"
            required
            value={config.takeProfitValue}
            onChange={handleChange}
            className={`${inputClass} font-mono font-bold text-emerald-600 dark:text-emerald-400`}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>SL Mode</label>
          <select
            name="stopLossMode"
            value={config.stopLossMode}
            onChange={handleChange}
            className={inputClass}
          >
            <option value="FIXED">Fixed</option>
            <option value="PERCENTAGE">Percent</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>SL Value</label>
          <input
            type="number"
            name="stopLossValue"
            min="0.00000001"
            step="any"
            required
            value={config.stopLossValue}
            onChange={handleChange}
            className={`${inputClass} font-mono font-bold text-rose-600 dark:text-rose-400`}
          />
        </div>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[95vw] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:max-w-5xl">

        {/* Sticky Modal Header */}
        <DialogHeader className="border-b border-slate-200/80 bg-slate-50/60 px-6 py-4 dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="flex items-center justify-between pr-8">
            <div>
              <DialogTitle className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                {initialData ? "Update Price Ladder Strategy" : "Create Price Ladder Strategy"}
                <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400">
                  {baseConfig.pair || "PAIR"}
                </span>
              </DialogTitle>

              <DialogDescription className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Configure your upper/lower execution levels, triggers, and risk rules.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <form
          id="create-strategy-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6"
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">

            {/* LEFT COLUMN */}
            <div className="space-y-5 lg:col-span-7">

              {/* Base Parameters */}
              <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800/80 dark:bg-slate-900/50">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <SlidersHorizontal className="h-4 w-4 text-blue-500" />
                  Base Parameters
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className={labelClass}>Strategy Name</label>
                    <input
                      type="text"
                      name="name"
                      required
                      maxLength={100}
                      value={baseConfig.name}
                      onChange={handleBaseChange}
                      placeholder="My BNB Strategy"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Pair</label>
                    <input
                      type="text"
                      name="pair"
                      required
                      value={baseConfig.pair}
                      onChange={handleBaseChange}
                      placeholder="BTC/USDT"
                      className={`${inputClass} font-mono font-bold uppercase`}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Current Price (Ref)</label>
                    <input
                      type="number"
                      step="any"
                      min="0.00000001"
                      required
                      name="referencePrice"
                      value={baseConfig.referencePrice}
                      onChange={handleBaseChange}
                      className={`${inputClass} font-mono`}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Spacing Unit</label>
                    <div className="mt-1.5 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950">
                      {["USDT", "%"].map((unit) => (
                        <button
                          key={unit}
                          type="button"
                          onClick={() =>
                            setBaseConfig((prev) => ({
                              ...prev,
                              spacingType: unit,
                            }))
                          }
                          className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${baseConfig.spacingType === unit
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                            : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                            }`}
                        >
                          {unit === "USDT" ? "Fixed ($)" : "Percent (%)"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Upper & Lower Strategy Grid */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

                {/* Upper Strategy */}
                <section className="rounded-2xl border border-rose-200/80 bg-rose-50/30 p-5 dark:border-rose-500/20 dark:bg-rose-950/10">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
                    <TrendingUp className="h-4 w-4" />
                    Upper Strategy

                    <span className="ml-auto rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                      BUY / LONG
                    </span>
                  </h3>

                  <label className="mb-4 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      name="enabled"
                      checked={upperConfig.enabled}
                      onChange={handleUpperChange}
                      className="h-4 w-4 accent-emerald-600"
                    />
                    Enable Upper Ladder
                  </label>

                  <div className={`space-y-3.5 ${!upperConfig.enabled ? "opacity-50" : ""}`}>
                    <div>
                      <label className={labelClass}>Activation Trigger</label>
                      <input
                        type="number"
                        step="any"
                        min="0.00000001"
                        required
                        name="trigger"
                        value={upperConfig.trigger}
                        onChange={handleUpperChange}
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Order Count</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          required
                          name="orders"
                          value={upperConfig.orders}
                          onChange={handleUpperChange}
                          className={`${inputClass} font-mono`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>
                          Spacing ({baseConfig.spacingType})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.00000001"
                          required
                          name="spacing"
                          value={upperConfig.spacing}
                          onChange={handleUpperChange}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>Upper Capital Allocation</label>
                      <input
                        type="number"
                        step="any"
                        min="0.00000001"
                        required
                        name="capital"
                        value={upperConfig.capital}
                        onChange={handleUpperChange}
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    {renderRiskFields(upperConfig, handleUpperChange, "upper")}
                  </div>
                </section>

                {/* Lower Strategy */}
                <section className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-5 dark:border-emerald-500/20 dark:bg-emerald-950/10">
                  <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <TrendingDown className="h-4 w-4" />
                    Lower Strategy

                    <span className="ml-auto rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                      SELL / SHORT
                    </span>
                  </h3>

                  <label className="mb-4 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      name="enabled"
                      checked={lowerConfig.enabled}
                      onChange={handleLowerChange}
                      className="h-4 w-4 accent-emerald-600"
                    />
                    Enable Lower Ladder
                  </label>

                  <div className={`space-y-3.5 ${!lowerConfig.enabled ? "opacity-50" : ""}`}>
                    <div>
                      <label className={labelClass}>Activation Trigger</label>
                      <input
                        type="number"
                        step="any"
                        min="0.00000001"
                        required
                        name="trigger"
                        value={lowerConfig.trigger}
                        onChange={handleLowerChange}
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Order Count</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          required
                          name="orders"
                          value={lowerConfig.orders}
                          onChange={handleLowerChange}
                          className={`${inputClass} font-mono`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>
                          Spacing ({baseConfig.spacingType})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.00000001"
                          required
                          name="spacing"
                          value={lowerConfig.spacing}
                          onChange={handleLowerChange}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>Lower Capital Allocation</label>
                      <input
                        type="number"
                        step="any"
                        min="0.00000001"
                        required
                        name="capital"
                        value={lowerConfig.capital}
                        onChange={handleLowerChange}
                        className={`${inputClass} font-mono`}
                      />
                    </div>

                    {renderRiskFields(lowerConfig, handleLowerChange, "lower")}
                  </div>
                </section>
              </div>

              {/* Risk & Position Rules */}
              <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800/80 dark:bg-slate-900/50">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Shield className="h-4 w-4 text-amber-500" />
                  Risk & Position Rules
                </h3>

                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Each ladder has its own capital allocation, take-profit,
                  and stop-loss configuration. Upper entries are BUY orders.
                  Lower entries are SELL orders and require sufficient
                  base-asset balance in your Spot wallet.
                </p>
              </section>
            </div>

            {/* RIGHT COLUMN: Execution Preview */}
            <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 dark:border-slate-800/80 dark:bg-slate-900/60 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Layers className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
                  Execution Preview
                </h3>

                <span className="rounded-md bg-slate-200/80 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {totalOrders} Orders
                </span>
              </div>

              <div className="max-h-[430px] flex-1 space-y-1.5 overflow-y-auto pr-1">

                {/* Upper Ladder */}
                {upperConfig.enabled &&
                  upperLadder.map((ord) => (
                    <div
                      key={`up-${ord.level}`}
                      className="rounded-lg border border-rose-200/70 bg-rose-500/5 px-3 py-2 text-xs dark:border-rose-500/20 dark:bg-rose-500/10"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium text-rose-600/80 dark:text-rose-400/80">
                          BUY #{ord.level}
                        </span>

                        <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                          {ord.price}
                        </span>
                      </div>

                      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                        <span>TP: {ord.takeProfitPrice}</span>
                        <span>SL: {ord.stopLossPrice}</span>
                      </div>
                    </div>
                  ))}

                {/* Upper Trigger Divider */}
                <div className="flex items-center gap-2 py-1.5">
                  <div className="h-px flex-1 border-t border-dashed border-rose-300 dark:border-rose-500/40" />

                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">
                    Upper Trigger ({upperConfig.trigger || 0})
                  </span>

                  <div className="h-px flex-1 border-t border-dashed border-rose-300 dark:border-rose-500/40" />
                </div>

                {/* Reference Price */}
                <div className="my-2 flex items-center justify-between rounded-xl border border-slate-300 bg-white px-4 py-3 shadow-xs dark:border-slate-700 dark:bg-slate-950">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Activity className="h-4 w-4 text-blue-500" />
                    Reference Price
                  </span>

                  <span className="font-mono text-base font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {baseConfig.referencePrice || 0}
                  </span>
                </div>

                {/* Lower Trigger Divider */}
                <div className="flex items-center gap-2 py-1.5">
                  <div className="h-px flex-1 border-t border-dashed border-emerald-300 dark:border-emerald-500/40" />

                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Lower Trigger ({lowerConfig.trigger || 0})
                  </span>

                  <div className="h-px flex-1 border-t border-dashed border-emerald-300 dark:border-emerald-500/40" />
                </div>

                {/* Lower Ladder */}
                {lowerConfig.enabled &&
                  lowerLadder.map((ord) => (
                    <div
                      key={`low-${ord.level}`}
                      className="rounded-lg border border-emerald-200/70 bg-emerald-500/5 px-3 py-2 text-xs dark:border-emerald-500/20 dark:bg-emerald-500/10"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium text-emerald-600/80 dark:text-emerald-400/80">
                          SELL #{ord.level}
                        </span>

                        <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {ord.price}
                        </span>
                      </div>

                      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                        <span>TP: {ord.takeProfitPrice}</span>
                        <span>SL: {ord.stopLossPrice}</span>
                      </div>
                    </div>
                  ))}
              </div>

              <p className="mt-4 border-t border-slate-200/80 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Orders are calculated mathematically from your inputs. Live
                execution relies on real-time WebSocket market data.
              </p>
            </div>
          </div>
        </form>

        {/* Sticky Modal Footer */}
        <div className="flex flex-col-reverse items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-6 py-4 dark:border-slate-800/80 dark:bg-slate-900/60 sm:flex-row">
          <div className="flex items-center gap-3 font-mono text-xs text-slate-500 dark:text-slate-400">
            <span>
              Mode:{" "}
              <strong className="text-slate-900 dark:text-white">
                SPOT
              </strong>
            </span>

            <span>•</span>

            <span>
              Upper / Lower Capital:{" "}
              <strong className="text-rose-600 dark:text-rose-400">
                {upperConfig.capital}
              </strong>
              {" / "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {lowerConfig.capital}
              </strong>
            </span>
          </div>
          {createError && (
            <p className="mr-auto text-xs font-medium text-red-500">
              {createError?.response?.data?.message ||
                `Failed to ${initialData ? "update" : "create"} strategy. Please try again.`}
            </p>
          )}
          <div className="flex w-full items-center justify-end gap-2.5 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl border-slate-200 dark:border-slate-800"
            >
              Cancel
            </Button>

            <Button
              type="submit"
              form="create-strategy-form"
              disabled={isCreating}
              className="gap-2 rounded-xl bg-emerald-600 px-5 font-semibold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500 dark:bg-emerald-400 dark:text-slate-950 dark:shadow-emerald-400/15 dark:hover:bg-emerald-300"
            >
              <Rocket className="h-4 w-4" />
              {isCreating
                ? initialData
                  ? "Updating..."
                  : "Creating..."
                : initialData
                  ? "Update Strategy"
                  : "Create Strategy"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
