import React from "react";
import { ExternalLink, Star, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { FilterType, SearchHotelItem } from "../types";
import { LoadingSpinner } from "./common/LoadingSpinner";
import { DealScoreLegend } from "./common/DealScoreLegend";
import { HotelCard } from "./HotelCard";

interface HotelTableViewProps {
  hotels: SearchHotelItem[];
  isLoading?: boolean;
  onOpenPassport: (hotelId: string) => void;
  onToggleWatchlist: (hotel: SearchHotelItem) => void;
  watchedCohortHashes: Set<string>;
  sortField: string;
  sortAsc: boolean;
  onSort: (field: string) => void;
  totalFound?: number;
  isLastMinute?: boolean;
  filterType?: FilterType;
}

export const HotelTableView: React.FC<HotelTableViewProps> = ({
  hotels,
  isLoading = false,
  onOpenPassport,
  onToggleWatchlist,
  watchedCohortHashes,
  sortField,
  sortAsc,
  onSort,
  totalFound,
  isLastMinute = false,
  filterType = isLastMinute ? "lastminute" : "rolling",
}) => {
  const renderSortIcon = (field: string) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 opacity-40 shrink-0" />;
    }
    return sortAsc ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 font-extrabold shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 font-extrabold shrink-0" />
    );
  };
  return (
    <div className="space-y-4" id="tableSection">
      {/* Table Section Title */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <span>🏨</span>
          <span>
            Все отели<span className="hidden md:inline"> • клик по отелю откроет паспорт справа</span>
          </span>
        </h3>
        <span className="text-sm text-slate-500 font-semibold">
          Показано <b className="text-slate-900 font-black">{hotels.length}</b>
          {totalFound && totalFound > hotels.length ? ` из ${totalFound}` : ""} отелей
        </span>
      </div>

      {/* Deal Score Legend: collapsible on <640px, always open on >=640px */}
      <DealScoreLegend isLastMinute={isLastMinute} />

      {/* Hotels Table (Desktop >=768px) or Cards Grid (Mobile <768px) */}
      {isLoading && hotels.length === 0 ? (
        <>
          <div className="md:hidden">
            <LoadingSpinner
              variant="skeleton-cards"
              label="Загрузка каталога отелей..."
              description="Вычисляем актуальный Deal Score, 48ч динамику и исторический минимум"
            />
          </div>
          <div className="hidden md:block">
            <LoadingSpinner
              variant="skeleton-table"
              label="Загрузка каталога отелей..."
              description="Вычисляем актуальный Deal Score, 48ч динамику и исторический минимум"
            />
          </div>
        </>
      ) : (
        <>
          {/* Mobile <768px: Cards Grid */}
          <div className="md:hidden relative">
            {isLoading && (
              <LoadingSpinner
                variant="overlay"
                size="lg"
                label="Обновление каталога отелей..."
                description="Синхронизация котировок и пересчёт Deal Score"
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {hotels.map((hotel) => (
                <HotelCard
                  key={hotel.current_offer.cohort_hash}
                  hotel={hotel}
                  onOpenPassport={onOpenPassport}
                  onToggleWatchlist={onToggleWatchlist}
                  isWatched={watchedCohortHashes.has(hotel.current_offer.cohort_hash)}
                  isLastMinute={isLastMinute}
                />
              ))}
            </div>
          </div>

          {/* Desktop >=768px: Full Table */}
          <div className="hidden md:block hotels-table-container relative">
            {isLoading && (
              <LoadingSpinner
                variant="overlay"
                size="lg"
                label="Обновление каталога отелей..."
                description="Синхронизация котировок и пересчёт Deal Score"
              />
            )}
            <table className="hotels-table" id="hotelsTable">
          <thead>
            <tr className="bg-sky-50/80 border-b border-sky-100 text-sky-900 text-xs uppercase tracking-wider font-extrabold select-none">
              <th
                onClick={() => onSort("hotel")}
                className="cursor-pointer hover:text-blue-900 pl-4 py-3 rounded-l-xl transition-colors min-w-[340px]"
                style={{ width: "30%" }}
              >
                <div className="flex items-center gap-1.5">
                  <span>ОТЕЛЬ</span>
                  {renderSortIcon("hotel")}
                </div>
              </th>
              <th
                onClick={() => onSort("price")}
                className="cursor-pointer hover:text-blue-900 py-3 transition-colors min-w-[115px]"
                style={{ width: "11%" }}
              >
                <div className="flex items-center gap-1.5">
                  <span>ЦЕНА</span>
                  {renderSortIcon("price")}
                </div>
              </th>
              <th
                onClick={() => onSort("deal_score")}
                className="cursor-pointer hover:text-blue-900 py-3 transition-colors min-w-[105px]"
                style={{ width: "9%" }}
              >
                <div className="flex items-center gap-1.5">
                  <span>DEAL SCORE</span>
                  {renderSortIcon("deal_score")}
                </div>
              </th>
              <th style={{ width: "8%", textAlign: "center" }} className="py-3 min-w-[95px]">
                {isLastMinute ? "СТАТУС СБРОСА" : "ПРОГНОЗ"}
              </th>
              <th
                onClick={() => onSort("ta_rating")}
                className="cursor-pointer hover:text-blue-900 py-3 text-center transition-colors min-w-[85px]"
                style={{ width: "7%" }}
                title="Рейтинг отеля на TripAdvisor"
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span className="font-extrabold text-[11px] tracking-tight text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-md border border-emerald-300">
                    TripAdvisor
                  </span>
                  {renderSortIcon("ta_rating")}
                </div>
              </th>
              <th
                onClick={() => onSort("delta48")}
                className="cursor-pointer hover:text-blue-900 py-3 text-center transition-colors min-w-[75px]"
                style={{ width: "6%" }}
                title={
                  isLastMinute || filterType === "lastminute"
                    ? "Дней до срочного вылета горящего тура"
                    : filterType === "early_booking"
                    ? "Изменение цены за 30 дней (или 48ч) по данным мониторинга"
                    : "Реальное изменение цены отеля за последние 48 часов по данным мониторинга"
                }
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span>
                    {isLastMinute || filterType === "lastminute"
                      ? "ДО ВЫЛЕТА"
                      : filterType === "early_booking"
                      ? "Δ 30Д"
                      : "Δ 48Ч"}
                  </span>
                  {renderSortIcon("delta48")}
                </div>
              </th>
              <th
                onClick={() => onSort("delta_avg")}
                className="cursor-pointer hover:text-blue-900 py-3 text-center transition-colors min-w-[80px]"
                style={{ width: "6%" }}
                title="Отклонение текущей цены от типичной сезонной нормы отеля"
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span>Δ К НОРМЕ</span>
                  {renderSortIcon("delta_avg")}
                </div>
              </th>
              <th style={{ width: "7%" }} className="py-3 min-w-[85px]">
                РЕГИОН
              </th>
              <th style={{ width: "9%" }} className="py-3 min-w-[110px]">
                ДАТЫ
              </th>
              <th style={{ width: "4%", textAlign: "center" }} className="py-3 min-w-[55px]">
                ДЛИТ.
              </th>
              <th style={{ width: "11%", textAlign: "right" }} className="py-3 pr-4 rounded-r-xl min-w-[145px]">
                ССЫЛКА
              </th>
            </tr>
          </thead>
          <tbody>
            {hotels.map((hotel, idx) => {
              const offer = hotel.current_offer;
              const intel = hotel.intelligence;
              const isWatched = watchedCohortHashes.has(offer.cohort_hash);
              const isNearBottom = idx >= hotels.length - 2 && hotels.length > 3;

              // Delta values (for early_booking prefer 30d delta when present)
              const delta48 =
                filterType === "early_booking" && intel.change_30d_pct !== null && intel.change_30d_pct !== undefined
                  ? intel.change_30d_pct
                  : intel.drop_48h_pct;
              const deltaAvg = intel.delta_vs_typical_pct;

              // Check if urgent / last minute
              const daysToDep = (() => {
                const depStr = offer.departure_date;
                if (!depStr) return null;
                try {
                  const dep = new Date(String(depStr).split("T")[0]);
                  const now = new Date();
                  now.setHours(0, 0, 0, 0);
                  dep.setHours(0, 0, 0, 0);
                  return Math.round((dep.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
                } catch {
                  return null;
                }
              })();

              const isRowLM = isLastMinute || (daysToDep !== null && daysToDep >= 0 && daysToDep <= 4);

              // Deal score pill
              let dealPillClass = "deal-badge-normal";
              let dealText = `${intel.deal_score} Normal`;
              if (intel.deal_score >= 85) {
                dealPillClass = "deal-badge-hot";
                dealText = isRowLM ? `${intel.deal_score} 🔥 Сброс` : `${intel.deal_score} 🔥 Hot`;
              } else if (intel.deal_score >= 70) {
                dealPillClass = "deal-badge-good";
                dealText = `${intel.deal_score} ✅ Good`;
              } else if (intel.deal_score < 45) {
                dealPillClass = "deal-badge-bad";
                dealText = isRowLM ? `${intel.deal_score} ⚠️ Наценка` : `${intel.deal_score} 📈 Bad`;
              } else if (isRowLM) {
                dealText = `${intel.deal_score} ⚖️ Обычная`;
              }

              // Forecast tip & pill
              let forecastPill;
              if (isRowLM) {
                const spreadNote =
                  intel.spread_vs_std_pln !== null && intel.spread_vs_std_pln !== undefined && intel.upcoming_std_date
                    ? `${intel.spread_vs_std_pln > 0 ? `+${Math.round(intel.spread_vs_std_pln)}` : Math.round(intel.spread_vs_std_pln)} zł vs ${intel.upcoming_std_date.slice(5).replace("-", ".")}`
                    : null;

                if (intel.hopper_verdict === "OVERPRICED" || intel.deal_score < 45 || (intel.spread_vs_std_pln && intel.spread_vs_std_pln > 50)) {
                  forecastPill = (
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className="hopper-pill overpriced font-black"
                        data-tip={intel.recommendation || "⚠️ Наценка перед вылетом! Обычный регулярный рейс выгоднее."}
                      >
                        ⚠️ НАЦЕНКА
                      </span>
                      {spreadNote && (
                        <span className="text-[10px] font-bold text-rose-700">{spreadNote}</span>
                      )}
                    </div>
                  );
                } else if (intel.deal_score >= 80 || (deltaAvg !== null && deltaAvg !== undefined && deltaAvg <= -12)) {
                  forecastPill = (
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className="hopper-pill buy-now font-black"
                        data-tip={intel.recommendation || "🔥 Честный горящий сброс! Выгодный момент для покупки."}
                      >
                        🔥 БРАТЬ
                      </span>
                      {spreadNote && (
                        <span className="text-[10px] font-bold text-emerald-700">{spreadNote}</span>
                      )}
                    </div>
                  );
                } else {
                  forecastPill = (
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className="hopper-pill wait font-black"
                        style={{ background: "#f8fafc", color: "#475569", border: "1px solid #cbd5e1" }}
                        data-tip={intel.recommendation || "⚖️ Обычный тариф без скидки."}
                      >
                        {intel.action_label || "⚖️ БЕЗ СКИДКИ"}
                      </span>
                      {spreadNote && (
                        <span className="text-[10px] font-medium text-slate-500">{spreadNote}</span>
                      )}
                    </div>
                  );
                }
              } else {
                const forecastTip = intel.recommendation
                  ? intel.recommendation
                  : intel.deal_score >= 80
                  ? "Рекомендуется покупать сейчас: цена ниже сезонной нормы."
                  : intel.deal_score < 45 || intel.hopper_verdict === "OVERPRICED"
                  ? "Цена завышена относительно истории. Лучше подождать снижения."
                  : "Обычный уровень цен. Спешить с бронированием не требуется.";

                forecastPill = (
                  <span className="hopper-pill wait" data-tip={forecastTip}>
                    {intel.action_label || "🟡 ЖДАТЬ"}
                  </span>
                );
                if (intel.deal_score >= 80 || intel.hopper_verdict === "BUY NOW") {
                  forecastPill = (
                    <span className="hopper-pill buy-now" data-tip={forecastTip}>
                      {intel.action_label || "🟢 ПОКУПАТЬ"}
                    </span>
                  );
                } else if (intel.hopper_verdict === "OVERPRICED" || intel.deal_score < 45) {
                  forecastPill = (
                    <span className="hopper-pill overpriced" data-tip={forecastTip}>
                      {intel.action_label || "🔴 ДОРОГО"}
                    </span>
                  );
                }
              }

              return (
                <tr
                  key={offer.cohort_hash}
                  onClick={() => onOpenPassport(hotel.hotel_id)}
                  className="group cursor-pointer hover:bg-sky-50/60 transition-colors hover:relative hover:z-30"
                >
                  {/* Hotel Cell */}
                  <td className="pl-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {/* Standalone Watchlist Star Button (Left of thumbnail, isolated from hover zoom) */}
                      <button
                        type="button"
                        data-testid="favorite-name-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWatchlist(hotel);
                        }}
                        className={`shrink-0 p-2 rounded-xl transition-all cursor-pointer ${
                          isWatched
                            ? "bg-amber-100 text-amber-500 hover:bg-amber-200 shadow-2xs"
                            : "text-slate-300 hover:text-amber-500 hover:bg-slate-100/90"
                        }`}
                        title={isWatched ? "В избранном (нажмите для удаления)" : "Добавить в избранное"}
                      >
                        <Star
                          className={`w-5 h-5 transition-transform active:scale-90 ${
                            isWatched ? "fill-amber-400 text-amber-500" : "fill-none stroke-current stroke-2"
                          }`}
                        />
                      </button>

                      {/* 104x70 Aspect 16:10 Image with Hover Zoom Popover */}
                      <div className="relative group/thumb shrink-0">
                        <div className="w-[104px] h-[70px] rounded-xl overflow-hidden bg-slate-100 border border-slate-200/90 shadow-2xs group-hover/thumb:shadow transition-shadow">
                          <img
                            src={
                              hotel.main_image_url ||
                              "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=300&q=80"
                            }
                            alt={hotel.hotel_name}
                            className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                            loading="lazy"
                          />
                        </div>

                        {/* Large Hover Zoom Popover (desktop hover only) */}
                        <div
                          className={`hidden lg:group-hover/thumb:block absolute left-0 ${
                            isNearBottom ? "bottom-0" : "top-0"
                          } z-50 w-[360px] sm:w-[400px] rounded-2xl overflow-hidden bg-white shadow-2xl border-2 border-white ring-1 ring-slate-900/15 pointer-events-none transition-all duration-200 animate-in fade-in zoom-in-95`}
                        >
                          <div className="relative h-[240px] bg-slate-900">
                            <img
                              src={
                                hotel.main_image_url ||
                                "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80"
                              }
                              alt={hotel.hotel_name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-black/30 pointer-events-none" />

                            <div className="absolute top-2.5 right-3 bg-black/60 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                              <span>🔍 HD предпросмотр</span>
                            </div>

                            <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                              <div className="flex items-center justify-between text-amber-400 mb-0.5">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-300">
                                  {hotel.region || hotel.country}
                                </span>
                                <div className="flex items-center">
                                  {Array.from({ length: hotel.stars || 4 }).map((_, i) => (
                                    <Star key={i} className="w-3 h-3 fill-current" />
                                  ))}
                                </div>
                              </div>
                              <div className="font-black text-white text-[15px] line-clamp-1 drop-shadow-sm">
                                {hotel.hotel_name}
                              </div>
                              <div className="flex items-center justify-between text-xs mt-1.5 pt-1.5 border-t border-white/20">
                                <span className="font-extrabold text-amber-300">
                                  {dealText}
                                </span>
                                <span className="font-black text-white text-sm">
                                  {offer.total_price_pln.toLocaleString("ru-RU")} zł
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          {hotel.country && (
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                              {hotel.country}
                            </span>
                          )}
                          <div className="flex items-center text-amber-400">
                            {Array.from({ length: hotel.stars || 4 }).map((_, i) => (
                              <Star key={i} className="w-3 h-3 fill-current" />
                            ))}
                          </div>
                        </div>

                        <div
                          className="font-black text-slate-900 group-hover:text-blue-600 transition-colors cursor-pointer text-[14.5px] sm:text-[15.5px] leading-snug line-clamp-1 tracking-tight"
                          title={`${hotel.hotel_name} — открыть паспорт`}
                        >
                          {hotel.hotel_name}
                        </div>

                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className="spec-badge spec-beach text-[10.5px] font-extrabold px-1.5 py-0.5 rounded-md border border-sky-200">
                            🏖️ {hotel.beach_line || hotel.specs?.beach_line || 1} линия
                          </span>
                          {(hotel.has_aquapark || hotel.specs?.has_aquapark || hotel.hotel_name.toLowerCase().includes("aqua")) && (
                            <span className="spec-badge spec-aqua text-[10.5px] font-extrabold px-1.5 py-0.5 rounded-md border border-cyan-200">
                              🎢 Аквапарк
                            </span>
                          )}
                          {(hotel.has_heated_pools || hotel.specs?.has_heated_pools) && (
                            <span className="spec-badge text-[10.5px] font-extrabold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                              🔥 Подогрев
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Price */}
                  <td className="whitespace-nowrap px-3">
                    <div className="text-[18px] sm:text-[21px] font-black text-slate-900 whitespace-nowrap tracking-tight">
                      {offer.total_price_pln.toLocaleString("ru-RU")} zł
                    </div>
                    <div className="text-[13px] text-slate-500 font-bold mt-0.5">
                      {offer.price_per_night_pax} zł/ночь
                    </div>
                  </td>

                  {/* Deal Score */}
                  <td className="whitespace-nowrap px-3">
                    <span className={`text-[13px] sm:text-[14px] font-black px-3.5 py-1.5 rounded-full border shadow-2xs whitespace-nowrap ${dealPillClass}`}>
                      {dealText}
                    </span>
                  </td>

                  {/* Forecast */}
                  <td style={{ textAlign: "center" }} className="whitespace-nowrap px-2">
                    <div className="text-[12.5px] font-black">
                      {forecastPill}
                    </div>
                  </td>

                  {/* TripAdvisor */}
                  <td style={{ textAlign: "center" }} className="whitespace-nowrap px-2">
                    {hotel.ta_rating && hotel.ta_rating > 0 ? (
                      <div className="inline-flex items-center gap-1 text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-300 font-extrabold text-[12.5px] shadow-2xs" title={`TripAdvisor: ${hotel.ta_rating.toFixed(1)}/5`}>
                        <span className="text-emerald-600 font-black">★</span>
                        <span>{hotel.ta_rating.toFixed(1)}</span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center justify-center text-slate-400 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 font-bold text-[12px]" title="Рейтинг TripAdvisor не найден">
                        —
                      </span>
                    )}
                  </td>

                  {/* Δ 48ч / До вылета */}
                  <td style={{ textAlign: "center" }} className="whitespace-nowrap px-2">
                    {isRowLM ? (
                      daysToDep !== null ? (
                        daysToDep <= 0 ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-black px-2.5 py-1 rounded-lg text-rose-700 bg-rose-50 border border-rose-200 shadow-2xs select-none" title="Вылет сегодня!">
                            <span>⚡ Сегодня</span>
                          </span>
                        ) : daysToDep === 1 ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-black px-2.5 py-1 rounded-lg text-amber-800 bg-amber-50 border border-amber-300 shadow-2xs select-none" title="Вылет завтра!">
                            <span>⚡ Завтра</span>
                          </span>
                        ) : daysToDep === 2 ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-black px-2.5 py-1 rounded-lg text-amber-700 bg-amber-50/80 border border-amber-200 shadow-2xs select-none" title="Вылет через 2 дня">
                            <span>⚡ 2 дня</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-black px-2.5 py-1 rounded-lg text-sky-700 bg-sky-50 border border-sky-200 shadow-2xs select-none" title={`Вылет через ${daysToDep} дней`}>
                            <span>⚡ {daysToDep} дн.</span>
                          </span>
                        )
                      ) : (
                        <span className="text-[12px] font-bold text-amber-600 select-none">⚡ Срочно</span>
                      )
                    ) : delta48 !== null && delta48 !== undefined ? (
                      delta48 < 0 ? (
                        <span className="delta-badge-down inline-flex items-center justify-center gap-1 whitespace-nowrap text-[12.5px] font-black px-2.5 py-1 rounded-lg text-emerald-700 bg-emerald-50 border border-emerald-200 shadow-2xs select-none" title={`Снижение цены на ${Math.abs(delta48).toFixed(1)}% за последние 48 часов`}>
                          <span>↓</span>
                          <span>{delta48.toFixed(1)}%</span>
                        </span>
                      ) : delta48 > 0 ? (
                        <span className="delta-badge-up inline-flex items-center justify-center gap-1 whitespace-nowrap text-[12.5px] font-black px-2.5 py-1 rounded-lg text-rose-700 bg-rose-50 border border-rose-200 shadow-2xs select-none" title={`Повышение цены на ${delta48.toFixed(1)}% за последние 48 часов`}>
                          <span>↑</span>
                          <span>+{delta48.toFixed(1)}%</span>
                        </span>
                      ) : (
                        <span className="text-[12.5px] font-bold text-slate-400 select-none" title="Цена не менялась за 48ч">0%</span>
                      )
                    ) : (
                      <span className="text-[13px] font-bold text-slate-300 select-none" title="Отель недавно найден, замеры за 48ч отсутствуют">—</span>
                    )}
                  </td>

                  {/* Δ к норме (средней) */}
                  <td style={{ textAlign: "center" }} className="whitespace-nowrap px-2">
                    {deltaAvg !== null && deltaAvg !== undefined ? (
                      deltaAvg < 0 ? (
                        <span className="delta-badge-down inline-flex items-center justify-center gap-1 whitespace-nowrap text-[12.5px] font-black px-2.5 py-1 rounded-lg text-emerald-700 bg-emerald-50 border border-emerald-200 shadow-2xs select-none" title={`На ${Math.abs(deltaAvg).toFixed(1)}% ниже сезонной нормы (${intel.typical_median_pln ? intel.typical_median_pln.toLocaleString("ru-RU") + " zł" : ""})`}>
                          <span>↓</span>
                          <span>{deltaAvg.toFixed(1)}%</span>
                        </span>
                      ) : deltaAvg > 0 ? (
                        <span className="delta-badge-up inline-flex items-center justify-center gap-1 whitespace-nowrap text-[12.5px] font-black px-2.5 py-1 rounded-lg text-rose-700 bg-rose-50 border border-rose-200 shadow-2xs select-none" title={`На ${deltaAvg.toFixed(1)}% выше сезонной нормы (${intel.typical_median_pln ? intel.typical_median_pln.toLocaleString("ru-RU") + " zł" : ""})`}>
                          <span>↑</span>
                          <span>+{deltaAvg.toFixed(1)}%</span>
                        </span>
                      ) : (
                        <span className="text-[12.5px] font-bold text-slate-400 select-none" title="Точно соответствует средней норме">0%</span>
                      )
                    ) : (
                      <span className="text-[13px] font-bold text-slate-300 select-none" title="Недостаточно истории для расчета нормы">—</span>
                    )}
                  </td>

                  {/* Region */}
                  <td className="text-[13px] font-bold text-slate-700 truncate px-2">
                    {hotel.region || "Анталья"}
                  </td>

                  {/* Dates */}
                  <td className="whitespace-nowrap px-3">
                    <div className="text-[13.5px] font-black text-slate-900 whitespace-nowrap">
                      {offer.departure_date}
                    </div>
                    <div className="text-[12px] text-blue-700 font-black bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md inline-block uppercase tracking-wide mt-1">
                      {offer.airport}
                    </div>
                  </td>

                  {/* Duration */}
                  <td style={{ textAlign: "center" }} className="whitespace-nowrap px-2">
                    <span className="inline-flex items-center justify-center text-[13px] font-black text-slate-800 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 whitespace-nowrap select-none">
                      {offer.duration_nights}н
                    </span>
                  </td>

                  {/* Actions / Links */}
                  <td className="whitespace-nowrap pr-4 pl-2 text-right">
                    <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPassport(hotel.hotel_id);
                        }}
                        className="px-3.5 py-2 text-[13px] font-black text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl border border-blue-200 shadow-2xs hover:shadow-xs transition-all whitespace-nowrap cursor-pointer"
                        title="Открыть AI Паспорт отеля справа"
                      >
                        Паспорт
                      </button>

                      {offer.booking_url && (
                        <a
                          href={offer.booking_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-blue-600 border border-slate-200 shadow-2xs transition-all cursor-pointer"
                          title="Открыть на Fly.pl"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
};
