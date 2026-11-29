import React, { useEffect, useRef, useState } from "react";
import { Star, RefreshCw, Layers } from "lucide-react";
import { HotelPassport } from "../types";
import { getHotelPassport, getHotelNormalizedHistory } from "../services/api";
import { ResponsiveModal } from "./common/ResponsiveModal";
import { useIsMobile } from "../hooks/useMediaQuery";
import { usePlotlyResize } from "../hooks/usePlotlyResize";

declare global {
  interface Window {
    Plotly?: any;
  }
}

interface Props {
  hotelId: string | null;
  onClose: () => void;
}

export const HotelPassportModal: React.FC<Props> = ({ hotelId, onClose }) => {
  const [passport, setPassport] = useState<HotelPassport | null>(null);
  const [normalizedData, setNormalizedData] = useState<any>(null);
  const [viewMode, setViewMode] = useState<"raw" | "normalized">("raw");
  const [isLoading, setIsLoading] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  usePlotlyResize([chartRef], [hotelId, passport, normalizedData, viewMode, isMobile]);

  useEffect(() => {
    if (!hotelId) return;
    setIsLoading(true);
    setNormalizedData(null);
    setViewMode("raw");

    Promise.all([
      getHotelPassport(hotelId).catch(() => null),
      getHotelNormalizedHistory(hotelId).catch(() => null),
    ])
      .then(([passData, normData]) => {
        setPassport(passData);
        setNormalizedData(normData);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load hotel passport:", err);
        setIsLoading(false);
      });
  }, [hotelId]);

  // Render Plotly chart based on active view mode (raw vs normalized)
  useEffect(() => {
    if (!chartRef.current || !window.Plotly) return;

    let xValues: string[] = [];
    let yValues: number[] = [];
    let hoverTexts: string[] = [];
    let lineColor = "#2563eb";

    const normHistory = Array.isArray(normalizedData?.history) ? normalizedData.history : [];
    const passHistory = Array.isArray(passport?.history_points) ? passport.history_points : [];

    if (viewMode === "normalized" && normHistory.length > 0) {
      xValues = normHistory.map((p: any) => p.recorded_at);
      yValues = normHistory.map((p: any) => Number(p.normalized_price_1p_8n ?? 0));
      hoverTexts = normHistory.map(
        (p: any) =>
          `<b>${Number(p.normalized_price_1p_8n ?? 0).toLocaleString("ru-RU")} zł</b> (1 чел. / 8 ночей)<br>` +
          `🏨 Чистая ставка отеля: ${p.pure_hotel_night_rate} zł / ночь<br>` +
          `✈️ Оценка перелёта: ${p.flight_estimate_seat} zł<br>` +
          `📌 Источник: ${p.source_type === "crawler_1p_8n" ? "🟢 Прямой замер (1p/8n)" : "🔵 Ре-нормализация v1"}`
      );
      lineColor = "#059669";
    } else if (passHistory.length > 0) {
      xValues = passHistory.map((p) => p.recorded_at);
      yValues = passHistory.map((p) => Number(p.total_price_pln ?? 0));
      hoverTexts = passHistory.map(
        (p) =>
          `<b>${Number(p.total_price_pln ?? 0).toLocaleString("ru-RU")} zł</b><br>` +
          `📅 Даты поездки: ${p.departure_date} (${p.duration_nights} ночей)<br>` +
          `🛫 Аэропорт: ${p.airport}<br>` +
          `💵 За ночь/чел: ${Number(p.price_per_night_per_pax ?? 0).toFixed(0)} zł`
      );
      lineColor = "#2563eb";
    }

    if (xValues.length === 0) return;

    const trace = {
      x: xValues,
      y: yValues,
      text: hoverTexts,
      hoverinfo: "text",
      mode: "lines+markers",
      type: "scatter",
      line: { color: lineColor, width: 2.5, shape: "spline" },
      marker: {
        color: lineColor,
        size: 7,
        line: { color: "#ffffff", width: 1.5 },
      },
    };

    const layout = {
      height: isMobile ? 220 : 288,
      margin: isMobile
        ? { t: 16, r: 12, b: 36, l: 44 }
        : { t: 20, r: 20, b: 40, l: 60 },
      autosize: true,
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      xaxis: {
        type: "date",
        gridcolor: "#f1f5f9",
        tickfont: { color: "#64748b", size: 10 },
        showline: true,
        linecolor: "#e2e8f0",
        nticks: isMobile ? 4 : undefined,
        automargin: true,
      },
      yaxis: {
        gridcolor: "#f1f5f9",
        tickfont: { color: "#64748b", size: 10 },
        ticksuffix: " zł",
        showline: true,
        linecolor: "#e2e8f0",
        automargin: true,
      },
      hoverlabel: {
        bgcolor: "#1e293b",
        font: { color: "#ffffff", size: 11, family: "Inter" },
      },
    };

    const config = {
      responsive: true,
      displayModeBar: false,
    };

    try {
      window.Plotly.react(chartRef.current, [trace], layout, config);
    } catch (e) {
      console.warn("Plotly modal chart error:", e);
    }
  }, [passport, normalizedData, viewMode, isMobile]);

  const subtitleNode = (
    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider flex-wrap">
      <span>{passport?.country || "Отель"}</span>
      {passport?.region && <span>• {passport.region}</span>}
      <span className="text-amber-500 flex items-center">
        {Array.from({ length: passport?.stars || 4 }).map((_, i) => (
          <Star key={i} className="w-3 h-3 fill-current" />
        ))}
      </span>
    </div>
  );

  return (
    <ResponsiveModal
      isOpen={Boolean(hotelId)}
      onClose={onClose}
      title={passport?.display_name || "Загрузка паспорта отеля..."}
      subtitle={subtitleNode}
      maxWidthClass="sm:max-w-4xl"
      bodyClassName="p-4 sm:p-6"
    >
      {isLoading ? (
        <div className="py-16 sm:py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-sm font-medium">Анализируем исторические срезы цен...</p>
        </div>
      ) : passport ? (
        <div>
          {/* View Mode Switcher Toolbar */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 mb-5 p-2 bg-slate-100/80 rounded-2xl border border-slate-200">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setViewMode("raw")}
                className={`w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all text-left sm:text-center cursor-pointer ${
                  viewMode === "raw"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                }`}
              >
                📊 Замеры конкретного тура (2+1 / точный состав)
              </button>
              <button
                type="button"
                onClick={() => setViewMode("normalized")}
                className={`w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-start sm:justify-center gap-1.5 cursor-pointer ${
                  viewMode === "normalized"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>🏷️ Нормализованный индекс (1 чел. • 8 ночей)</span>
                <span className="text-[9px] bg-emerald-100 text-emerald-800 font-extrabold px-1.5 py-0.5 rounded-full shrink-0">
                  ЭТАЛОН
                </span>
              </button>
            </div>

            <div className="text-[11px] text-slate-500 font-medium px-2">
              {viewMode === "raw" ? (
                <span>Прямые замеры цены выбранного состава и дат</span>
              ) : (
                <span>Исключает искажения разницы дат и состава гостей</span>
              )}
            </div>
          </div>

          {/* Mode Explanation Banner (when Normalized) */}
          {viewMode === "normalized" && (
            <div className="mb-5 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
              <span className="text-base shrink-0">💡</span>
              <div className="min-w-0">
                <span className="font-bold">Эталонный индекс отеля: 1 взрослый, 8 ночей.</span>
                <p className="text-[11px] text-emerald-800/90 mt-0.5 leading-relaxed">
                  Вычисляется из чистой посуточной ставки отеля ($H$) + фиксированного чартерного перелёта ($F$).
                  Позволяет честно сравнивать отель с другими гостиницами и оценивать реальный тренд без влияния сезонных смен дат вылета.
                </p>
              </div>
            </div>
          )}

          {/* Stat Cards Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="bg-emerald-50 border border-emerald-100 p-3.5 rounded-2xl">
              <div className="text-[11px] font-semibold text-emerald-700 uppercase">
                {viewMode === "normalized" ? "Мин. эталон (1p/8n)" : "Исторический минимум"}
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-emerald-900 mt-0.5">
                {viewMode === "normalized" && normalizedData?.stats?.min_normalized_pln != null
                  ? `${Number(normalizedData.stats.min_normalized_pln).toLocaleString("ru-RU")} zł`
                  : (passport.all_time_min_pln ? `${passport.all_time_min_pln.toLocaleString("ru-RU")} zł` : "—")}
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-100 p-3.5 rounded-2xl">
              <div className="text-[11px] font-semibold text-blue-700 uppercase">
                {viewMode === "normalized" ? "Медиана эталона" : "Медианная цена"}
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-blue-900 mt-0.5">
                {viewMode === "normalized" && normalizedData?.stats?.median_normalized_pln != null
                  ? `${Number(normalizedData.stats.median_normalized_pln).toLocaleString("ru-RU")} zł`
                  : (passport.typical_median_pln ? `${passport.typical_median_pln.toLocaleString("ru-RU")} zł` : "—")}
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
              <div className="text-[11px] font-semibold text-slate-600 uppercase">
                {viewMode === "normalized" ? "Макс. эталон" : "Максимум сезона"}
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-800 mt-0.5">
                {viewMode === "normalized" && normalizedData?.stats?.max_normalized_pln != null
                  ? `${Number(normalizedData.stats.max_normalized_pln).toLocaleString("ru-RU")} zł`
                  : (passport.all_time_max_pln ? `${passport.all_time_max_pln.toLocaleString("ru-RU")} zł` : "—")}
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
              <div className="text-[11px] font-semibold text-slate-600 uppercase">Всего замеров</div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-800 mt-0.5">
                {viewMode === "normalized" && normalizedData?.stats?.total_snapshots != null
                  ? `${normalizedData.stats.total_snapshots} точек`
                  : `${(passport.history_points || []).length} точек`}
              </div>
            </div>
          </div>

          {/* Plotly Chart Container */}
          <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200 overflow-hidden">
            <div className="text-xs font-bold text-slate-700 mb-2 flex flex-wrap items-center justify-between gap-2">
              <span>График колебания цен во времени:</span>
              <span className="text-[11px] font-normal text-slate-500">
                💡 Наведите курсор на точку, чтобы увидеть даты поездки
              </span>
            </div>
            <div
              ref={chartRef}
              className="w-full"
              style={{ height: isMobile ? "220px" : "288px" }}
            />
          </div>
        </div>
      ) : (
        <div className="py-12 text-center text-slate-500">
          Данные отеля не найдены.
        </div>
      )}
    </ResponsiveModal>
  );
};

