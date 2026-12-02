import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from "react";
import { SidebarNavigation } from "./components/SidebarNavigation";
import { HeroTerminal } from "./components/HeroTerminal";
import { AiMarketBriefing } from "./components/AiMarketBriefing";
import { Top10TimelineChart } from "./components/Top10TimelineChart";
import { UniversalTableFilters, FilterState } from "./components/UniversalTableFilters";
import { HotelTableView } from "./components/HotelTableView";
import { HotelCard } from "./components/HotelCard";
import { SearchHeader } from "./components/SearchHeader";
import { LoadingSpinner } from "./components/common/LoadingSpinner";

const AnalyticsFold = lazy(() =>
  import("./components/AnalyticsFold").then((m) => ({ default: m.AnalyticsFold }))
);
const HotelPassportDrawer = lazy(() =>
  import("./components/HotelPassportDrawer").then((m) => ({ default: m.HotelPassportDrawer }))
);
const WatchlistDrawer = lazy(() =>
  import("./components/WatchlistDrawer").then((m) => ({ default: m.WatchlistDrawer }))
);
const UserSettingsModal = lazy(() =>
  import("./components/UserSettingsModal").then((m) => ({ default: m.UserSettingsModal }))
);
const MonitorAlertsModal = lazy(() =>
  import("./components/MonitorAlertsModal").then((m) => ({ default: m.MonitorAlertsModal }))
);
const GermanArbitrageView = lazy(() =>
  import("./components/GermanArbitrageView").then((m) => ({ default: m.GermanArbitrageView }))
);
const AuthModal = lazy(() =>
  import("./components/AuthModal").then((m) => ({ default: m.AuthModal }))
);
const CreateMonitorModal = lazy(() =>
  import("./components/CreateMonitorModal").then((m) => ({ default: m.CreateMonitorModal }))
);
const UserMonitorsView = lazy(() =>
  import("./components/UserMonitorsView").then((m) => ({ default: m.UserMonitorsView }))
);
const FilterMonitorsView = lazy(() =>
  import("./components/FilterMonitorsView").then((m) => ({ default: m.FilterMonitorsView }))
);
import { resolveFlyTargetUrl } from "./utils/flyUrl";
import {
  SearchRequest,
  SearchHotelItem,
  WatchlistItem,
  PriceDropItem,
  AirportStat,
  HotelCatalogCard,
  FilterType,
  UserProfile,
  UserMonitor,
} from "./types";
import {
  searchTours,
  getWatchlist,
  addToWatchlist,
  deleteWatchlistItem,
  updateWatchlistItem,
  getTopPriceDrops,
  getAirportComparison,
  getFilterHotelsCatalog,
  getArbitrageDeals,
  getStoredUser,
  getStoredToken,
  fetchCurrentUser,
  logoutUser,
  listUserMonitors,
  getAdminStatus,
  claimAdmin,
} from "./services/api";
import { Bell, Menu, Radio, Sparkles, User as UserIcon, LogOut, Plus, Crown, RefreshCw, Layers, ExternalLink, TrendingDown, Clock, ArrowLeft, Settings } from "lucide-react";

const CURRENT_USER_ID = "user_demo_01";

export { FILTER_PRESETS } from "./constants/presets";
import { FILTER_PRESETS } from "./constants/presets";

const INITIAL_FILTERS: FilterState = {
  search: "",
  priceMin: "",
  priceMax: "",
  selectedStars: [],
  stars: "",
  recommendation: "",
  tripAdvisor: "",
  change: "",
  region: "",
  airport: "",
  firstLineOnly: false,
  hasAquapark: false,
  hasHeatedPools: false,
  onlyFavorites: false,
};

function catalogCardToSearchItem(
  c: HotelCatalogCard,
  preset?: any,
  resolvedFilterType?: FilterType
): SearchHotelItem {
  const duration = c.cheapest_duration_nights || preset?.searchReq?.duration?.min_nights || 7;
  const nights = duration > 0 ? duration : 7;
  const adults = preset?.searchReq?.travelers?.adults ?? (preset?.searchReq?.filter_id?.includes("1p") ? 1 : 2);
  const children = preset?.searchReq?.travelers?.children ?? 0;
  const totalPax = Math.max(1, adults + children);

  const isLM =
    resolvedFilterType === "lastminute" ||
    Boolean(
      preset?.id?.toLowerCase().includes("lastminute") ||
      preset?.id?.toLowerCase().includes("0_4") ||
      c.badges?.some((b) => b.includes("Вылет") || b.includes("Сброс") || b.includes("Наценка"))
    );

  const verdict =
    c.hopper_verdict ||
    (c.deal_score >= 80
      ? "BUY NOW"
      : c.deal_score < 45
        ? "OVERPRICED"
        : "WAIT");

  return {
    hotel_id: c.hotel_id,
    hotel_name: c.display_name,
    stars: c.stars || 4,
    region: c.region || c.country,
    country: c.country,
    main_image_url: c.main_image_url,
    ta_rating: c.ta_rating ?? undefined,
    ta_reviews: c.ta_reviews,
    beach_line: c.beach_line,
    beach_type: c.beach_type,
    has_aquapark: c.has_aquapark,
    has_heated_pools: c.has_heated_pools,
    specs: {
      beach_line: c.beach_line,
      beach_type: c.beach_type,
      has_aquapark: c.has_aquapark,
      has_heated_pools: c.has_heated_pools,
    },
    current_offer: {
      cohort_hash: c.cohort_hash || `${c.hotel_id}_${c.cheapest_checkin_date || "date"}_${nights}`,
      total_price_pln: c.current_min_price,
      price_per_night_pax: Math.round(c.current_min_price / nights / totalPax),
      departure_date: c.cheapest_checkin_date || "",
      duration_nights: nights,
      airport: c.cheapest_airport_code || "WAW",
      board_basis: c.board_basis || "All Inclusive",
      booking_url: c.cheapest_offer_url,
      adults: adults,
      children: children,
    },
    intelligence: {
      deal_score: c.deal_score,
      deal_badge:
        c.badges && c.badges.length > 0
          ? c.badges[0]
          : c.deal_score >= 80
            ? (isLM ? "🔥 Сброс" : "🔥 Hot")
            : "✅ Good",
      hopper_verdict: verdict,
      hopper_confidence: c.deal_confidence === "High" ? 0.9 : 0.7,
      action_label: c.action_label || undefined,
      recommendation:
        c.recommendation ||
        (c.badges && c.badges.length > 0
          ? c.badges.join(" • ")
          : isLM
            ? "Стандартный тариф без выраженного сброса"
            : "Стандартный рыночный уровень цен"),
      drop_48h_pct: c.change_48h_pct !== undefined ? c.change_48h_pct : c.change_24h_pct,
      change_30d_pct: c.change_30d_pct ?? null,
      delta_vs_typical_pct: c.delta_vs_typical_pct,
      historic_min_pln: c.historical_min_price,
      typical_median_pln: c.typical_median_price,
      upcoming_std_price: c.upcoming_std_price ?? null,
      upcoming_std_date: c.upcoming_std_date ?? null,
      upcoming_std_airport: c.upcoming_std_airport ?? null,
      spread_vs_std_pln: c.spread_vs_std_pln ?? null,
      spread_vs_std_pct: c.spread_vs_std_pct ?? null,
      filter_type: resolvedFilterType,
    },
    history_sparkline: [],
  };
}

function formatRelativeTime(dateInput?: string | Date | null): string {
  if (!dateInput) return "только что";
  let d: Date;
  if (typeof dateInput === "string") {
    let s = dateInput.trim().replace(" ", "T");
    if (!s.endsWith("Z") && !s.includes("+") && !s.slice(10).includes("-")) {
      s += "Z";
    }
    d = new Date(s);
  } else {
    d = dateInput;
  }
  const now = Date.now();
  const diffMs = now - d.getTime();
  if (isNaN(diffMs) || diffMs < 45 * 1000) return "только что";
  const diffMins = Math.floor(diffMs / (60 * 1000));
  if (diffMins < 60) return `${diffMins} мин. назад`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} ч. назад`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "вчера";
  if (diffDays < 7) return `${diffDays} дн. назад`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

export const App: React.FC = () => {
  const pendingHashFilterRef = useRef<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"filter" | "search" | "arbitrage" | "my_monitors" | "admin_radars">("filter");
  const [activeFilterId, setActiveFilterId] = useState<string>("turkey_7_10");
  const [filterType, setFilterType] = useState<FilterType>("rolling");
  const [viewMode, setViewMode] = useState<"cards" | "table" | "arbitrage">("table");

  // Auth & Multi-tenant State
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => getStoredUser());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<{ has_admin: boolean; admin_email?: string | null }>({ has_admin: true });
  const [isCreateMonitorOpen, setIsCreateMonitorOpen] = useState(false);
  const [userMonitors, setUserMonitors] = useState<UserMonitor[]>([]);
  const userMonitorsRef = useRef<UserMonitor[]>([]);
  userMonitorsRef.current = userMonitors;
  const [activeUserMonitor, setActiveUserMonitor] = useState<UserMonitor | null>(null);
  const activeUserMonitorRef = useRef<UserMonitor | null>(null);
  activeUserMonitorRef.current = activeUserMonitor;
  const [isLoadingMonitors, setIsLoadingMonitors] = useState(false);

  // Monitor-level Alert Settings Modal
  const [isMonitorAlertsOpen, setIsMonitorAlertsOpen] = useState(false);
  const [activeAlertMonitor, setActiveAlertMonitor] = useState<{ id: string; title: string } | null>(null);

  const isAdmin = currentUser?.role === "ADMIN";

  // Auto-refresh profile on app launch to sync role updates from server
  useEffect(() => {
    if (getStoredToken()) {
      fetchCurrentUser()
        .then((u) => {
          setCurrentUser(u);
        })
        .catch(() => { });
    }
  }, []);

  useEffect(() => {
    getAdminStatus().then((st) => setAdminStatus(st)).catch(() => { });
  }, [currentUser]);

  const handleClaimAdmin = async () => {
    try {
      const updated = await claimAdmin();
      setCurrentUser(updated);
      setAdminStatus({ has_admin: true, admin_email: updated.email });
      alert("👑 Поздравляем! Ваш аккаунт успешно назначен Администратором системы. Канонические радары теперь доступны вам.");
    } catch (err: any) {
      try {
        const u = await fetchCurrentUser();
        if (u.role === "ADMIN") {
          setCurrentUser(u);
          setAdminStatus({ has_admin: true, admin_email: u.email });
          alert("👑 Статус Администратора подтверждён! Все радары разблокированы.");
          return;
        }
      } catch { }
      alert(err.message || "Ошибка назначения администратора");
    }
  };

  const loadUserMonitors = useCallback(async () => {
    if (!currentUser) {
      setUserMonitors([]);
      return;
    }
    setIsLoadingMonitors(true);
    try {
      const list = await listUserMonitors();
      setUserMonitors(list);
    } catch (err) {
      console.warn("Could not load user monitors:", err);
    } finally {
      setIsLoadingMonitors(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadUserMonitors();
  }, [loadUserMonitors]);

  const [results, setResults] = useState<SearchHotelItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [totalFound, setTotalFound] = useState<number>(0);
  const [searchPage, setSearchPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [lastSearchReq, setLastSearchReq] = useState<SearchRequest | null>(null);
  const [activeHotelPassport, setActiveHotelPassport] = useState<string | null>(null);

  const [watchlistItems, setWatchlistItems] = useState<WatchlistItem[]>([]);
  const [isWatchlistOpen, setIsWatchlistOpen] = useState(false);
  const [isUserSettingsOpen, setIsUserSettingsOpen] = useState(false);

  const [topDrops, setTopDrops] = useState<PriceDropItem[]>([]);
  const [airportStats, setAirportStats] = useState<AirportStat[]>([]);
  const [arbitrageCount, setArbitrageCount] = useState<number>(0);
  const [dashboardLastUpdated, setDashboardLastUpdated] = useState<string | null>(null);
  const [ticker, setTicker] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setTicker((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const effectiveLastUpdated = useMemo(() => {
    if (activeUserMonitor) {
      return (
        dashboardLastUpdated ||
        activeUserMonitor.last_checked_at ||
        activeUserMonitor.created_at ||
        null
      );
    }
    return dashboardLastUpdated;
  }, [activeUserMonitor, dashboardLastUpdated]);

  // Filter state
  const [tableFilters, setTableFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [sortField, setSortField] = useState("price");
  const [sortAsc, setSortAsc] = useState(true);

  // Current active preset config
  const currentPreset = FILTER_PRESETS[activeFilterId] || FILTER_PRESETS["turkey_7_10_days"];

  // Navigation tab switcher synced with URL hash (#/search, #/radar/:id, #/arbitrage, #/monitors, #/admin-radars)
  const navigateToTab = (tab: "filter" | "search" | "arbitrage" | "my_monitors" | "admin_radars", filterId?: string) => {
    setActiveTab(tab);
    if (tab === "search") {
      setActiveUserMonitor(null);
      window.location.hash = "#/search";
      if (viewMode === "arbitrage") {
        setViewMode("table");
      }
    } else if (tab === "arbitrage") {
      setActiveUserMonitor(null);
      window.location.hash = "#/arbitrage";
      setViewMode("arbitrage");
    } else if (tab === "my_monitors") {
      setActiveUserMonitor(null);
      window.location.hash = "#/monitors";
    } else if (tab === "admin_radars") {
      setActiveUserMonitor(null);
      window.location.hash = "#/admin-radars";
    } else {
      const target = filterId || activeFilterId;
      window.location.hash = `#/radar/${target}`;
    }
  };

  // URL Hash Sync for standalone pages on mount & back/forward navigation
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash.includes("search")) {
        setActiveUserMonitor(null);
        setActiveTab("search");
        if (viewMode === "arbitrage") {
          setViewMode("table");
        }
      } else if (hash.includes("arbitrage")) {
        setActiveUserMonitor(null);
        setActiveTab("filter");
        setViewMode("arbitrage");
      } else if (hash.includes("admin-radars")) {
        if (!isAdmin) {
          window.location.hash = "#/search";
          setActiveTab("search");
          return;
        }
        setActiveUserMonitor(null);
        setActiveTab("admin_radars");
      } else if (hash.includes("monitors")) {
        setActiveUserMonitor(null);
        setActiveTab("my_monitors");
      } else if (hash.startsWith("#/monitor/")) {
        const monitorId = hash.replace("#/monitor/", "").split("?")[0];
        if (activeUserMonitorRef.current?.id.toLowerCase() === monitorId.toLowerCase()) {
          setActiveTab("filter");
          return;
        }
        const currentList = userMonitorsRef.current;
        const found = currentList.find((m) => m.id.toLowerCase() === monitorId.toLowerCase());
        if (found) {
          handleOpenMonitorDashboard(found);
        } else if (currentList.length > 0) {
          setActiveTab("my_monitors");
        }
      } else if (hash.startsWith("#/radar/") || hash.startsWith("#/filter/")) {
        // Canonical radars are strictly reserved for the Administrator
        if (!isAdmin) {
          window.location.hash = "#/search";
          setActiveTab("search");
          return;
        }
        const rawId = hash.replace("#/radar/", "").replace("#/filter/", "").split("?")[0];
        if (rawId && FILTER_PRESETS[rawId]) {
          if (pendingHashFilterRef.current === rawId) {
            pendingHashFilterRef.current = null;
          } else {
            setActiveFilterId(rawId);
            loadFilterResults(rawId);
          }
        }
        setActiveTab("filter");
      } else {
        if (!isAdmin) {
          setActiveTab("search");
        }
      }

      // Check for hotel deep link in hash or query: e.g. #/hotel/uni-sharm-aqua-hotel or ?hotel=...
      const hotelMatch = window.location.hash.match(/[?&#]hotel=([^&]+)/i) || window.location.hash.match(/^#\/hotel\/([a-zA-Z0-9_\-]+)/i);
      if (hotelMatch && hotelMatch[1]) {
        setActiveHotelPassport(decodeURIComponent(hotelMatch[1]));
      }
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [isAdmin]);

  useEffect(() => {
    const hash = window.location.hash.toLowerCase();
    if (hash.startsWith("#/monitor/") && userMonitors.length > 0) {
      const monitorId = hash.replace("#/monitor/", "").split("?")[0];
      if (!activeUserMonitor || activeUserMonitor.id.toLowerCase() !== monitorId.toLowerCase()) {
        const found = userMonitors.find((m) => m.id.toLowerCase() === monitorId.toLowerCase());
        if (found) {
          handleOpenMonitorDashboard(found);
        }
      }
    }
  }, [userMonitors, activeUserMonitor]);

  useEffect(() => {
    // 1. Critical path: Admin loads default radar; regular users and guests land on interactive search
    const hash = window.location.hash;
    if (isAdmin) {
      const hasExplicitFilter = hash.startsWith("#/radar/") || hash.startsWith("#/filter/") || hash.startsWith("#/monitor/");
      if (!hasExplicitFilter && !hash.startsWith("#/search") && !hash.startsWith("#/monitors")) {
        loadFilterResults("turkey_7_10");
      }
    } else {
      const hasExplicitView =
        hash.includes("radar") ||
        hash.includes("filter") ||
        hash.includes("arbitrage") ||
        hash.includes("monitors") ||
        hash.includes("monitor");
      if (!hasExplicitView) {
        setActiveTab("search");
        if (!hash.includes("search")) {
          window.location.hash = "#/search";
        }
      } else if (hash.startsWith("#/radar/") || hash.startsWith("#/filter/")) {
        const filterIdFromHash = hash.replace("#/radar/", "").replace("#/filter/", "").split("?")[0];
        if (filterIdFromHash) {
          setActiveTab("filter");
          setActiveFilterId(filterIdFromHash);
          loadFilterResults(filterIdFromHash);
        }
      }
    }

    // 3. Background analytics (non-blocking for main table)
    getTopPriceDrops(10)
      .then((drops) => setTopDrops(drops))
      .catch((err) => console.warn("Top drops fetch failed:", err));

    getAirportComparison("turkey")
      .then((stats) => setAirportStats(stats))
      .catch((err) => console.warn("Airport stats fetch failed:", err));
  }, []);

  // Synchronize watchlist whenever currentUser changes or on initial mount
  useEffect(() => {
    const activeId = currentUser?.telegram_chat_id || currentUser?.id || CURRENT_USER_ID;
    getWatchlist(activeId)
      .then((data) => setWatchlistItems(data.items || []))
      .catch((err) => console.warn("Watchlist fetch failed:", err));
  }, [currentUser]);

  const dashboardArbitrageScope = useMemo(() => {
    if (activeUserMonitor) {
      const dest = (activeUserMonitor.filter_params?.destination || "").toLowerCase();
      let country: string | undefined = undefined;
      if (dest.includes("egypt")) country = "Египет";
      else if (dest.includes("turkey")) country = "Турция";
      else if (dest.includes("greece")) country = "Греция";
      else if (dest.includes("cyprus")) country = "Кипр";
      else if (dest.includes("spain")) country = "Испания";

      return {
        filterId: `monitor_${activeUserMonitor.id}`,
        country: country,
        title: activeUserMonitor.title,
      };
    }
    const preset = FILTER_PRESETS[activeFilterId];
    const country =
      preset?.destination === "turkey"
        ? "Турция"
        : preset?.destination === "egypt"
          ? "Египет"
          : preset?.destination === "greece"
            ? "Греция"
            : preset?.destination === "cyprus"
              ? "Кипр"
              : undefined;

    return {
      filterId: activeFilterId,
      country: country,
      title: preset?.title,
    };
  }, [activeUserMonitor, activeFilterId]);

  useEffect(() => {
    if (activeTab !== "filter") {
      setArbitrageCount(0);
      return;
    }

    const { filterId, country } = dashboardArbitrageScope;

    getArbitrageDeals(300, filterId, country)
      .then((deals) => setArbitrageCount(deals.length))
      .catch((err) => {
        console.warn("Arbitrage count fetch failed:", err);
        setArbitrageCount(0);
      });
  }, [activeTab, dashboardArbitrageScope]);

  const filterRequestIdRef = useRef<number>(0);

  const buildEffectiveSearchReq = (preset: any): SearchRequest => {
    const baseReq: SearchRequest = {
      ...preset.searchReq,
      ...(preset.searchReq?.price_max_pln == null && preset.displayPriceCeiling
        ? { price_max_pln: preset.displayPriceCeiling }
        : {}),
    };
    if (!preset?.isRolling) return baseReq;
    const now = new Date();
    const offset = preset.rollingOffsetDays ?? 0;
    const win = preset.rollingWindowDays ?? 20;
    const dMin = new Date(now.getTime() + offset * 86400000).toISOString().slice(0, 10);
    const dMax = new Date(now.getTime() + (offset + win) * 86400000).toISOString().slice(0, 10);
    return {
      ...baseReq,
      dates: { start_date_min: dMin, start_date_max: dMax },
    };
  };

  const loadFilterResults = async (filterId: string) => {
    const reqId = ++filterRequestIdRef.current;
    setIsLoading(true);
    setResults([]);
    try {
      const preset = FILTER_PRESETS[filterId] || FILTER_PRESETS["turkey_7_10_days"];
      const effReq = buildEffectiveSearchReq(preset);
      setLastSearchReq(effReq);
      const catResp = await getFilterHotelsCatalog(filterId, {
        maxPrice: 0, // Retrieve full catalog from backend; client controls comfortable ceiling and full view
      });
      if (filterRequestIdRef.current !== reqId) return;

      if (catResp.last_updated_at) {
        setDashboardLastUpdated(catResp.last_updated_at);
      } else if (catResp.hotels && catResp.hotels.length > 0 && catResp.hotels[0].last_updated) {
        setDashboardLastUpdated(catResp.hotels[0].last_updated);
      }
      const fType: FilterType =
        catResp.filter_type ||
        (filterId.includes("lastminute") || filterId.includes("0_4")
          ? "lastminute"
          : filterId.startsWith("eb_")
            ? "early_booking"
            : "rolling");
      setFilterType(fType);
      if (catResp.hotels && catResp.hotels.length > 0) {
        setResults(catResp.hotels.map((h) => catalogCardToSearchItem(h, preset, fType)));
        // Monitored dashboards load the full DB catalog up to priceTo; no live Fly.pl pagination needed
        setSearchPage(1);
        setTotalFound(catResp.hotels.length);
        setHasMore(false);
        return;
      }
      const resp = await searchTours(effReq);
      if (filterRequestIdRef.current !== reqId) return;
      setDashboardLastUpdated(new Date().toISOString());
      setResults(resp.results);
      setTotalFound(resp.total_found || resp.results.length);
      setSearchPage(resp.page || 1);
      setHasMore(Boolean(resp.has_more));
    } catch (err: any) {
      if (filterRequestIdRef.current !== reqId) return;
      console.warn("Catalog fetch failed, falling back to search:", err);
      try {
        const preset = FILTER_PRESETS[filterId] || FILTER_PRESETS["turkey_7_10_days"];
        const effReq = buildEffectiveSearchReq(preset);
        setLastSearchReq(effReq);
        const resp = await searchTours(effReq);
        if (filterRequestIdRef.current !== reqId) return;
        setDashboardLastUpdated(new Date().toISOString());
        setResults(resp.results);
        setTotalFound(resp.total_found || resp.results.length);
        setSearchPage(resp.page || 1);
        setHasMore(Boolean(resp.has_more));
      } catch (e) {
        console.error("Filter search error:", e);
      }
    } finally {
      if (filterRequestIdRef.current === reqId) {
        setIsLoading(false);
      }
    }
  };

  const handleSelectFilter = (filterId: string) => {
    setActiveUserMonitor(null);
    setActiveFilterId(filterId);
    setActiveTab("filter");
    setDashboardLastUpdated(null);
    setTableFilters(INITIAL_FILTERS);
    loadFilterResults(filterId);
    pendingHashFilterRef.current = filterId;
    window.location.hash = `#/radar/${filterId}`;
    setIsSidebarOpen(false);
  };

  const handleOpenMonitorDashboard = (monitor: UserMonitor) => {
    setActiveUserMonitor(monitor);
    setActiveTab("filter");
    setTableFilters(INITIAL_FILTERS);
    setDashboardLastUpdated(monitor.last_checked_at || monitor.created_at || null);
    window.location.hash = `#/monitor/${monitor.id}`;
    if (monitor.filter_params) {
      handleSearch({
        ...(monitor.filter_params as unknown as SearchRequest),
        filter_id: `monitor_${monitor.id}`,
      });
    }
    setIsSidebarOpen(false);
  };

  const handleSearch = async (req: SearchRequest) => {
    setIsLoading(true);
    setLastSearchReq(req);
    try {
      const resp = await searchTours(req);
      setDashboardLastUpdated(new Date().toISOString());
      setResults(resp.results);
      setTotalFound(resp.total_found || resp.results.length);
      setSearchPage(resp.page || 1);
      setHasMore(Boolean(resp.has_more));
    } catch (err: any) {
      alert("Ошибка поиска: " + (err.message || "Не удалось выполнить запрос"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!lastSearchReq || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const nextPage = searchPage + 1;
      const resp = await searchTours({
        ...lastSearchReq,
        page: nextPage,
        force_live_refresh: true,
      });

      // Merge and deduplicate by hotel_id
      setResults((prev) => {
        const existingIds = new Set(prev.map((h) => h.hotel_id));
        const newItems = resp.results.filter((item) => !existingIds.has(item.hotel_id));
        return [...prev, ...newItems];
      });

      setSearchPage(nextPage);
      setHasMore(Boolean(resp.has_more));
      if (resp.total_found) {
        setTotalFound(resp.total_found);
      }
    } catch (err: any) {
      console.warn("Failed to load more offers:", err);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleToggleWatchlist = async (hotel: SearchHotelItem) => {
    if (!currentUser) {
      setAuthModalReason("🔒 Чтобы сохранить отель в избранное и отслеживать изменение цен, войдите или зарегистрируйтесь.");
      setIsAuthModalOpen(true);
      return;
    }

    const cohortHash = hotel.current_offer.cohort_hash;
    const isAlreadyWatched = watchlistItems.some(
      (w) => w.cohort_hash === cohortHash
    );

    if (isAlreadyWatched) {
      const item = watchlistItems.find(
        (w) => w.cohort_hash === cohortHash
      );
      // Optimistic instant remove (<1ms)
      setWatchlistItems((prev) => prev.filter((w) => w.cohort_hash !== cohortHash));
      if (item && item.watch_id && !item.watch_id.startsWith("temp-")) {
        try {
          await deleteWatchlistItem(item.watch_id);
        } catch (e) {
          console.warn("Failed to delete watchlist item on server:", e);
        }
      }
    } else {
      // Optimistic instant add (<1ms) with sensible 5% drop target
      const tempId = `temp-${Date.now()}`;
      const defaultTarget = Math.round(hotel.current_offer.total_price_pln * 0.95);
      const activeChatId = currentUser?.telegram_chat_id || currentUser?.id || CURRENT_USER_ID;
      const optimisticItem: WatchlistItem = {
        watch_id: tempId,
        user_chat_id: activeChatId,
        cohort_hash: cohortHash,
        hotel_id: hotel.hotel_id,
        hotel_name: hotel.hotel_name,
        country: hotel.country,
        departure_date: hotel.current_offer.departure_date,
        duration_nights: hotel.current_offer.duration_nights,
        airport: hotel.current_offer.airport,
        target_price_pln: defaultTarget,
        latest_price_pln: hotel.current_offer.total_price_pln,
        deal_score: hotel.intelligence?.deal_score || 50,
        deal_badge: hotel.intelligence?.deal_badge || "",
        hopper_verdict: hotel.intelligence?.hopper_verdict || "STABLE",
        target_reached: false,
        created_at: new Date().toISOString(),
      };

      setWatchlistItems((prev) => [optimisticItem, ...prev]);

      try {
        const savedItem = await addToWatchlist({
          cohort_hash: cohortHash,
          user_chat_id: activeChatId,
          target_price_pln: defaultTarget,
          notify_any_drop: true,
        });
        if (savedItem && savedItem.watch_id) {
          setWatchlistItems((prev) =>
            prev.map((w) => (w.watch_id === tempId ? { ...savedItem, hotel_name: hotel.hotel_name } : w))
          );
        }
      } catch (err) {
        console.warn("Failed to persist watchlist item to server:", err);
      }
    }
  };

  const handleToggleArbitrageWatchlist = async (deal: any) => {
    const syntheticCohortHash = `arb_${deal.hotel_id}_${deal.checkin_date}_${deal.duration_nights}`;
    const syntheticHotel: SearchHotelItem = {
      hotel_id: deal.hotel_id,
      hotel_name: deal.hotel_name,
      country: deal.country,
      stars: deal.stars,
      main_image_url: deal.main_image_url || "",
      history_sparkline: [],
      current_offer: {
        cohort_hash: syntheticCohortHash,
        total_price_pln: deal.polish_price_pln,
        price_pln: deal.polish_price_pln,
        departure_date: deal.checkin_date,
        checkin_date: deal.checkin_date,
        duration_nights: deal.duration_nights,
        airport: deal.polish_airport,
        departure_city: deal.polish_airport,
        operator: deal.polish_operator,
        booking_url: deal.polish_booking_url || deal.berlin_booking_url,
        flight_included: true,
        room_type: "Standard",
        board_basis: "All Inclusive",
      } as any,
      intelligence: {
        deal_score: 95,
        deal_badge: "HOT_DEAL",
        badge_color: "emerald",
        explanation: deal.verdict,
        confidence: "High",
      } as any,
    };
    await handleToggleWatchlist(syntheticHotel);
  };

  const handleDeleteWatchlist = async (watchId: string) => {
    setWatchlistItems((prev) => prev.filter((w) => w.watch_id !== watchId));
    if (!watchId.startsWith("temp-")) {
      await deleteWatchlistItem(watchId).catch((e) => console.warn("Failed to delete:", e));
    }
  };

  const handleUpdateWatchlistItem = async (watchId: string, updates: Partial<WatchlistItem>) => {
    // Optimistic local update
    setWatchlistItems((prev) =>
      prev.map((item) => (item.watch_id === watchId ? { ...item, ...updates } : item))
    );
    if (watchId.startsWith("temp-")) {
      return;
    }
    try {
      const updated = await updateWatchlistItem(watchId, updates);
      setWatchlistItems((prev) =>
        prev.map((item) => (item.watch_id === watchId ? { ...item, ...updated } : item))
      );
    } catch (err) {
      console.error("Failed to update watchlist item:", err);
    }
  };

  const watchedCohortHashes = useMemo(
    () => new Set(watchlistItems.map((w) => w.cohort_hash)),
    [watchlistItems]
  );

  const isCurrentLastMinute = useMemo(() => {
    if (activeTab !== "filter") return false;
    return Boolean(
      activeFilterId?.toLowerCase().includes("lastminute") ||
      activeFilterId?.toLowerCase().includes("0_4") ||
      activeUserMonitor?.title?.toLowerCase().includes("горящ") ||
      activeUserMonitor?.filter_params?.filter_id?.toLowerCase().includes("lastminute") ||
      activeUserMonitor?.filter_params?.filter_id?.toLowerCase().includes("0_4")
    );
  }, [activeTab, activeFilterId, activeUserMonitor]);

  const effectiveTableFilterType: FilterType = useMemo(() => {
    if (activeTab === "filter") return filterType;
    return "rolling";
  }, [activeTab, filterType]);

  // Available regions & airports lists
  const availableRegions = useMemo(() => {
    const s = new Set<string>();
    results.forEach((h) => {
      if (h.region) s.add(h.region);
    });
    return Array.from(s).sort();
  }, [results]);

  const availableAirports = useMemo(() => {
    const s = new Set<string>();
    results.forEach((h) => {
      if (h.current_offer?.airport) s.add(h.current_offer.airport);
    });
    return Array.from(s).sort();
  }, [results]);

  // Filtered & Sorted Hotels
  const filteredHotels = useMemo(() => {
    let res = results.filter((h) => {
      // Search (matches hotel name, region, departure date YYYY-MM-DD, or airport)
      if (tableFilters.search) {
        const q = tableFilters.search.toLowerCase().trim();
        const match =
          h.hotel_name.toLowerCase().includes(q) ||
          (h.region && h.region.toLowerCase().includes(q)) ||
          (h.current_offer?.departure_date && h.current_offer.departure_date.toLowerCase().includes(q)) ||
          (h.current_offer?.airport && h.current_offer.airport.toLowerCase().includes(q));
        if (!match) return false;
      }

      // Price filter (Min / Max)
      const price = h.current_offer.total_price_pln;
      if (tableFilters.priceMin) {
        const minP = parseFloat(tableFilters.priceMin);
        if (!isNaN(minP) && price < minP) return false;
      }
      if (tableFilters.priceMax) {
        if (tableFilters.priceMax === "all" || tableFilters.priceMax === "0") {
          // Explicitly show all offers, completely bypassing any ceiling
        } else {
          const maxP = parseFloat(tableFilters.priceMax);
          if (!isNaN(maxP) && price > maxP) return false;
        }
      }

      // Stars rating filter (multi-select checkboxes or legacy single)
      if (tableFilters.selectedStars && tableFilters.selectedStars.length > 0 && tableFilters.selectedStars.length < 4) {
        const s = Math.round(Number(h.stars)) || 0;
        const starCat = s >= 5 ? 5 : s === 4 ? 4 : s === 3 ? 3 : 2;
        if (!tableFilters.selectedStars.includes(starCat)) return false;
      } else if (tableFilters.stars) {
        const s = Number(h.stars) || 0;
        if (tableFilters.stars === "5" && s !== 5) return false;
        if (tableFilters.stars === "4+" && s < 4) return false;
        if (tableFilters.stars === "4" && s !== 4) return false;
        if (tableFilters.stars === "3" && s !== 3) return false;
      }

      // Recommendation (matches UI option "buy" >= 80, "wait" 45..79, "expensive" < 45 or OVERPRICED)
      if (tableFilters.recommendation === "buy") {
        const isBuy = h.intelligence.deal_score >= 80 || h.intelligence.hopper_verdict === "BUY NOW";
        if (!isBuy) return false;
      }
      if (tableFilters.recommendation === "wait") {
        const isWait =
          h.intelligence.deal_score >= 45 &&
          h.intelligence.deal_score < 80 &&
          h.intelligence.hopper_verdict !== "OVERPRICED";
        if (!isWait) return false;
      }
      if (tableFilters.recommendation === "expensive") {
        const isExp = h.intelligence.deal_score < 45 || h.intelligence.hopper_verdict === "OVERPRICED";
        if (!isExp) return false;
      }

      // TripAdvisor
      if (tableFilters.tripAdvisor) {
        const minRating = parseFloat(tableFilters.tripAdvisor);
        if (!h.ta_rating || h.ta_rating < minRating) return false;
      }

      // Change
      if (tableFilters.change === "decrease") {
        const drop = h.intelligence.drop_48h_pct ?? 0;
        if (drop > -0.5) return false;
      }
      if (tableFilters.change === "increase") {
        const drop = h.intelligence.drop_48h_pct ?? 0;
        if (drop < 0.5) return false;
      }
      if (tableFilters.change === "stable") {
        const drop = Math.abs(h.intelligence.drop_48h_pct ?? 0);
        if (drop >= 0.5) return false;
      }

      // Region
      if (tableFilters.region && h.region !== tableFilters.region) {
        return false;
      }

      // Airport
      if (tableFilters.airport && h.current_offer?.airport !== tableFilters.airport) {
        return false;
      }

      // Infrastructure quick toggles
      if (tableFilters.firstLineOnly && (h.beach_line ?? h.specs?.beach_line ?? 2) !== 1) {
        return false;
      }
      if (
        tableFilters.hasAquapark &&
        !(h.has_aquapark || h.specs?.has_aquapark || h.hotel_name.toLowerCase().includes("aqua"))
      ) {
        return false;
      }
      if (tableFilters.hasHeatedPools && !(h.has_heated_pools || h.specs?.has_heated_pools)) {
        return false;
      }

      // Favorites
      if (tableFilters.onlyFavorites && !watchedCohortHashes.has(h.current_offer.cohort_hash)) {
        return false;
      }

      return true;
    });

    // Sort
    res.sort((a, b) => {
      let diff = 0;
      if (sortField === "price") {
        diff = a.current_offer.total_price_pln - b.current_offer.total_price_pln;
      } else if (sortField === "deal_score") {
        diff = a.intelligence.deal_score - b.intelligence.deal_score;
      } else if (sortField === "ta_rating") {
        diff = (a.ta_rating || 0) - (b.ta_rating || 0);
      } else if (sortField === "hotel") {
        diff = a.hotel_name.localeCompare(b.hotel_name);
      } else if (sortField === "delta48") {
        if (filterType === "lastminute") {
          const aDep = a.current_offer?.departure_date || "9999-99-99";
          const bDep = b.current_offer?.departure_date || "9999-99-99";
          diff = aDep.localeCompare(bDep);
        } else if (filterType === "early_booking") {
          const a30 = a.intelligence.change_30d_pct ?? a.intelligence.drop_48h_pct ?? 0;
          const b30 = b.intelligence.change_30d_pct ?? b.intelligence.drop_48h_pct ?? 0;
          diff = a30 - b30;
        } else {
          const a48 = a.intelligence.drop_48h_pct ?? 0;
          const b48 = b.intelligence.drop_48h_pct ?? 0;
          diff = a48 - b48;
        }
      } else if (sortField === "delta_avg") {
        const aAvg = a.intelligence.delta_vs_typical_pct ?? 0;
        const bAvg = b.intelligence.delta_vs_typical_pct ?? 0;
        diff = aAvg - bAvg;
      }
      return sortAsc ? diff : -diff;
    });

    return res;
  }, [results, tableFilters, sortField, sortAsc, watchedCohortHashes]);

  const handleSort = async (field: string) => {
    const nextAsc =
      sortField === field
        ? !sortAsc
        : field === "deal_score" || field === "ta_rating"
          ? false
          : true;
    setSortField(field);
    setSortAsc(nextAsc);

    // In interactive search mode only, query Fly.pl globally with order_by=priceDesc
    // so the user gets the actual most expensive hotels, not just the top of the current page.
    // Monitored filter dashboards already have the full DB catalog and sort client-side.
    if (field === "price" && !nextAsc && lastSearchReq && activeTab === "search") {
      const descReq: SearchRequest = {
        ...lastSearchReq,
        order_by: "priceDesc",
        page: 1,
        force_live_refresh: true,
      };
      setIsLoading(true);
      setLastSearchReq(descReq);
      try {
        const resp = await searchTours(descReq);
        if (resp.results && resp.results.length > 0) {
          setResults(resp.results);
          setTotalFound(resp.total_found || resp.results.length);
          setSearchPage(resp.page || 1);
          setHasMore(Boolean(resp.has_more));
        }
      } catch (err) {
        console.warn("Failed to fetch priceDesc offers from Fly.pl:", err);
      } finally {
        setIsLoading(false);
      }
    } else if (field === "price" && nextAsc && lastSearchReq?.order_by === "priceDesc") {
      if (activeTab === "filter" && !activeUserMonitor) {
        loadFilterResults(activeFilterId);
      } else if (lastSearchReq) {
        handleSearch({ ...lastSearchReq, order_by: "price", page: 1, force_live_refresh: true });
      }
    }
  };

  // Live KPI metrics
  const heroKpi = useMemo(() => {
    const lastUpdatedFormatted = formatRelativeTime(effectiveLastUpdated);
    if (!results.length) {
      return {
        minPricePln: 0,
        minPriceHotel: "—",
        minPriceDate: "",
        buyNowCount: 0,
        dropped48hCount: 0,
        dropped48hMaxPln: 0,
        dropped48hMaxPct: 0,
        dropped48hTopHotel: "",
        dropped48hPln: 0,
        lastUpdatedText: lastUpdatedFormatted,
      };
    }

    const minOffer = [...results].sort(
      (a, b) => a.current_offer.total_price_pln - b.current_offer.total_price_pln
    )[0];

    const buyNowHotels = results.filter((h) => h.intelligence.deal_score >= 80);

    // Filter hotels with noticeable price drops over last 48h (ignore <= 0.3% / tiny rounding noise)
    const droppedHotels = results
      .filter((h) => (h.intelligence.drop_48h_pct ?? 0) <= -0.5)
      .map((h) => {
        const pct = Math.min(95, Math.abs(h.intelligence.drop_48h_pct ?? 0));
        // pct = ((prev - curr) / prev) * 100 => (prev - curr) = curr * (pct / (100 - pct))
        const savingPln = Math.round(h.current_offer.total_price_pln * (pct / (100 - pct)));
        return {
          hotel: h,
          pct,
          savingPln,
        };
      })
      .sort((a, b) => b.savingPln - a.savingPln);

    const topDrop = droppedHotels[0] || null;

    return {
      minPricePln: minOffer ? minOffer.current_offer.total_price_pln : 0,
      minPriceHotel: minOffer ? minOffer.hotel_name : "",
      minPriceDate: minOffer ? minOffer.current_offer.departure_date : "",
      buyNowCount: buyNowHotels.length,
      dropped48hCount: droppedHotels.length,
      dropped48hMaxPln: topDrop ? topDrop.savingPln : 0,
      dropped48hMaxPct: topDrop ? Math.round(topDrop.pct) : 0,
      dropped48hTopHotel: topDrop ? topDrop.hotel.hotel_name : "",
      dropped48hPln: topDrop ? topDrop.savingPln : 0,
      lastUpdatedText: lastUpdatedFormatted,
    };
  }, [results, effectiveLastUpdated, ticker]);

  const activeQuickFilter = useMemo<"buy_now" | "drops" | null>(() => {
    if (tableFilters.recommendation === "buy") return "buy_now";
    if (tableFilters.change === "decrease") return "drops";
    return null;
  }, [tableFilters.recommendation, tableFilters.change]);

  const handleQuickFilter = (type: "buy_now" | "drops") => {
    if (type === "buy_now") {
      setTableFilters((prev) => ({
        ...prev,
        recommendation: prev.recommendation === "buy" ? "" : "buy",
      }));
    } else if (type === "drops") {
      setTableFilters((prev) => ({
        ...prev,
        change: prev.change === "decrease" ? "" : "decrease",
      }));
    }
  };

  const dashboardTitle = useMemo(() => {
    if (activeUserMonitor) return activeUserMonitor.title;
    return currentPreset.title;
  }, [activeUserMonitor, currentPreset]);

  const dashboardCountryBadge = useMemo(() => {
    if (activeUserMonitor) {
      const dest = (activeUserMonitor.filter_params?.destination || "").toLowerCase();
      if (dest.includes("egypt")) return "🇪🇬 Египет";
      if (dest.includes("turkey")) return "🇹🇷 Турция";
      if (dest.includes("greece")) return "🇬🇷 Греция";
      if (dest.includes("cyprus")) return "🇨🇾 Кипр";
      if (dest.includes("spain")) return "🇪🇸 Испания";
      return "✈️ Персональный радар";
    }
    return currentPreset.countryBadge;
  }, [activeUserMonitor, currentPreset]);

  const dashboardTargetUrl = useMemo(() => {
    if (activeUserMonitor) {
      const rawUrl = activeUserMonitor.fly_source_url || "";
      const isRolling = Boolean(activeUserMonitor.filter_params?.dates?.is_rolling);
      return resolveFlyTargetUrl(rawUrl, isRolling);
    }
    return resolveFlyTargetUrl(
      currentPreset.targetUrl,
      currentPreset.isRolling,
      currentPreset.rollingOffsetDays,
      currentPreset.rollingWindowDays
    );
  }, [activeUserMonitor, currentPreset]);

  const dashboardChips = useMemo(() => {
    if (activeUserMonitor && activeUserMonitor.filter_params) {
      const p = activeUserMonitor.filter_params;
      const ap = p.airports?.length ? p.airports.join(", ") : "Все аэропорты Польши";
      const dates = p.dates?.start_date_min ? `${p.dates.start_date_min} — ${p.dates.start_date_max}` : "Гибкие даты";
      const party = p.travelers ? `${p.travelers.adults || 2} взр` + (p.travelers.children ? ` + ${p.travelers.children} реб` : "") : "2 взр";
      const hotelClass = `${p.stars_min || 4}★ – 5★ ${p.catering === "all_inclusive" ? "All Inclusive" : "С питанием"}`;
      const budget = activeUserMonitor.max_budget_pln ? `до ${activeUserMonitor.max_budget_pln.toLocaleString("ru-RU")} zł` : "Любой бюджет";
      return {
        airports: ap,
        dates: dates,
        party: party,
        hotelClass: hotelClass,
        budget: budget,
      };
    }
    return currentPreset.chips;
  }, [activeUserMonitor, currentPreset]);

  const dashboardDestination = useMemo(() => {
    if (activeUserMonitor) {
      return activeUserMonitor.filter_params?.destination || "egypt";
    }
    return currentPreset.destination;
  }, [activeUserMonitor, currentPreset]);

  const dashboardFilterIdForAnalytics = useMemo(() => {
    if (activeUserMonitor) {
      return `monitor_${activeUserMonitor.id}`;
    }
    return activeFilterId;
  }, [activeUserMonitor, activeFilterId]);

  const handleOpenMonitorAlerts = (monitorId?: string, title?: string) => {
    if (monitorId && title) {
      setActiveAlertMonitor({ id: monitorId, title });
    } else if (activeUserMonitor) {
      setActiveAlertMonitor({ id: activeUserMonitor.id, title: activeUserMonitor.title });
    } else {
      const curId = activeFilterId || "turkey_7_10";
      const curTitle = currentPreset?.title || dashboardTitle || "Мониторинг цен";
      setActiveAlertMonitor({ id: curId, title: curTitle });
    }
    setIsMonitorAlertsOpen(true);
  };


  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* V1 Collapsible Left Sidebar */}
      <SidebarNavigation
        isOpen={isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        activeFilterId={activeFilterId}
        onSelectFilter={handleSelectFilter}
        onOpenSearch={() => {
          navigateToTab("search");
          setIsSidebarOpen(false);
        }}
        onOpenArbitrage={() => {
          navigateToTab("arbitrage");
          setIsSidebarOpen(false);
        }}
        onOpenMonitors={() => {
          navigateToTab("my_monitors");
          setIsSidebarOpen(false);
        }}
        userMonitors={userMonitors}
        activeUserMonitorId={activeUserMonitor?.id}
        onSelectUserMonitor={handleOpenMonitorDashboard}
        activeTab={activeTab}
        currentUser={currentUser}
        isAdmin={isAdmin}
        onOpenAuth={() => {
          setAuthModalReason(null);
          setIsAuthModalOpen(true);
        }}
      />

      {/* Top Navbar */}
      <header className="bg-slate-900 text-white py-3 px-4 sm:px-6 border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-[1880px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              id="sidebarToggle"
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700"
              title="Открыть меню фильтров"
            >
              <Menu className="w-5 h-5" />
            </button>

            {activeTab === "search" ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 flex items-center justify-center font-extrabold text-white shadow-md shadow-blue-500/20 text-base">
                  🔍
                </div>
                <div>
                  <div className="text-sm font-black tracking-tight flex items-center gap-2">
                    <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-sky-300 bg-clip-text text-transparent">
                      TRAVEL SEARCH
                    </span>
                    <span className="text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      LIVE META ENGINE
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 flex items-center gap-2">
                    <span>Поиск туров по всем странам и датам</span>
                    <span className="text-slate-600">•</span>
                    <span className="text-slate-300">Neon DB (2.12M цен) + Fly.pl Live</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToTab("filter")}
                  className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 transition-all ml-2"
                  title="Вернуться к мониторингу 30 фильтров"
                >
                  <span>← К радару мониторинга</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center font-extrabold text-white shadow-md shadow-blue-500/20">
                  {activeUserMonitor ? "📡" : "✈️"}
                </div>
                <div>
                  <div className="text-sm font-black tracking-tight flex items-center gap-2">
                    <span>TRAVEL MONITOR</span>
                    <span className="text-[9px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded-full">
                      {activeUserMonitor ? "📡 МОЙ РАДАР" : "v2.0 DUAL-ENGINE"}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate max-w-sm sm:max-w-md">
                    {dashboardTitle}
                  </p>
                </div>
                {activeUserMonitor && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeUserMonitor?.filter_params) {
                        handleSearch({
                          ...(activeUserMonitor.filter_params as unknown as SearchRequest),
                          filter_id: `monitor_${activeUserMonitor.id}`,
                          force_live_refresh: true,
                        });
                      }
                    }}
                    className="ml-2 px-2.5 py-1 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold text-xs border border-sky-500/30 transition-colors flex items-center gap-1 cursor-pointer"
                    title="Обновить замер цен с Fly.pl"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
                    <span>Обновить ⚡</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1 bg-slate-800/90 p-1 rounded-2xl border border-slate-700">
              {isAdmin && (
                <button
                  type="button"
                  data-testid="admin-radar-nav-btn"
                  onClick={() => navigateToTab("admin_radars")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${activeTab === "admin_radars"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-amber-400 hover:text-white hover:bg-slate-700/50"
                    }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>👑 Радары админа</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => navigateToTab("search")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${activeTab === "search"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:text-white hover:bg-slate-700/50"
                  }`}
              >
                <span>🔍 Интерактивный поиск</span>
              </button>

              <button
                type="button"
                onClick={() => navigateToTab("my_monitors")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${activeTab === "my_monitors"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:text-white hover:bg-slate-700/50"
                  }`}
              >
                <span>📡 Мои мониторинги</span>
                {userMonitors.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-sky-500/30 text-sky-300 text-[10px] font-black">
                    {userMonitors.length}
                  </span>
                )}
              </button>
            </div>

            <button
              onClick={() => setIsWatchlistOpen(true)}
              className="relative inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white transition-all border border-slate-700"
            >
              <Bell className="w-4 h-4 text-amber-400 fill-current" />
              <span className="hidden sm:inline">Watchlist</span>
              {watchlistItems.length > 0 && (
                <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {watchlistItems.length}
                </span>
              )}
            </button>

            {/* Admin Onboarding CTA only for system owner if not yet admin or if no admin exists */}
            {currentUser && !isAdmin && (!adminStatus.has_admin || currentUser.email.toLowerCase() === "jancker2a@gmail.com") && (
              <button
                type="button"
                data-testid="claim-admin-btn"
                onClick={handleClaimAdmin}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-all cursor-pointer animate-pulse"
                title="Назначить свой аккаунт Администратором системы"
              >
                <Crown className="w-3.5 h-3.5 text-slate-950" />
                <span className="hidden sm:inline">👑 Назначить меня админом</span>
              </button>
            )}

            {/* User Profile / Auth Button */}
            {currentUser ? (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-700">
                <button
                  type="button"
                  data-testid="user-profile-btn"
                  onClick={() => setIsUserSettingsOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  title="Мой профиль и настройки Telegram"
                >
                  <UserIcon className="w-3.5 h-3.5 text-blue-400" />
                  <span className="max-w-[110px] truncate hidden sm:inline">
                    {currentUser.full_name || currentUser.email.split("@")[0]}
                  </span>
                  {isAdmin && (
                    <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded border border-amber-500/30 font-black">
                      👑
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="user-settings-btn"
                  onClick={() => setIsUserSettingsOpen(true)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
                  title="Настройки профиля и Telegram"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="logout-btn"
                  onClick={async () => {
                    await logoutUser();
                    setCurrentUser(null);
                    setUserMonitors([]);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border border-slate-700 transition-colors cursor-pointer"
                  title="Выйти из аккаунта"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="login-nav-btn"
                onClick={() => {
                  setAuthModalReason(null);
                  setIsAuthModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Войти</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-[1880px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex-1 w-full space-y-6">
        {/* If in My Monitors Tab */}
        {activeTab === "admin_radars" && isAdmin ? (
          <Suspense fallback={<LoadingSpinner variant="overlay" size="lg" label="Загрузка 24/7 радаров..." />}>
            <FilterMonitorsView
              onSelectMonitor={(m) => {
                handleSelectFilter(m.id);
              }}
            />
          </Suspense>
        ) : activeTab === "my_monitors" ? (
          <Suspense fallback={<LoadingSpinner variant="overlay" size="lg" label="Загрузка мониторингов..." />}>
            <UserMonitorsView
              currentUser={currentUser}
              monitors={userMonitors}
              isLoading={isLoadingMonitors}
              onRefresh={loadUserMonitors}
              onOpenCreateModal={() => {
                if (!currentUser) {
                  setAuthModalReason("🔒 Для создания персонального мониторинга цен и получения уведомлений необходимо войти или зарегистрироваться.");
                  setIsAuthModalOpen(true);
                  return;
                }
                setIsCreateMonitorOpen(true);
              }}
              onRequestAuth={() => {
                setAuthModalReason("🔒 Войдите или зарегистрируйтесь, чтобы создать свой мониторинг поиска или тура.");
                setIsAuthModalOpen(true);
              }}
              onOpenDashboard={handleOpenMonitorDashboard}
              onConfigureAlerts={(m) => handleOpenMonitorAlerts(m.id, m.title)}
            />
          </Suspense>
        ) : (
          <>
            {/* If in Search Tab */}
            {activeTab === "search" && (
              <div className="mb-4">
                <SearchHeader
                  onSearch={handleSearch}
                  isLoading={isLoading}
                  onSaveMonitor={() => {
                    if (!currentUser) {
                      setAuthModalReason("🔒 Для сохранения текущего поиска в персональный мониторинг цен необходимо войти или зарегистрироваться.");
                      setIsAuthModalOpen(true);
                      return;
                    }
                    setIsCreateMonitorOpen(true);
                  }}
                />
              </div>
            )}

            {/* Filter dashboard headers & folds: in BOTH canonical radars and user monitors */}
            {activeTab === "filter" && (
              <>
                {/* 1. Hero Terminal Banner with Metadata Chips & 4 White KPI Cards */}
                <HeroTerminal
                  title={dashboardTitle}
                  countryBadge={dashboardCountryBadge}
                  targetUrl={dashboardTargetUrl}
                  chips={dashboardChips}
                  kpi={heroKpi}
                  activeQuickFilter={activeQuickFilter}
                  onQuickFilter={handleQuickFilter}
                />

                {/* 2. Top Fold: 🧠 AI-анализ рынка и прогноз цен */}
                <AiMarketBriefing
                  filterId={dashboardFilterIdForAnalytics}
                  filterTitle={dashboardTitle}
                  buyNowCount={heroKpi.buyNowCount}
                  onOpenPassport={(hotelId) => setActiveHotelPassport(hotelId)}
                />

                {/* 3. Time Series Chart: 📉 Средняя цена ТОП-10 дешёвых предложений */}
                <Top10TimelineChart
                  filterId={dashboardFilterIdForAnalytics}
                  destination={dashboardDestination}
                />

                {/* 4. Second Fold: 📊 Расширенная аналитика и тренды рынка */}
                <Suspense fallback={null}>
                  <AnalyticsFold
                  hotels={results}
                  topDrops={topDrops}
                  airportStats={airportStats}
                  filterId={dashboardFilterIdForAnalytics}
                  filterType={filterType}
                  destination={dashboardDestination}
                  adults={
                    activeUserMonitor?.filter_params?.travelers?.adults ??
                    currentPreset?.searchReq?.travelers?.adults ??
                    (dashboardFilterIdForAnalytics?.includes("1p") ? 1 : 2)
                  }
                  childrenCount={
                    activeUserMonitor?.filter_params?.travelers?.children ??
                    currentPreset?.searchReq?.travelers?.children ??
                    0
                  }
                  onSelectHotel={(hotelId) => setActiveHotelPassport(hotelId)}
                  onFilterByDeparture={(depDate) => {
                    if (depDate) {
                      setTableFilters((prev) => ({
                        ...prev,
                        search: prev.search === depDate ? "" : depDate,
                      }));
                    }
                  }}
                />
                </Suspense>
              </>
            )}

            {/* 5. Universal Toolbar: Вид (Карточки / Таблица / Арбитраж) + Фильтры */}
            <UniversalTableFilters
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              filters={tableFilters}
              onFilterChange={setTableFilters}
              onClear={() => setTableFilters(INITIAL_FILTERS)}
              regions={availableRegions}
              airports={availableAirports}
              arbitrageCount={activeTab === "filter" ? arbitrageCount : 0}
              showArbitrageTab={activeTab === "filter"}
              onOpenMonitorAlerts={activeTab === "filter" ? () => handleOpenMonitorAlerts() : undefined}
              onSaveSearchAsMonitor={
                activeTab === "search"
                  ? () => {
                    if (!currentUser) {
                      setAuthModalReason(
                        "🔒 Для сохранения текущего поиска в персональный мониторинг цен необходимо войти или зарегистрироваться."
                      );
                      setIsAuthModalOpen(true);
                      return;
                    }
                    setIsCreateMonitorOpen(true);
                  }
                  : undefined
              }
            />

            {/* 6. Mode Switch Views */}
            {viewMode === "arbitrage" ? (
              <Suspense fallback={<LoadingSpinner variant="overlay" size="lg" label="Загрузка DE-арбитража..." />}>
                <GermanArbitrageView
                  filterId={activeTab === "filter" ? dashboardArbitrageScope.filterId : undefined}
                  country={activeTab === "filter" ? dashboardArbitrageScope.country : undefined}
                  filterTitle={activeTab === "filter" ? dashboardArbitrageScope.title : undefined}
                  onOpenPassport={(id) => setActiveHotelPassport(id)}
                  onToggleWatchlist={handleToggleArbitrageWatchlist}
                  watchedCohortHashes={watchedCohortHashes}
                />
              </Suspense>
            ) : viewMode === "table" ? (
              <HotelTableView
                hotels={filteredHotels}
                isLoading={isLoading}
                onOpenPassport={(id) => setActiveHotelPassport(id)}
                onToggleWatchlist={handleToggleWatchlist}
                watchedCohortHashes={watchedCohortHashes}
                sortField={sortField}
                sortAsc={sortAsc}
                onSort={handleSort}
                totalFound={activeTab === "search" ? totalFound : undefined}
                isLastMinute={isCurrentLastMinute}
                filterType={effectiveTableFilterType}
              />
            ) : (
              <div className="space-y-4 relative" id="cardsSection">
                {/* Cards Section Header */}
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <span>🏨</span>
                    <span>Все отели • клик по карточке откроет паспорт справа</span>
                  </h3>
                  <span className="text-sm text-slate-500 font-semibold">
                    Показано <b className="text-slate-900 font-black">{filteredHotels.length}</b>
                    {activeTab === "search" && totalFound > filteredHotels.length ? ` из ${totalFound}` : ""} отелей
                  </span>
                </div>

                {/* Deal Score Legend */}
                <div className="deal-legend bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 text-xs text-slate-700 leading-relaxed shadow-2xs">
                  <strong className="text-slate-900 font-bold">{isCurrentLastMinute ? "Статусы горящих туров:" : "Как читать Deal Score:"}</strong>{" "}
                  {isCurrentLastMinute ? (
                    <>
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        🔥 БРАТЬ (СБРОС)
                      </span>{" "}
                      = реальный сброс цены перед вылетом (дисконт от сезонной нормы),{" "}
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                        ⚖️ БЕЗ СКИДКИ
                      </span>{" "}
                      = стандартная цена сезона (срочной скидки нет),{" "}
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                        ⚠️ НАЦЕНКА
                      </span>{" "}
                      = горящий тур дороже обычного регулярного тарифа.{" "}
                      В колонке <b>ДО ВЫЛЕТА</b> показана срочность: ⚡ Сегодня, ⚡ Завтра, ⚡ 2–4 дн.
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                        🔥 Hot
                      </span>{" "}
                      = очень сильная возможность,{" "}
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        ✅ Good
                      </span>{" "}
                      = хороший момент,{" "}
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                        ↔ Normal
                      </span>{" "}
                      = обычный уровень (~50),{" "}
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-red-700 bg-red-50 px-1.5 py-0.5 rounded border border-red-200">
                        📈 Bad
                      </span>{" "}
                      = подорожало за 48ч и vs средней,{" "}
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        ⏳ Warm-up
                      </span>{" "}
                      = пока мало истории. Confidence: Low / Medium / High — степень надежности оценки. TripAdvisor слегка сдвигает Deal Score; без отзывов влияние минимально.
                    </>
                  )}
                </div>

                {isLoading && filteredHotels.length === 0 ? (
                  <LoadingSpinner
                    variant="skeleton-cards"
                    label="Загрузка карточек отелей..."
                    description="Синхронизация котировок и фотографий"
                  />
                ) : (
                  <>
                    {isLoading && (
                      <LoadingSpinner
                        variant="overlay"
                        size="lg"
                        label="Обновление карточек отелей..."
                        description="Синхронизация актуальных котировок"
                      />
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
                      {filteredHotels.map((hotel) => (
                        <HotelCard
                          key={hotel.current_offer.cohort_hash}
                          hotel={hotel}
                          onOpenPassport={(id) => setActiveHotelPassport(id)}
                          onToggleWatchlist={handleToggleWatchlist}
                          isWatched={watchedCohortHashes.has(
                            hotel.current_offer.cohort_hash
                          )}
                          isLastMinute={isCurrentLastMinute}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Load More Button for Interactive Search and Filter Dashboards */}
            {(activeTab === "search" || activeTab === "filter") &&
              viewMode !== "arbitrage" &&
              (hasMore || (totalFound > 0 && results.length < totalFound)) && (
              <div className="flex flex-col items-center justify-center py-6 gap-2">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  {isLoadingMore ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Подгружаем следующие предложения с Fly.pl...</span>
                    </>
                  ) : (
                    <>
                      <span>🔄 Загрузить ещё предложения</span>
                      <span className="bg-blue-700 px-2.5 py-0.5 rounded-full text-xs font-black">
                        +{totalFound > results.length ? Math.min(100, totalFound - results.length) : 100}
                      </span>
                    </>
                  )}
                </button>
                <span className="text-xs text-slate-500 font-medium">
                  {totalFound > 0
                    ? `Показано ${results.length} из ${totalFound} найденных отелей`
                    : `Показано ${results.length} отелей • можно подгрузить следующие с Fly.pl`}
                </span>
              </div>
            )}
          </>
        )}
      </main>

      {/* 7. Hotel AI Passport Drawer (Slides out from RIGHT) */}
      {(() => {
        const activePassportHotel = results.find(
          (h) =>
            h.hotel_id === activeHotelPassport ||
            (activeHotelPassport &&
              h.hotel_name.trim().toLowerCase() === activeHotelPassport.trim().toLowerCase())
        ) || null;
        const isPassportWatched = activePassportHotel
          ? watchedCohortHashes.has(activePassportHotel.current_offer.cohort_hash)
          : false;

        return activeHotelPassport ? (
          <Suspense fallback={null}>
            <HotelPassportDrawer
              hotelId={activeHotelPassport}
              filterId={
                activeTab === "filter"
                  ? (activeUserMonitor ? `monitor_${activeUserMonitor.id}` : activeFilterId)
                  : undefined
              }
              hotelItem={activePassportHotel}
              searchTravelers={
                activeUserMonitor?.filter_params?.travelers
                  ? activeUserMonitor.filter_params.travelers
                  : activeUserMonitor?.filter_params
                    ? {
                      adults: activeUserMonitor.filter_params.adults || 2,
                      children: activeUserMonitor.filter_params.children || 0,
                      children_ages: [],
                    }
                    : activeTab === "search"
                      ? (lastSearchReq?.travelers || { adults: 1, children: 0, children_ages: [] })
                      : undefined
              }
              searchAirports={
                activeTab === "search"
                  ? lastSearchReq?.airports
                  : activeUserMonitor?.filter_params?.airports || currentPreset?.searchReq?.airports
              }
              isWatched={isPassportWatched}
              onToggleWatchlist={activePassportHotel ? () => handleToggleWatchlist(activePassportHotel) : undefined}
              onSwitchFilter={(newFilterId) => handleSelectFilter(newFilterId)}
              onClose={() => setActiveHotelPassport(null)}
            />
          </Suspense>
        ) : null;
      })()}

      {/* Watchlist Drawer */}
      {isWatchlistOpen && (
        <Suspense fallback={null}>
          <WatchlistDrawer
            isOpen={isWatchlistOpen}
            onClose={() => setIsWatchlistOpen(false)}
            items={watchlistItems}
            onDeleteItem={handleDeleteWatchlist}
            onUpdateItem={handleUpdateWatchlistItem}
            onOpenPassport={(hotelId) => {
              setIsWatchlistOpen(false);
              setActiveHotelPassport(hotelId);
            }}
            currentUser={currentUser}
            onOpenUserSettings={() => {
              setIsWatchlistOpen(false);
              if (currentUser) {
                setIsUserSettingsOpen(true);
              } else {
                setAuthModalReason("Для настройки Telegram-уведомлений выполните вход в аккаунт.");
                setIsAuthModalOpen(true);
              }
            }}
          />
        </Suspense>
      )}

      {/* User Profile & Telegram Settings Modal */}
      {currentUser && isUserSettingsOpen && (
        <Suspense fallback={null}>
          <UserSettingsModal
            isOpen={isUserSettingsOpen}
            onClose={() => setIsUserSettingsOpen(false)}
            currentUser={currentUser}
            onUserUpdated={(updated) => setCurrentUser(updated)}
          />
        </Suspense>
      )}

      {/* Monitor Alert Settings Modal */}
      {activeAlertMonitor && isMonitorAlertsOpen && (
        <Suspense fallback={null}>
          <MonitorAlertsModal
            isOpen={isMonitorAlertsOpen}
            onClose={() => setIsMonitorAlertsOpen(false)}
            monitorId={activeAlertMonitor.id}
            monitorTitle={activeAlertMonitor.title}
            currentUser={currentUser}
            onRequestAuth={() => {
              setIsMonitorAlertsOpen(false);
              setAuthModalReason(`🔒 Войдите или зарегистрируйтесь, чтобы настроить Telegram-алерты для «${activeAlertMonitor.title}».`);
              setIsAuthModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Auth Modal */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => {
              setIsAuthModalOpen(false);
              setAuthModalReason(null);
            }}
            reasonMessage={authModalReason}
            hasAdmin={adminStatus.has_admin}
            onAuthSuccess={(u) => {
              setCurrentUser(u);
              if (u.role === "ADMIN") {
                setAdminStatus({ has_admin: true, admin_email: u.email });
              }
              loadUserMonitors();
              setAuthModalReason(null);
            }}
          />
        </Suspense>
      )}

      {/* Create User Monitor Modal */}
      {isCreateMonitorOpen && (
        <Suspense fallback={null}>
          <CreateMonitorModal
            isOpen={isCreateMonitorOpen}
            onClose={() => setIsCreateMonitorOpen(false)}
            onCreated={(m) => {
              setUserMonitors((prev) => [m, ...prev]);
              handleOpenMonitorDashboard(m);
            }}
            currentSearchReq={lastSearchReq || undefined}
            currentUser={currentUser}
            onRequestAuth={() => {
              setIsCreateMonitorOpen(false);
              setIsAuthModalOpen(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
