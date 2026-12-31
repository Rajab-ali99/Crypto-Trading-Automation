
"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

export default function TradingViewChart() {
    const containerRef = useRef(null);
    const { resolvedTheme } = useTheme();

    useEffect(() => {
        const container = containerRef.current;
        if (!container || !resolvedTheme) return;

        container.innerHTML = "";

        const widgetContainer = document.createElement("div");
        widgetContainer.className = "tradingview-widget-container";
        widgetContainer.style.height = "100%";
        widgetContainer.style.width = "100%";

        const widget = document.createElement("div");
        widget.className = "tradingview-widget-container__widget";
        widget.style.height = "100%";
        widget.style.width = "100%";

        const script = document.createElement("script");
        script.src =
            "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
        script.type = "text/javascript";
        script.async = true;

        script.innerHTML = JSON.stringify({
            autosize: true,
            symbol: "BINANCE:BTCUSDT",
            interval: "60",
            timezone: "Etc/UTC",
            theme: resolvedTheme === "dark" ? "dark" : "light",
            style: "1",
            locale: "en",
            allow_symbol_change: true,
            calendar: false,
            support_host: "https://www.tradingview.com",
            hide_side_toolbar: false,
            details: false,
            hotlist: false,
            withdateranges: true,
            save_image: true,
            studies: [],
            backgroundColor:
                resolvedTheme === "dark" ? "#0f172a" : "#ffffff",
            gridColor:
                resolvedTheme === "dark" ? "#1e293b" : "#f1f5f9",
        });

        widgetContainer.appendChild(widget);
        widgetContainer.appendChild(script);
        container.appendChild(widgetContainer);

        return () => {
            container.innerHTML = "";
        };
    }, [resolvedTheme]);

    return (
        <div className="w-full h-full min-h-[420px] 2xl:min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">

            {/* Chart Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Market Chart
                    </h2>

                    <p className="text-xs text-slate-500 mt-0.5">
                        Powered by TradingView
                    </p>
                </div>

                <span className="text-xs font-medium text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-3 py-1.5 rounded-full">
                    BTC / USDT
                </span>
            </div>

            {/* Chart Container */}
            <div
                ref={containerRef}
                className="w-full flex-1 min-h-[350px] 2xl:min-h-0"
            />
        </div>
    );
}
