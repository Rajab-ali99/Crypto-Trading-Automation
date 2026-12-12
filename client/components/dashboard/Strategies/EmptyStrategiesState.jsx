"use client";

import React from "react";
import {
  Plus,
  Crosshair,
  Zap,
  ShieldCheck,
  BarChart3,
  Bot,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const FEATURES = [
  { icon: Crosshair, label: "Set Triggers" },
  { icon: Zap, label: "Auto Execution" },
  { icon: ShieldCheck, label: "Manage Risk" },
  { icon: BarChart3, label: "Track Performance" },
];

export default function EmptyStrategiesState({ onCreateStrategy }) {
  return (
    <div className="relative flex flex-col items-center justify-between overflow-hidden rounded-3xl border border-border/60 bg-card/40 px-6 py-6 dark:bg-card/20 sm:px-10">
      {/* Subtle Ambient Background Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/2 -z-10 h-72 w-[36rem] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[100px] dark:bg-emerald-500/15"
      />

      {/* Top Spacer for Vertical Balance */}
      <div className="hidden sm:block" />

      {/* Center Content */}
      <div className="flex max-w-md flex-col items-center text-center">
        {/* Modern Price Ladder + Bot Visual */}
        <div className="relative mb-8 flex items-center justify-center">
          {/* Outer Glow Behind Card */}
          <div
            aria-hidden="true"
            className="absolute h-36 w-52 rounded-full bg-emerald-500/20 blur-2xl dark:bg-emerald-400/20"
          />

          {/* Glassmorphic Candlestick & Ladder Card */}
          <div className="relative h-36 w-56 rounded-2xl border border-border/80 bg-background/80 p-4 shadow-xl shadow-black/5 backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/80 dark:shadow-emerald-950/30">
            {/* Mini Window Dots */}
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="h-1.5 w-8 rounded-full bg-muted-foreground/25" />
              </div>
              <span className="font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                LADDER
              </span>
            </div>

            {/* Price Ladder Horizontal Levels + Candles */}
            <div className="relative flex h-20 items-end justify-between gap-2 px-1">
              {/* Dashed Ladder Trigger Lines */}
              <div className="pointer-events-none absolute inset-x-0 top-2 border-t border-dashed border-emerald-500/35" />
              <div className="pointer-events-none absolute inset-x-0 top-10 border-t border-dashed border-border" />
              <div className="pointer-events-none absolute inset-x-0 bottom-3 border-t border-dashed border-rose-500/30" />

              {/* Stylized Candles */}
              {[
                { h: "h-7", mb: "mb-1", up: true },
                { h: "h-5", mb: "mb-3", up: false },
                { h: "h-9", mb: "mb-2", up: true },
                { h: "h-6", mb: "mb-5", up: true },
                { h: "h-4", mb: "mb-4", up: false },
                { h: "h-10", mb: "mb-5", up: true },
                { h: "h-8", mb: "mb-7", up: true },
                { h: "h-12", mb: "mb-6", up: true },
              ].map((c, i) => (
                <div
                  key={i}
                  className={`relative flex flex-col items-center ${c.mb}`}
                >
                  <div
                    className={`w-[2px] rounded-full opacity-50 ${
                      c.up ? "h-2 bg-emerald-500" : "h-2 bg-rose-500"
                    }`}
                  />
                  <div
                    className={`w-2.5 rounded-[3px] ${c.h} ${
                      c.up
                        ? "bg-emerald-500 dark:bg-emerald-400"
                        : "bg-rose-500/80 dark:bg-rose-400/80"
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Floating Bot Badge (Bottom-Right Corner) */}
          <div className="absolute -bottom-3 -right-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-background shadow-lg shadow-emerald-500/15 dark:bg-zinc-900">
            <Bot className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
            <span className="absolute -right-1 -top-1 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
            </span>
          </div>
        </div>

        {/* Heading & Description */}
        <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          No Strategies Yet
        </h2>

        <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Create your first trading strategy to automate your trades with custom
          triggers and execution levels.
        </p>

        {/* Primary CTA */}
        <Button
          size="lg"
          onClick={onCreateStrategy}
          className="mt-7 h-12 gap-2 rounded-full bg-emerald-600 px-7 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-500 dark:bg-emerald-400 dark:text-zinc-950 dark:shadow-emerald-400/20 dark:hover:bg-emerald-300"
        >
          <Plus className="h-4 w-4 stroke-[2.75]" />
          Create Your First Strategy
        </Button>
      </div>

      {/* Bottom 4-Item Feature Strip */}
      <div className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 border-t border-border/50 pt-6 sm:gap-x-0 sm:divide-x sm:divide-border/70">
        {FEATURES.map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="flex items-center gap-2 text-xs font-medium text-muted-foreground sm:px-6 sm:text-sm"
          >
            <Icon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-foreground/90">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}