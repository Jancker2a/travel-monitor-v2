import React, { useEffect, useRef, useState } from "react";
import { getFilterTop10Timeline } from "../services/api";
import { TimelinePoint, TimelineStats } from "../types";
import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import { LoadingSpinner } from "./common/LoadingSpinner";
import { useIsMobile } from "../hooks/useMediaQuery";
import { usePlotlyResize } from "../hooks/usePlotlyResize";

declare global {
  interface Window {
    Plotly?: any;
  }
}

interface Top10TimelineChartProps {
  filterId?: string;
  destination?: string;
}

export const Top10TimelineChart: React.FC<Top10TimelineChartProps> = ({
  filterId,
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const [dataPoints, setDataPoints] = useState<TimelinePoint[]>([]);
  const [stats, setStats] = useState<TimelineStats | null>(null);
  const [range, setRange] = useState<string>("all");
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const safeDataPoints = Array.isArray(dataPoints) ? dataPoints : [];
  const chartHeight = isMobile ? 240 : 360;

  usePlotlyResize([chartRef], [safeDataPoints.length, isMobile, range, filterId]);

  useEffect(() => {
    if (!filterId) {
      setDataPoints([]);
      setStats(null);
      return;
    }

    let isCancelled = false;
    setIsLoading(true);
    setDataPoints([]);
    setStats(null);
    if (chartRef.current && window.Plotly) {
      try {
        window.Plotly.purge(chartRef.current);
      } catch (_) {}
    }

    getFilterTop10Timeline(filterId, range)
      .then((resp) => {
        if (!isCancelled) {
          setDataPoints(Array.isArray(resp?.timeline) ? resp.timeline : []);
          if (resp?.stats) {
            setStats(resp.stats);
          }
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.warn("Failed to load Top-10 timeline:", err);
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
      if (chartRef.current && window.Plotly) {
        try {
          window.Plotly.purge(chartRef.current);
        } catch (_) {}
      }
    };
  }, [filterId, range]);

  useEffect(() => {
    if (!chartRef.current || safeDataPoints.length === 0) return;
    if (!window.Plotly) {
      const timer = setTimeout(() => {
        // force re-trigger effect once Plotly script has parsed
        setDataPoints((prev) => (Array.isArray(prev) ? [...prev] : []));
      }, 200);
      return () => clearTimeout(timer);
    }

    const xVals = safeDataPoints.map((d) => d.time);
    const avgVals = safeDataPoints.map((d) => Number(d.avg_price ?? 0));
    const minVals = safeDataPoints.map((d) => Number(d.min_price ?? 0));
    const maxVals = safeDataPoints.map((d) => Number(d.max_price ?? 0));

    const hoverTexts = safeDataPoints.map((d) => {
      let topOffersStr = "";
      const top10Hotels = Array.isArray(d.top10_hotels) ? d.top10_hotels : [];
      if (top10Hotels.length > 0) {
        const top3 = top10Hotels.slice(0, 3);
        topOffersStr =
          "<br><br><b>Лидеры по цене:</b><br>" +
          top3
            .map(
              (h) =>
                ` ${h.position}. ${h.name}: <b>${Math.round(
                  Number(h.price ?? 0)
                ).toLocaleString("ru-RU")} zł</b>`
            )
            .join("<br>");
      }

      return (
        `<b>Дата замера:</b> ${d.time}<br>` +
        `<b>Средняя цена ТОП-10:</b> ${Math.round(
          Number(d.avg_price ?? 0)
        ).toLocaleString("ru-RU")} PLN<br>` +
        `<b>Диапазон (№1 — №10):</b> ${Math.round(
          Number(d.min_price ?? 0)
        ).toLocaleString("ru-RU")} — ${Math.round(
          Number(d.max_price ?? 0)
        ).toLocaleString("ru-RU")} PLN` +
        topOffersStr
      );
    });

    // 1. Min trace (invisible base)
    const traceMin = {
      x: xVals,
      y: minVals,
      type: "scatter",
      mode: "lines",
      line: { width: 0 },
      showlegend: false,
      hoverinfo: "skip",
    };

    // 2. Max trace (fills down to min with plum tint)
    const traceMax = {
      x: xVals,
      y: maxVals,
      type: "scatter",
      mode: "lines",
      fill: "tonexty",
      fillcolor: "rgba(162, 59, 114, 0.14)",
      line: { width: 0 },
      name: "Диапазон ТОП-10 (мин - макс)",
      hoverinfo: "skip",
      showlegend: false,
    };

    // 3. Average line with markers
    const traceAvg = {
      x: xVals,
      y: avgVals,
      type: "scatter",
      mode: "lines+markers",
      line: { color: "#A23B72", width: isMobile ? 2.4 : 2.8 },
      marker: { size: safeDataPoints.length === 1 ? 10 : isMobile ? 4 : 5, color: "#A23B72" },
      name: "Средняя цена ТОП-10",
      showlegend: false,
      text: hoverTexts,
      hovertemplate: "%{text}<extra></extra>",
      hoverlabel: {
        bgcolor: "rgba(255, 255, 255, 0.98)",
        bordercolor: "#A23B72",
        font: { family: "Inter, sans-serif", size: isMobile ? 11 : 12, color: "#0f172a" },
        align: "left",
      },
    };

    const layout = {
      showlegend: false,
      margin: isMobile
        ? { t: 14, r: 10, b: 34, l: 44 }
        : { t: 20, r: 25, b: 45, l: 65 },
      height: chartHeight,
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      xaxis: {
        type: "date",
        title: isMobile
          ? undefined
          : { text: "Время", font: { size: 12, color: "#64748b" } },
        gridcolor: "#f1f5f9",
        tickfont: { size: isMobile ? 10 : 11, color: "#64748b" },
        nticks: isMobile ? 4 : undefined,
        automargin: true,
      },
      yaxis: {
        title: isMobile
          ? undefined
          : { text: "Цена (PLN)", font: { size: 12, color: "#64748b" } },
        gridcolor: "#f1f5f9",
        tickfont: { size: isMobile ? 10 : 11, color: "#64748b" },
        automargin: true,
      },
    };

    const config = {
      responsive: true,
      displayModeBar: false,
    };

    try {
      window.Plotly.react(
        chartRef.current,
        [traceMin, traceMax, traceAvg],
        layout,
        config
      );
    } catch (err) {
      console.warn("Plotly timeline render error:", err);
    }
  }, [safeDataPoints, isMobile, chartHeight]);

  return (
    <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-start sm:items-center justify-between flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2 min-w-0">
            <span>📉</span>
            <span className="break-words">Средняя цена ТОП-10 дешёвых предложений</span>
          </h3>
          {safeDataPoints.length > 0 && (
            <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full shrink-0">
              {safeDataPoints.length} snapshots
            </span>
          )}
        </div>

        {/* Range Buttons (7d / 30d / All) */}
        <div className="w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setRange("7d")}
            className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              range === "7d"
                ? "bg-white text-slate-900 shadow-2xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            7 дней
          </button>
          <button
            type="button"
            onClick={() => setRange("30d")}
            className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              range === "30d"
                ? "bg-white text-slate-900 shadow-2xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            30 дней
          </button>
          <button
            type="button"
            onClick={() => setRange("all")}
            className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              range === "all"
                ? "bg-white text-slate-900 shadow-2xs font-bold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Всё время
          </button>
        </div>
      </div>

      {/* Stats Bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 sm:gap-6 text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 sm:px-4 py-2.5 flex-wrap">
          <div className="min-w-0">
            <span className="block sm:inline text-slate-500">Текущая ср. цена:{" "}</span>
            <b className="text-slate-900 font-extrabold">
              {Math.round(Number(stats.current_avg_top10 ?? 0)).toLocaleString("ru-RU")} zł
            </b>
          </div>
          <div className="min-w-0">
            <span className="block sm:inline text-slate-500">Ист. минимум:{" "}</span>
            <b className="text-emerald-700 font-extrabold">
              {Math.round(Number(stats.historical_min_avg ?? 0)).toLocaleString("ru-RU")} zł
            </b>
          </div>
          <div className="min-w-0">
            <span className="block sm:inline text-slate-500">Ист. максимум:{" "}</span>
            <b className="text-slate-700 font-extrabold">
              {Math.round(Number(stats.historical_max_avg ?? 0)).toLocaleString("ru-RU")} zł
            </b>
          </div>
          {stats.change_24h_pct !== undefined && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-1.5 min-w-0">
              <span className="text-slate-500">Динамика 24ч:</span>
              <span
                className={`font-bold inline-flex items-center gap-0.5 ${
                  stats.change_24h_pct < 0
                    ? "text-emerald-600"
                    : stats.change_24h_pct > 0
                    ? "text-rose-600"
                    : "text-slate-500"
                }`}
              >
                {stats.change_24h_pct < 0 ? (
                  <TrendingDown className="w-4 h-4" />
                ) : stats.change_24h_pct > 0 ? (
                  <TrendingUp className="w-4 h-4" />
                ) : (
                  <Minus className="w-4 h-4" />
                )}
                {stats.change_24h_pct > 0 ? "+" : ""}
                {stats.change_24h_pct}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Chart Canvas or Skeleton */}
      {isLoading && safeDataPoints.length === 0 ? (
        <LoadingSpinner
          variant="skeleton-chart"
          label="Построение графика ТОП-10 дешёвых предложений..."
          description="Сбор и агрегация исторических котировок из базы данных"
        />
      ) : safeDataPoints.length === 0 ? (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200/90 rounded-2xl p-8 sm:p-10 text-center space-y-2">
          <div className="text-3xl">📊</div>
          <h4 className="text-sm sm:text-base font-extrabold text-slate-800">
            История этого мониторинга формируется
          </h4>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Для этого мониторинга запущен регулярный сбор цен. График динамики и коридор цен ТОП-10 строятся по мере накопления истории замеров этого поиска (проверки каждые 3 часа).
          </p>
        </div>
      ) : (
        <div className="relative w-full space-y-2 overflow-hidden">
          {safeDataPoints.length === 1 && (
            <div className="flex flex-wrap items-center gap-2 bg-rose-50 border border-rose-200/80 text-rose-900 text-xs px-3.5 py-2 rounded-xl font-bold">
              <span>⏱️ Зафиксирован 1-й замер цен этого мониторинга ({Math.round(Number(safeDataPoints[0]?.avg_price ?? 0)).toLocaleString("ru-RU")} zł)</span>
              <span className="hidden sm:inline text-rose-400">•</span>
              <span className="text-rose-700 font-medium">График ценового коридора ТОП-10 строится по мере накопления истории замеров.</span>
            </div>
          )}
          {isLoading && (
            <LoadingSpinner
              variant="overlay"
              size="lg"
              label="Обновление диапазона..."
              description="Пересчитываем ценовой коридор ТОП-10"
            />
          )}
          <div
            ref={chartRef}
            id="avgTop10TimelineChart"
            className="w-full"
            style={{ height: `${chartHeight}px` }}
          />
        </div>
      )}
    </section>
  );
};
