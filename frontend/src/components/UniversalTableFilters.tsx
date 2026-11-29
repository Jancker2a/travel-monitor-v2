import React, { useState, useRef, useEffect } from "react";
import {
  Search,
  Star,
  LayoutGrid,
  Table,
  Globe,
  BellRing,
  Radio,
  ChevronDown,
  X,
  SlidersHorizontal,
  ArrowUpDown,
} from "lucide-react";

export interface FilterState {
  search: string;
  priceMin?: string;
  priceMax?: string;
  selectedStars?: number[]; // [5, 4, 3, 2]
  stars?: string; // backwards compatibility
  recommendation: string;
  tripAdvisor: string;
  change: string;
  region: string;
  airport?: string;
  firstLineOnly?: boolean;
  hasAquapark?: boolean;
  hasHeatedPools?: boolean;
  onlyFavorites: boolean;
}

interface UniversalTableFiltersProps {
  viewMode: "cards" | "table" | "arbitrage";
  onViewModeChange: (mode: "cards" | "table" | "arbitrage") => void;
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
  onClear: () => void;
  regions: string[];
  airports?: string[];
  arbitrageCount?: number;
  showArbitrageTab?: boolean;
  onOpenMonitorAlerts?: () => void;
  onSaveSearchAsMonitor?: () => void;
  sortField?: string;
  sortAsc?: boolean;
  onSortChange?: (field: string, asc: boolean) => void;
  isLastMinute?: boolean;
}

export const UniversalTableFilters: React.FC<UniversalTableFiltersProps> = ({
  viewMode,
  onViewModeChange,
  filters,
  onFilterChange,
  onClear,
  regions,
  airports = [],
  arbitrageCount,
  showArbitrageTab = true,
  onOpenMonitorAlerts,
  onSaveSearchAsMonitor,
  sortField = "price",
  sortAsc = true,
  onSortChange,
  isLastMinute = false,
}) => {
  const [isStarsOpen, setIsStarsOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const starsDropdownRef = useRef<HTMLDivElement>(null);

  const activeSecondaryCount = [
    Boolean(filters.priceMin),
    Boolean(filters.priceMax && filters.priceMax !== "all"),
    Boolean(filters.selectedStars && filters.selectedStars.length > 0 && filters.selectedStars.length < 4),
    Boolean(filters.recommendation),
    Boolean(filters.tripAdvisor),
    Boolean(filters.change),
    Boolean(filters.region),
    Boolean(filters.airport),
    Boolean(filters.firstLineOnly),
    Boolean(filters.hasAquapark),
    Boolean(filters.hasHeatedPools),
    Boolean(filters.onlyFavorites),
  ].filter(Boolean).length;

  const currentSortValue = `${sortField}:${sortAsc ? "asc" : "desc"}`;
  const handleMobileSortChange = (val: string) => {
    if (!onSortChange) return;
    const [field, dir] = val.split(":");
    onSortChange(field, dir === "asc");
  };

  // Close stars dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (starsDropdownRef.current && !starsDropdownRef.current.contains(event.target as Node)) {
        setIsStarsOpen(false);
      }
    };
    if (isStarsOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isStarsOpen]);

  const starOptions = [
    { value: 5, label: "5 звёзд", starsText: "⭐⭐⭐⭐⭐" },
    { value: 4, label: "4 звезды", starsText: "⭐⭐⭐⭐" },
    { value: 3, label: "3 звезды", starsText: "⭐⭐⭐" },
    { value: 2, label: "1–2 звезды", starsText: "⭐⭐" },
  ];

  const selectedStars = filters.selectedStars || [];
  const isAllStars = selectedStars.length === 0 || selectedStars.length === starOptions.length;

  const toggleStar = (val: number) => {
    let next: number[];
    if (isAllStars) {
      // If currently all selected, clicking one isolates all others
      next = starOptions.map((o) => o.value).filter((v) => v !== val);
    } else if (selectedStars.includes(val)) {
      next = selectedStars.filter((v) => v !== val);
    } else {
      next = [...selectedStars, val];
    }
    if (next.length === starOptions.length || next.length === 0) {
      next = [];
    }
    onFilterChange({ ...filters, selectedStars: next, stars: "" });
  };

  const getStarsBtnLabel = () => {
    if (isAllStars) return "Все категории ★";
    const sorted = [...selectedStars].sort((a, b) => b - a);
    if (sorted.length === 1) {
      return sorted[0] === 2 ? "1–2★" : `Только ${sorted[0]}★`;
    }
    return sorted.map((s) => (s === 2 ? "1–2★" : `${s}★`)).join(", ");
  };
  return (
    <div className="space-y-3.5" id="globalFiltersWrap">
      {/* View Switcher Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
          <span className="hidden sm:inline text-xs font-extrabold text-slate-500 uppercase tracking-wider shrink-0">
            Вид
          </span>
          <div className="flex sm:inline-flex items-center w-full sm:w-auto bg-slate-100 p-1 rounded-xl border border-slate-200 min-w-0">
            <button
              type="button"
              onClick={() => onViewModeChange("cards")}
              className={`flex-1 sm:flex-initial justify-center min-h-[44px] sm:min-h-0 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === "cards"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span>Карточки</span>
            </button>

            <button
              type="button"
              onClick={() => onViewModeChange("table")}
              className={`flex-1 sm:flex-initial justify-center min-h-[44px] sm:min-h-0 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                viewMode === "table"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Table className="w-4 h-4 shrink-0" />
              <span>Таблица</span>
            </button>

            {showArbitrageTab && (
              <button
                id="modeBtnArbitrage"
                type="button"
                onClick={() => onViewModeChange("arbitrage")}
                className={`flex-1 sm:flex-initial justify-center min-h-[44px] sm:min-h-0 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  viewMode === "arbitrage"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Globe className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="min-[420px]:hidden">Арбитраж</span>
                <span className="hidden min-[420px]:inline">Арбитраж BER</span>
                {arbitrageCount != null && arbitrageCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black bg-blue-100 text-blue-700">
                    {arbitrageCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {onSaveSearchAsMonitor ? (
          <button
            type="button"
            onClick={onSaveSearchAsMonitor}
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white cursor-pointer shadow-xs hover:shadow active:scale-[0.98] shrink-0 whitespace-nowrap"
            title="Отслеживать цены по этому поиску и получать уведомления в Telegram"
          >
            <Radio className="w-4 h-4 text-white animate-pulse shrink-0" />
            <span>Авто-мониторинг цен</span>
          </button>
        ) : onOpenMonitorAlerts ? (
          <button
            type="button"
            onClick={onOpenMonitorAlerts}
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 cursor-pointer shadow-xs active:scale-[0.98] shrink-0 whitespace-nowrap"
            title="Настроить гибкие Telegram-алерты, пороги цен и частоту дайджестов"
          >
            <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Telegram-алерты</span>
          </button>
        ) : null}
      </div>

      {/* Filter Selects & Search Bar Row - hidden in arbitrage mode because arbitrage has its own specialized toolbar */}
      {viewMode !== "arbitrage" && (
        <div className="flex flex-col md:flex-row md:items-center gap-2.5 md:flex-wrap bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          {/* Search (always visible) */}
          <div className="relative w-full md:min-w-[200px] md:flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              id="searchInput"
              value={filters.search}
              onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
              placeholder="Поиск по отелям, дате или аэропорту..."
              className="w-full min-h-[44px] md:min-h-0 pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium text-slate-900"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, search: "" })}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Очистить поиск"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile (<768px) Quick Row: Sort Selector + Collapsible Filters Toggle */}
          <div className="flex items-center gap-2 w-full md:hidden">
            {onSortChange && (
              <div className="relative flex-1 min-w-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  aria-label="Сортировка отелей"
                  value={currentSortValue}
                  onChange={(e) => handleMobileSortChange(e.target.value)}
                  className="appearance-none w-full max-w-full min-h-[44px] text-xs py-2 pl-8 pr-8 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer truncate"
                >
                  <option value="price:asc">Цена: сначала дешёвые ↑</option>
                  <option value="price:desc">Цена: сначала дорогие ↓</option>
                  <option value="deal_score:desc">Deal Score: сначала лучшие</option>
                  <option value="ta_rating:desc">TripAdvisor: рейтинг ↓</option>
                  <option value="delta48:asc">
                    {isLastMinute ? "До вылета: ближайшие" : "Δ 48ч: макс. снижение"}
                  </option>
                  <option value="delta_avg:asc">Δ к норме: макс. выгода</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen((prev) => !prev)}
              aria-expanded={isMobileFiltersOpen}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
                isMobileFiltersOpen || activeSecondaryCount > 0
                  ? "bg-blue-50 text-blue-700 border-blue-300"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Фильтры{activeSecondaryCount > 0 ? ` (${activeSecondaryCount})` : ""}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${isMobileFiltersOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          {/* Secondary Filters: collapsed behind toggle on <768px, always inline on >=768px */}
          <div
            className={`${
              isMobileFiltersOpen ? "flex" : "hidden"
            } md:contents flex-wrap items-center gap-2.5 w-full pt-1 md:pt-0 border-t border-slate-100 md:border-t-0`}
          >
            {/* Price Range: от ... до ... zł */}
            <div className="flex items-center justify-between sm:justify-start w-full sm:w-auto min-h-[44px] md:min-h-0 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs sm:text-sm font-medium text-slate-700 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-colors shrink-0">
              <span className="text-slate-400 font-bold mr-1.5 select-none text-[11px] sm:text-xs shrink-0">Цена:</span>
              <input
                type="number"
                min="0"
                step="100"
                id="priceMinInput"
                value={filters.priceMin || ""}
                onChange={(e) => onFilterChange({ ...filters, priceMin: e.target.value })}
                placeholder="от"
                className="flex-1 sm:flex-initial min-w-0 w-16 sm:w-20 bg-white border border-slate-200 rounded-lg px-2 py-1.5 md:py-1 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 text-xs sm:text-sm font-medium"
              />
              <span className="text-slate-300 mx-1 select-none font-bold shrink-0">—</span>
              <input
                type="number"
                min="0"
                step="100"
                id="priceMaxInput"
                value={filters.priceMax && filters.priceMax !== "all" ? filters.priceMax : ""}
                onChange={(e) => onFilterChange({ ...filters, priceMax: e.target.value })}
                placeholder="до"
                className="flex-1 sm:flex-initial min-w-0 w-16 sm:w-20 bg-white border border-slate-200 rounded-lg px-2 py-1.5 md:py-1 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 text-xs sm:text-sm font-medium"
              />
              <span className="text-slate-400 text-xs font-semibold ml-1.5 select-none shrink-0">zł</span>
              {(filters.priceMin || (filters.priceMax && filters.priceMax !== "all")) && (
                <button
                  type="button"
                  onClick={() => onFilterChange({ ...filters, priceMin: "", priceMax: "" })}
                  className="ml-1.5 p-1 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer shrink-0"
                  title="Сбросить диапазон цен"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Stars Dropdown with Checkboxes */}
            <div ref={starsDropdownRef} className="relative w-full sm:w-auto shrink-0">
              <button
                type="button"
                id="starsFilterBtn"
                onClick={() => setIsStarsOpen((prev) => !prev)}
                className={`w-full sm:w-auto justify-between sm:justify-start min-h-[44px] md:min-h-0 flex items-center gap-1.5 text-xs sm:text-sm py-2 px-3 sm:px-3.5 rounded-xl font-medium border cursor-pointer transition-colors ${
                  !isAllStars
                    ? "bg-amber-50 text-amber-900 border-amber-300 font-bold"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Star className={`w-4 h-4 ${!isAllStars ? "fill-amber-400 text-amber-500" : "text-amber-400"}`} />
                  <span>{getStarsBtnLabel()}</span>
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isStarsOpen ? "rotate-180" : ""}`} />
              </button>

              {isStarsOpen && (
                <div className="absolute left-0 right-0 sm:left-auto sm:right-0 sm:w-60 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-2 space-y-1">
                  <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Категория отеля
                    </span>
                    <button
                      type="button"
                      onClick={() => onFilterChange({ ...filters, selectedStars: [], stars: "" })}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      {isAllStars ? "Сбросить" : "Выбрать все"}
                    </button>
                  </div>

                  {starOptions.map((opt) => {
                    const isChecked = isAllStars || selectedStars.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className="flex items-center gap-2.5 px-2.5 py-2 md:py-1.5 rounded-xl hover:bg-slate-50 cursor-pointer select-none transition-colors text-xs sm:text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStar(opt.value)}
                          className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500/30 cursor-pointer"
                        />
                        <span className="tracking-tight text-xs">{opt.starsText}</span>
                        <span className="font-medium text-slate-700 flex-1">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Forecast / Recommendations Filter */}
            <div className="relative w-full sm:w-auto shrink-0">
              <select
                id="forecastFilter"
                value={filters.recommendation}
                onChange={(e) => onFilterChange({ ...filters, recommendation: e.target.value })}
                className="appearance-none w-full sm:w-auto max-w-full min-h-[44px] md:min-h-0 text-xs sm:text-sm py-2 pl-3.5 pr-10 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition-colors"
              >
                <option value="">Все рекомендации</option>
                <option value="buy">🟢 Покупать (80+)</option>
                <option value="wait">🟡 Ждать</option>
                <option value="expensive">🔴 Дорого</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* TripAdvisor Filter */}
            <div className="relative w-full sm:w-auto shrink-0">
              <select
                id="taFilter"
                value={filters.tripAdvisor}
                onChange={(e) => onFilterChange({ ...filters, tripAdvisor: e.target.value })}
                className="appearance-none w-full sm:w-auto max-w-full min-h-[44px] md:min-h-0 text-xs sm:text-sm py-2 pl-3.5 pr-10 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition-colors"
              >
                <option value="">Все рейтинги TripAdvisor</option>
                <option value="4.5">Рейтинг ≥ 4.5</option>
                <option value="4.0">Рейтинг ≥ 4.0</option>
                <option value="3.5">Рейтинг ≥ 3.5</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Price Changes Filter */}
            <div className="relative w-full sm:w-auto shrink-0">
              <select
                id="changeFilter"
                value={filters.change}
                onChange={(e) => onFilterChange({ ...filters, change: e.target.value })}
                className="appearance-none w-full sm:w-auto max-w-full min-h-[44px] md:min-h-0 text-xs sm:text-sm py-2 pl-3.5 pr-10 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition-colors"
              >
                <option value="">Все изменения</option>
                <option value="decrease">📉 Снижение цен</option>
                <option value="increase">📈 Рост цен</option>
                <option value="stable">Стабильные</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Regions Filter */}
            <div className="relative w-full sm:w-auto shrink-0">
              <select
                id="regionFilter"
                value={filters.region}
                onChange={(e) => onFilterChange({ ...filters, region: e.target.value })}
                className="appearance-none w-full sm:w-auto max-w-full min-h-[44px] md:min-h-0 text-xs sm:text-sm py-2 pl-3.5 pr-10 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition-colors"
              >
                <option value="">Все регионы</option>
                {regions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Departure Airport Filter */}
            {airports.length > 0 && (
              <div className="relative w-full sm:w-auto shrink-0">
                <select
                  id="airportFilter"
                  value={filters.airport || ""}
                  onChange={(e) => onFilterChange({ ...filters, airport: e.target.value })}
                  className="appearance-none w-full sm:w-auto max-w-full min-h-[44px] md:min-h-0 text-xs sm:text-sm py-2 pl-3.5 pr-9 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition-colors"
                >
                  <option value="">Все вылеты</option>
                  {airports.map((a) => (
                    <option key={a} value={a}>
                      ✈️ {a}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            {/* Quick Infrastructure Toggles */}
            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, firstLineOnly: !filters.firstLineOnly })}
              className={`min-h-[44px] md:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold transition-colors border cursor-pointer flex items-center justify-center ${
                filters.firstLineOnly
                  ? "bg-sky-100 text-sky-900 border-sky-300 font-bold"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
              }`}
              title="Только 1-я линия у моря"
            >
              🏖️ 1-я линия
            </button>

            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, hasAquapark: !filters.hasAquapark })}
              className={`min-h-[44px] md:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold transition-colors border cursor-pointer flex items-center justify-center ${
                filters.hasAquapark
                  ? "bg-cyan-100 text-cyan-900 border-cyan-300 font-bold"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
              }`}
              title="Только отели с аквапарком / горками"
            >
              🎢 Аквапарк
            </button>

            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, hasHeatedPools: !filters.hasHeatedPools })}
              className={`min-h-[44px] md:min-h-0 px-3 py-2 rounded-xl text-xs font-semibold transition-colors border cursor-pointer flex items-center justify-center ${
                filters.hasHeatedPools
                  ? "bg-amber-100 text-amber-900 border-amber-300 font-bold"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
              }`}
              title="Только с подогреваемым бассейном"
            >
              🔥 Подогрев
            </button>

            {/* Favorites button */}
            <button
              type="button"
              id="watchlistToggle"
              onClick={() => onFilterChange({ ...filters, onlyFavorites: !filters.onlyFavorites })}
              className={`min-h-[44px] md:min-h-0 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors border cursor-pointer ${
                filters.onlyFavorites
                  ? "bg-amber-100 text-amber-900 border-amber-300 font-bold"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
              }`}
            >
              <Star className={`w-4 h-4 ${filters.onlyFavorites ? "fill-amber-500 text-amber-500" : "text-amber-500"}`} />
              <span>Избранные</span>
            </button>

            {/* Clear Filters Button */}
            <button
              type="button"
              id="clearFilters"
              onClick={onClear}
              className="min-h-[44px] md:min-h-0 w-full sm:w-auto px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
            >
              Очистить
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

