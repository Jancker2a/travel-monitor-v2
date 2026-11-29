import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  Search,
  Calendar,
  Users,
  Plane,
  RefreshCw,
  Sparkles,
  ExternalLink,
  ChevronDown,
  RotateCcw,
  Utensils,
  Star,
  SlidersHorizontal,
  Compass,
  Radio,
  BellRing,
} from "lucide-react";
import { SearchRequest } from "../types";

interface Props {
  onSearch: (req: SearchRequest) => void;
  isLoading: boolean;
  initialPreset?: any;
  onSaveMonitor?: () => void;
}

interface DestinationDef {
  id: string;
  name: string;
  flag: string;
  regions?: { id: string; name: string }[];
}

const DESTINATIONS: DestinationDef[] = [
  {
    id: "turkey",
    name: "Турция",
    flag: "🇹🇷",
    regions: [
      { id: "turkey", name: "Все регионы" },
      { id: "turkey_alanya", name: "Аланья" },
      { id: "turkey_side", name: "Сиде / Анталья" },
      { id: "turkey_belek", name: "Белек" },
      { id: "turkey_kemer", name: "Кемер" },
      { id: "turkey_bodrum", name: "Бодрум" },
      { id: "turkey_marmaris", name: "Мармарис" },
    ],
  },
  {
    id: "egypt",
    name: "Египет",
    flag: "🇪🇬",
    regions: [
      { id: "egypt", name: "Все регионы" },
      { id: "egypt_sharm", name: "Шарм-эль-Шейх" },
      { id: "egypt_hurghada", name: "Хургада" },
      { id: "egypt_marsa", name: "Марса-Алам" },
    ],
  },
  {
    id: "greece",
    name: "Греция",
    flag: "🇬🇷",
    regions: [
      { id: "greece", name: "Все острова и регионы" },
      { id: "greece_crete", name: "Крит" },
      { id: "greece_rhodes", name: "Родос" },
      { id: "greece_corfu", name: "Корфу" },
      { id: "greece_zakynthos", name: "Закинф" },
      { id: "greece_kos", name: "Кос" },
    ],
  },
  {
    id: "cyprus",
    name: "Кипр",
    flag: "🇨🇾",
    regions: [
      { id: "cyprus", name: "Весь Кипр" },
      { id: "cyprus_south", name: "Южный Кипр (Айя-Напа, Пафос, Ларнака)" },
      { id: "cyprus_north", name: "Северный Кипр" },
    ],
  },
  {
    id: "spain",
    name: "Испания",
    flag: "🇪🇸",
    regions: [
      { id: "spain", name: "Вся Испания" },
      { id: "spain_mallorca", name: "Майорка" },
      { id: "spain_canary", name: "Канарские острова (Тенерифе)" },
      { id: "spain_costa_del_sol", name: "Коста-дель-Соль" },
      { id: "spain_costa_blanca", name: "Коста-Бланка" },
    ],
  },
  { id: "bulgaria", name: "Болгария", flag: "🇧🇬" },
  {
    id: "tunisia",
    name: "Тунис",
    flag: "🇹🇳",
    regions: [
      { id: "tunisia", name: "Весь Тунис" },
      { id: "tunisia_djerba", name: "Остров Джерба" },
      { id: "tunisia_mainland", name: "Континентальный Тунис (Хаммамет/Сусс)" },
    ],
  },
  {
    id: "uae",
    name: "ОАЭ",
    flag: "🇦🇪",
    regions: [
      { id: "uae", name: "Все Эмираты" },
      { id: "uae_dubai", name: "Дубай" },
    ],
  },
  {
    id: "italy",
    name: "Италия",
    flag: "🇮🇹",
    regions: [
      { id: "italy", name: "Вся Италия" },
      { id: "italy_sicily", name: "Сицилия" },
    ],
  },
  { id: "malta", name: "Мальта", flag: "🇲🇹" },
];

const AIRPORTS = [
  { code: "WAW", label: "Варшава (Chopin)" },
  { code: "WMI", label: "Модлин" },
  { code: "RDO", label: "Радом" },
  { code: "KTW", label: "Катовице" },
  { code: "KRK", label: "Краков" },
  { code: "GDN", label: "Гданьск" },
  { code: "WRO", label: "Вроцлав" },
  { code: "POZ", label: "Познань" },
  { code: "RZE", label: "Жешув" },
  { code: "BZG", label: "Быдгощ" },
  { code: "BER", label: "Берлин (BER • Арбитраж)" },
];

const CATERING_OPTIONS = [
  { id: "all_inclusive", label: "All Inclusive (Всё включено)", badge: "ТОП" },
  { id: "ultra_all_inclusive", label: "Ultra All Inclusive" },
  { id: "breakfast_and_dinner", label: "Завтрак + ужин (HB)" },
  { id: "breakfast", label: "Только завтрак (BB)" },
  { id: "all", label: "Любое питание" },
];

const HOTEL_STARS = [
  { val: 0, label: "Любые ★" },
  { val: 3, label: "3★+" },
  { val: 4, label: "4★+" },
  { val: 5, label: "5★" },
];

export const SearchHeader: React.FC<Props> = ({ onSearch, isLoading, initialPreset, onSaveMonitor }) => {
  // 1. Destination & Region
  const [destination, setDestination] = useState("turkey");
  const [region, setRegion] = useState("turkey");

  // 2. Dates
  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const defaultMinDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().split("T")[0];
  }, []);
  const defaultMaxDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 28);
    return d.toISOString().split("T")[0];
  }, []);

  const [startDateMin, setStartDateMin] = useState(defaultMinDate);
  const [startDateMax, setStartDateMax] = useState(defaultMaxDate);

  // 3. Duration
  const [minNights, setMinNights] = useState(7);
  const [maxNights, setMaxNights] = useState(10);

  // 4. Travelers & Children (Canonical family profile: 2 взр + 1 реб 6 лет)
  const [adults, setAdults] = useState(2);
  const [childrenCount, setChildrenCount] = useState(1);
  const [childrenAges, setChildrenAges] = useState<number[]>([6]);

  // 5. Airports
  const [selectedAirports, setSelectedAirports] = useState<string[]>([
    "WAW",
    "KTW",
    "KRK",
    "GDN",
    "WRO",
    "POZ",
  ]);

  // 6. Catering, Stars, Price, Order
  const [catering, setCatering] = useState("all_inclusive");
  const [starsMin, setStarsMin] = useState(4);
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("14000");
  const [orderBy, setOrderBy] = useState("price");

  // Dynamic budget ceiling calculation based on pax and duration
  const getAutoCeiling = (ad: number, ch: number, nights: number): number => {
    if (ad === 1 && ch === 0) return nights > 10 ? 10000 : 7000;
    if (ad === 2 && ch === 0) return nights > 10 ? 18000 : 12000;
    if (ad === 2 && ch === 1) return nights > 10 ? 18000 : 14000;
    if (ch >= 2) return nights > 10 ? 22000 : 18000;
    return nights > 10 ? 20000 : 14000;
  };

  // Advanced toggles: Default is LIVE mode
  const [forceLive, setForceLive] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // AI Natural Language Search Prompt
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);

  const handleApplyAiPrompt = () => {
    if (!aiPrompt.trim()) return;
    const q = aiPrompt.toLowerCase();
    const applied: string[] = [];

    // 1. Destination
    if (q.includes("египет") || q.includes("шарм") || q.includes("хургад") || q.includes("марса") || q.includes("egypt")) {
      setDestination("egypt");
      if (q.includes("шарм")) setRegion("sharm");
      else if (q.includes("хургад")) setRegion("hurghada");
      else if (q.includes("марса")) setRegion("marsa_alam");
      else setRegion("egypt");
      applied.push("🇪🇬 Египет");
    } else if (q.includes("турци") || q.includes("анталья") || q.includes("кемер") || q.includes("сиде") || q.includes("белек") || q.includes("алань") || q.includes("turkey")) {
      setDestination("turkey");
      setRegion("turkey");
      applied.push("🇹🇷 Турция");
    } else if (q.includes("греци") || q.includes("крит") || q.includes("родос") || q.includes("корфу") || q.includes("greece")) {
      setDestination("greece");
      setRegion("greece");
      applied.push("🇬🇷 Греция");
    } else if (q.includes("кипр") || q.includes("cyprus")) {
      setDestination("cyprus");
      setRegion("cyprus");
      applied.push("🇨🇾 Кипр");
    } else if (q.includes("оаэ") || q.includes("дубай") || q.includes("uae") || q.includes("dubai")) {
      setDestination("uae");
      setRegion("uae");
      applied.push("🇦🇪 ОАЭ");
    } else if (q.includes("испани") || q.includes("майорк") || q.includes("spain")) {
      setDestination("spain");
      setRegion("spain");
      applied.push("🇪🇸 Испания");
    }

    // 2. Travelers
    if (q.includes("2+2") || q.includes("двое детей") || q.includes("2 детей")) {
      setAdults(2);
      setChildrenCount(2);
      setChildrenAges([7, 10]);
      applied.push("2 взр + 2 реб");
    } else if (q.includes("2+1") || q.includes("семья с ребенком") || q.includes("1 реб") || q.includes("с ребенком")) {
      setAdults(2);
      setChildrenCount(1);
      setChildrenAges([7]);
      applied.push("2 взр + 1 реб");
    } else if (q.includes("1 взр") || q.includes("один") || q.includes("одна") || q.includes("1 человек") || q.includes("соло")) {
      setAdults(1);
      setChildrenCount(0);
      setChildrenAges([]);
      applied.push("1 взр");
    } else if (q.includes("2 взр") || q.includes("двоих") || q.includes("вдвоем") || q.includes("паре") || q.includes("пара")) {
      setAdults(2);
      setChildrenCount(0);
      setChildrenAges([]);
      applied.push("2 взр");
    }

    // 3. Duration
    const nightsMatch = q.match(/(\d+)\s*(ноч|дней|дня|ночей)/);
    if (nightsMatch) {
      const n = parseInt(nightsMatch[1], 10);
      setMinNights(n);
      setMaxNights(n + 1);
      applied.push(`${n}н`);
    } else if (q.includes("неделя") || q.includes("неделю")) {
      setMinNights(7);
      setMaxNights(8);
      applied.push("7н");
    } else if (q.includes("2 недели") || q.includes("две недели")) {
      setMinNights(14);
      setMaxNights(15);
      applied.push("14н");
    }

    // 4. Budget
    const priceMatch = q.match(/до\s*(\d+[\s\d]*)/);
    if (priceMatch) {
      const p = priceMatch[1].replace(/\s/g, "");
      setMaxPrice(p);
      applied.push(`до ${Number(p).toLocaleString("ru-RU")} zł`);
    }

    // 5. Stars
    if (q.includes("5 звезд") || q.includes("5*") || q.includes("пятерк")) {
      setStarsMin(5);
      applied.push("5★");
    } else if (q.includes("4 звезд") || q.includes("4*") || q.includes("четверк")) {
      setStarsMin(4);
      applied.push("4★+");
    }

    // 6. Dates / Months (dynamic year resolution relative to current date)
    const nowDt = new Date();
    const resolveMonthYear = (targetMonthZeroIndexed: number): number =>
      nowDt.getMonth() > targetMonthZeroIndexed ? nowDt.getFullYear() + 1 : nowDt.getFullYear();

    if (q.includes("декабр")) {
      const yr = resolveMonthYear(11);
      setStartDateMin(`${yr}-12-01`);
      setStartDateMax(`${yr}-12-25`);
      applied.push("Декабрь");
    } else if (q.includes("новый год") || q.includes("нг") || q.includes("новогод")) {
      const decYr = resolveMonthYear(11);
      setStartDateMin(`${decYr}-12-24`);
      setStartDateMax(`${decYr + 1}-01-02`);
      applied.push("Новый Год");
    } else if (q.includes("январ")) {
      const yr = resolveMonthYear(0);
      setStartDateMin(`${yr}-01-05`);
      setStartDateMax(`${yr}-01-25`);
      applied.push("Январь");
    } else if (q.includes("май")) {
      const yr = resolveMonthYear(4);
      setStartDateMin(`${yr}-05-01`);
      setStartDateMax(`${yr}-05-25`);
      applied.push("Май");
    } else if (q.includes("июн")) {
      const yr = resolveMonthYear(5);
      setStartDateMin(`${yr}-06-01`);
      setStartDateMax(`${yr}-06-25`);
      applied.push("Июнь");
    } else if (q.includes("июл")) {
      const yr = resolveMonthYear(6);
      setStartDateMin(`${yr}-07-01`);
      setStartDateMax(`${yr}-07-25`);
      applied.push("Июль");
    } else if (q.includes("август")) {
      const yr = resolveMonthYear(7);
      setStartDateMin(`${yr}-08-01`);
      setStartDateMax(`${yr}-08-25`);
      applied.push("Август");
    } else if (q.includes("ноябр")) {
      const yr = resolveMonthYear(10);
      setStartDateMin(`${yr}-11-20`);
      setStartDateMax(`${yr}-11-30`);
      applied.push("Ноябрь");
    }

    if (applied.length > 0) {
      setAiFeedback(`✓ Настроено: ${applied.join(" • ")}`);
      setTimeout(() => setAiFeedback(null), 5000);
    }
  };

  const handleMinPriceChange = (val: string) => {
    const digits = val.replace(/\D/g, "");
    setMinPrice(digits);
  };

  const handleMaxPriceChange = (val: string) => {
    const digits = val.replace(/\D/g, "");
    setMaxPrice(digits);
  };

  // Current active destination definition
  const currentDestDef = useMemo(
    () => DESTINATIONS.find((d) => d.id === destination) || DESTINATIONS[0],
    [destination]
  );

  // Sync state if initial preset is provided
  useEffect(() => {
    if (!initialPreset) return;
    if (initialPreset.destination) {
      setDestination(initialPreset.destination);
      setRegion(initialPreset.destination);
    }
    if (initialPreset.displayPriceCeiling) {
      setMaxPrice(String(initialPreset.displayPriceCeiling));
    }
    if (initialPreset.searchReq) {
      const s = initialPreset.searchReq;
      if (s.dates?.start_date_min) setStartDateMin(s.dates.start_date_min);
      if (s.dates?.start_date_max) setStartDateMax(s.dates.start_date_max);
      if (s.duration?.min_nights) setMinNights(s.duration.min_nights);
      if (s.duration?.max_nights) setMaxNights(s.duration.max_nights);
      if (s.travelers?.adults) setAdults(s.travelers.adults);
      if (s.travelers?.children !== undefined) setChildrenCount(s.travelers.children);
      if (s.travelers?.children_ages) setChildrenAges(s.travelers.children_ages);
      if (s.airports && s.airports.length > 0) setSelectedAirports(s.airports);
    }
  }, [initialPreset]);

  // Handle destination change
  const handleDestinationChange = (destId: string) => {
    setDestination(destId);
    setRegion(destId);
  };

  // Handle adults change with auto ceiling adjustment
  const handleAdultsChange = (newAdults: number) => {
    const val = Math.max(1, Math.min(6, newAdults));
    setAdults(val);
    setMaxPrice(String(getAutoCeiling(val, childrenCount, maxNights)));
  };

  // Handle children count change with dynamic ages and auto ceiling adjustment
  const handleChildrenCountChange = (count: number) => {
    const c = Math.max(0, Math.min(4, count));
    setChildrenCount(c);
    setChildrenAges((prev) => {
      if (c === 0) return [];
      if (c > prev.length) {
        const added = Array(c - prev.length).fill(7); // default 7 y.o.
        return [...prev, ...added];
      }
      return prev.slice(0, c);
    });
    setMaxPrice(String(getAutoCeiling(adults, c, maxNights)));
  };

  const handleChildAgeChange = (idx: number, age: number) => {
    setChildrenAges((prev) => {
      const next = [...prev];
      next[idx] = age;
      return next;
    });
  };

  // Airport toggling
  const toggleAirport = (code: string) => {
    setSelectedAirports((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((a) => a !== code)
          : prev
        : [...prev, code]
    );
  };

  const selectAllAirports = () => {
    setSelectedAirports([
      "WAW",
      "WMI",
      "RDO",
      "KTW",
      "KRK",
      "GDN",
      "WRO",
      "POZ",
      "RZE",
      "BZG",
    ]);
  };

  const selectOnlyWarsaw = () => {
    setSelectedAirports(["WAW", "WMI", "RDO"]);
  };

  // Quick Date Horizon Presets
  const applyDatePreset = (preset: "lastminute" | "benchmark" | "ny" | "may" | "summer") => {
    const now = new Date();
    if (preset === "lastminute") {
      const minD = new Date(now);
      minD.setDate(now.getDate() + 1);
      const maxD = new Date(now);
      maxD.setDate(now.getDate() + 7);
      setStartDateMin(minD.toISOString().split("T")[0]);
      setStartDateMax(maxD.toISOString().split("T")[0]);
    } else if (preset === "benchmark") {
      const minD = new Date(now);
      minD.setDate(now.getDate() + 21);
      const maxD = new Date(now);
      maxD.setDate(now.getDate() + 28);
      setStartDateMin(minD.toISOString().split("T")[0]);
      setStartDateMax(maxD.toISOString().split("T")[0]);
      setMinNights(7);
      setMaxNights(8);
      setAdults(1);
      setChildrenCount(0);
      setChildrenAges([]);
    } else if (preset === "ny") {
      setStartDateMin("2026-12-24");
      setStartDateMax("2026-12-30");
      setMinNights(7);
      setMaxNights(10);
    } else if (preset === "may") {
      setStartDateMin("2027-04-28");
      setStartDateMax("2027-05-04");
      setMinNights(7);
      setMaxNights(9);
    } else if (preset === "summer") {
      setStartDateMin("2027-07-01");
      setStartDateMax("2027-07-15");
      setMinNights(7);
      setMaxNights(10);
    }
  };

  // Direct Fly.pl URL Builder for preview / direct booking
  const buildFlyPlUrl = useCallback(() => {
    const base = "https://fly.pl/szukaj-wycieczek/";
    const destCodeMap: Record<string, string> = {
      // Turkey (39)
      turkey: "39:",
      turkey_antalya: "39_14",
      turkey_aegean: "39_25",
      turkey_side: "39_14",
      turkey_alanya: "39_3",
      turkey_belek: "39_23",
      turkey_kemer: "39_73",
      turkey_bodrum: "39_25",
      turkey_marmaris: "39_196",
      // Egypt (11)
      egypt: "11:",
      egypt_sharm: "11_154",
      egypt_hurghada: "11_64",
      egypt_marsa: "11_228",
      // Greece (14)
      greece: "14:",
      greece_crete: "14_89",
      greece_rhodes: "14_150",
      greece_corfu: "14_83",
      greece_zakynthos: "14_1066",
      greece_kos: "14_84",
      // Cyprus (6)
      cyprus: "6:",
      cyprus_south: "6:",
      cyprus_north: "6_2616",
      // Spain (15) - Ground truth on Fly.pl (18 was Jamaica/Cuba!)
      spain: "15:",
      spain_mallorca: "15_105",
      spain_canary: "15_flykanary",
      spain_costa_del_sol: "15_40",
      spain_costa_blanca: "15_2063",
      // Bulgaria (3) - Ground truth on Fly.pl (4 was empty)
      bulgaria: "3:",
      // Tunisia (38) - Ground truth on Fly.pl (37 was empty)
      tunisia: "38:",
      tunisia_djerba: "38_2",
      tunisia_mainland: "38_1",
      // UAE (372) - Ground truth on Fly.pl (44 was Italy!)
      uae: "372:",
      uae_dubai: "372_46",
      // Italy (44) - Ground truth on Fly.pl (21 was empty)
      italy: "44:",
      italy_sicily: "44_2",
      // Malta (26) - Ground truth on Fly.pl (28 was Mauritius)
      malta: "26:",
    };

    const airportMap: Record<string, string> = {
      WAW: "Warszawa",
      WMI: "Warszawa+-+Modlin",
      RDO: "Warszawa+-+Radom",
      KTW: "Katowice",
      KRK: "Kraków",
      GDN: "Gdańsk",
      WRO: "Wrocław",
      POZ: "Poznań",
      RZE: "Rzeszów",
      BZG: "Bydgoszcz",
    };

    const targetKey = region || destination;
    const destCode = destCodeMap[targetKey] || "39:";

    const formatDate = (iso: string) => {
      if (!iso) return "";
      const [y, m, d] = iso.split("-");
      return `${d}-${m}-${y}`;
    };

    const queryParts: string[] = [];

    // 1. Destination
    queryParts.push(`destinationLocation=${destCode}`);

    // 2. Departure Airports (excluding BER which Fly.pl does not support)
    const polishAirports = selectedAirports.filter((a) => a !== "BER");
    if (polishAirports.length > 0) {
      const depStr = polishAirports.map((a) => airportMap[a] || a).join(",");
      queryParts.push(`departureLocation=${depStr}`);
    }

    // 3. Dates & Return Date
    if (startDateMin) {
      queryParts.push(`startDateMin=${formatDate(startDateMin)}`);
    }
    if (startDateMax) {
      queryParts.push(`startDateMax=${formatDate(startDateMax)}`);
      // Compute required returnDate = startDateMax + maxNights + 1
      const [y, m, d] = startDateMax.split("-").map(Number);
      const retDateObj = new Date(y, m - 1, d);
      retDateObj.setDate(retDateObj.getDate() + Number(maxNights) + 1);
      const rd = String(retDateObj.getDate()).padStart(2, "0");
      const rm = String(retDateObj.getMonth() + 1).padStart(2, "0");
      const ry = retDateObj.getFullYear();
      queryParts.push(`returnDate=${rd}-${rm}-${ry}`);
    }

    // 4. Adults & Children (Fly.pl web link format: children=DD-MM-YYYY)
    queryParts.push(`adults=${adults}`);
    if (childrenCount > 0) {
      const refYear = startDateMin ? Number(startDateMin.split("-")[0]) : new Date().getFullYear();
      const birthdates = (childrenAges.length > 0 ? childrenAges : Array(childrenCount).fill(6)).map((age) => {
        const bYear = refYear - age;
        return `15-06-${bYear}`;
      });
      queryParts.push(`children=${birthdates.join(",")}`);
    }

    // 5. Catering
    if (catering && catering !== "all") {
      queryParts.push(`catering=${catering}`);
    }

    // 6. Offer types
    queryParts.push("offerTypes=accommodation_flight");

    // 7. Category Rating / Stars
    if (starsMin > 0) {
      queryParts.push(`categoryRating=${starsMin * 10}`);
    }

    // 8. Duration
    queryParts.push(`durationFrom=${minNights}`);
    queryParts.push(`durationTo=${maxNights}`);

    // 9. Prices
    const minP = minPrice ? Number(minPrice) : undefined;
    const maxP = maxPrice ? Number(maxPrice) : undefined;
    if (minP && minP > 0) {
      queryParts.push(`priceFrom=${minP}`);
    }
    if (maxP && maxP > 0) {
      queryParts.push(`priceTo=${maxP}`);
    }

    // 10. Order
    queryParts.push(`order=${orderBy || "price"}`);

    return `${base}?${queryParts.join("&")}`;
  }, [
    destination,
    region,
    selectedAirports,
    startDateMin,
    startDateMax,
    adults,
    childrenCount,
    childrenAges,
    minNights,
    maxNights,
    catering,
    starsMin,
    minPrice,
    maxPrice,
    orderBy,
  ]);

  const flyPlDirectUrl = useMemo(() => buildFlyPlUrl(), [buildFlyPlUrl]);

  const handleOpenFlyPl = (e: React.MouseEvent) => {
    e.preventDefault();
    const url = buildFlyPlUrl();
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const minP = minPrice ? Number(minPrice) : undefined;
    const maxP = maxPrice ? Number(maxPrice) : undefined;
    onSearch({
      destination,
      region: region !== destination ? region : undefined,
      dates: {
        start_date_min: startDateMin,
        start_date_max: startDateMax,
      },
      duration: {
        min_nights: minNights,
        max_nights: maxNights,
      },
      travelers: {
        adults,
        children: childrenCount,
        children_ages: childrenAges,
      },
      airports: selectedAirports,
      catering: catering !== "all" ? catering : undefined,
      stars_min: starsMin > 0 ? starsMin : undefined,
      price_min_pln: minP && minP > 0 ? minP : undefined,
      price_max_pln: maxP && maxP > 0 ? maxP : undefined,
      order_by: orderBy,
      force_live_refresh: forceLive,
    });
  };

  const handleReset = () => {
    setDestination("turkey");
    setRegion("turkey");
    setStartDateMin(defaultMinDate);
    setStartDateMax(defaultMaxDate);
    setMinNights(7);
    setMaxNights(10);
    setAdults(2);
    setChildrenCount(1);
    setChildrenAges([6]);
    setSelectedAirports(["WAW", "KTW", "KRK", "GDN", "WRO", "POZ"]);
    setCatering("all_inclusive");
    setStarsMin(4);
    setMinPrice("");
    setMaxPrice("14000");
    setOrderBy("price");
    setForceLive(true);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden transition-all">
      {/* Clean Sub-Header Action Bar */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-wrap">
          <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2 flex-wrap">
            <span>Параметры поискового запроса</span>
            <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200/80 whitespace-nowrap">
              Fly.pl 1:1 Live Sync
            </span>
          </span>
          <span className="hidden lg:inline text-xs text-slate-300">|</span>
          <span className="hidden lg:inline text-xs text-slate-500">
            Мгновенный запрос к базе цен и парсинг актуальных офферов
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={flyPlDirectUrl}
            onClick={handleOpenFlyPl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 transition-all border border-slate-300 shadow-2xs"
            title="Открыть эту точную поисковую выдачу на официальном сайте Fly.pl"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
            <span>Открыть на Fly.pl</span>
          </a>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-all cursor-pointer"
            title="Сбросить все параметры к эталонным"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Сбросить</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-3.5 sm:p-5 space-y-4">
        {/* AI Natural Language Search Prompt Bar */}
        <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-sky-50/90 border border-blue-200/90 rounded-2xl p-3 sm:p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
            <span className="text-xs font-black text-blue-950 flex items-center gap-1.5 uppercase tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Быстрое заполнение формы по фразе</span>
            </span>
            <span className="text-[11px] text-blue-700/80 font-medium">
              Понимает страну, состав семьи, даты, бюджет и звёзды
            </span>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyAiPrompt();
                  }
                }}
                placeholder="Например: Египет в декабре 2 взр 7 ночей 5 звезд до 7000 zł..."
                className="w-full min-h-[44px] sm:min-h-0 bg-white border border-blue-200/90 rounded-xl pl-3.5 pr-3.5 sm:pr-28 py-2 text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs"
              />
              {aiFeedback && (
                <span className="mt-1.5 inline-block sm:mt-0 sm:absolute sm:right-2 sm:top-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 shadow-2xs">
                  {aiFeedback}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleApplyAiPrompt}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 justify-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Распознать</span>
            </button>
          </div>
        </div>

        {/* ROW 1: DESTINATIONS */}
        <div>
          <div className="flex items-center justify-between mb-2 flex-wrap gap-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
              <Compass className="w-4 h-4 text-blue-600 shrink-0" />
              <span>1. Страна назначения</span>
            </label>
            <span className="text-[11px] text-slate-400">
              Выбрано: <strong className="text-blue-600">{currentDestDef.name}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
            {DESTINATIONS.map((d) => {
              const isActive = destination === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleDestinationChange(d.id)}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? "bg-blue-600 text-white shadow-md shadow-blue-500/25 ring-2 ring-blue-600/30 scale-[1.02]"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80"
                  }`}
                >
                  <span className="text-sm">{d.flag}</span>
                  <span>{d.name}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-regions Pills (if available for country) */}
          {currentDestDef.regions && currentDestDef.regions.length > 1 && (
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto scrollbar-thin text-xs">
              <span className="text-[11px] font-semibold text-slate-400 shrink-0 mr-1">
                Курорт:
              </span>
              {currentDestDef.regions.map((reg) => {
                const isRegActive = region === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => setRegion(reg.id)}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                      isRegActive
                        ? "bg-blue-100 text-blue-800 font-bold border border-blue-300"
                        : "bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200"
                    }`}
                  >
                    {reg.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ROW 2: AIRPORTS */}
        <div className="bg-slate-50/70 p-3 sm:p-3.5 rounded-xl border border-slate-200/80 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wide flex-wrap">
              <Plane className="w-4 h-4 text-blue-600 shrink-0" />
              <span>2. Аэропорты вылета (Польша & BER)</span>
              <span className="ml-1 text-[11px] font-bold text-blue-600 bg-blue-100 px-1.5 py-0.2 rounded-full">
                {selectedAirports.length}
              </span>
            </label>

            <div className="flex items-center gap-2 text-xs flex-wrap">
              <button
                type="button"
                onClick={selectAllAirports}
                className="text-blue-600 hover:text-blue-700 font-semibold text-[11px] min-h-[36px] sm:min-h-0 inline-flex items-center cursor-pointer"
              >
                Все аэропорты Польши
              </button>
              <span className="text-slate-300">•</span>
              <button
                type="button"
                onClick={selectOnlyWarsaw}
                className="text-slate-500 hover:text-slate-700 text-[11px] min-h-[36px] sm:min-h-0 inline-flex items-center cursor-pointer"
              >
                Только Варшава
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AIRPORTS.map((a) => {
              const isSelected = selectedAirports.includes(a.code);
              return (
                <button
                  key={a.code}
                  type="button"
                  onClick={() => toggleAirport(a.code)}
                  className={`inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                  }`}
                  title={a.label}
                >
                  <span className="font-bold">{a.code}</span>
                  <span className="text-[10px] opacity-80 hidden md:inline">
                    {a.label.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ROW 3: DATES, DURATION, TRAVELERS (CORE FILTER COCKPIT) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Dates Range with Presets */}
          <div className="md:col-span-2 lg:col-span-5 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 uppercase">
                <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>3. Даты вылета (диапазон)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                  Вылет с
                </label>
                <input
                  type="date"
                  min={todayStr}
                  value={startDateMin}
                  onChange={(e) => setStartDateMin(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-semibold text-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="min-w-0">
                <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                  Вылет по
                </label>
                <input
                  type="date"
                  min={startDateMin || todayStr}
                  value={startDateMax}
                  onChange={(e) => setStartDateMax(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-semibold text-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Quick Date Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
              <button
                type="button"
                onClick={() => applyDatePreset("benchmark")}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md bg-blue-100 hover:bg-blue-200 text-blue-800 font-semibold cursor-pointer"
                title="Эталонный поиск: вылет сегодня + 3 недели (1 взрослый • 7-8 ночей)"
              >
                📏 Эталон (+3 нед)
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset("lastminute")}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-800 font-semibold cursor-pointer"
                title="Ближайшие 7 дней"
              >
                ⚡ Горящие (7 дн)
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset("ny")}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-semibold cursor-pointer"
              >
                🎄 Новый Год
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset("summer")}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md bg-purple-100 hover:bg-purple-200 text-purple-800 font-semibold cursor-pointer"
              >
                ☀️ Лето 2027
              </button>
            </div>
          </div>

          {/* Duration Selector */}
          <div className="lg:col-span-3 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between uppercase">
              <span>4. Длительность</span>
              <span className="text-blue-600 font-extrabold">
                {minNights}–{maxNights} ночей
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                  От (ночей)
                </label>
                <select
                  value={minNights}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMinNights(v);
                    if (v > maxNights) setMaxNights(v);
                  }}
                  className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-semibold text-slate-800 px-2 py-1.5 rounded-lg border border-slate-200 focus:outline-none"
                >
                  {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 21].map((n) => (
                    <option key={n} value={n}>
                      {n} ночей
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                  До (ночей)
                </label>
                <select
                  value={maxNights}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMaxNights(v);
                    if (v < minNights) setMinNights(v);
                  }}
                  className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-semibold text-slate-800 px-2 py-1.5 rounded-lg border border-slate-200 focus:outline-none"
                >
                  {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 21, 28].map((n) => (
                    <option key={n} value={n}>
                      {n} ночей
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick duration presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
              {[
                { min: 7, max: 8, label: "7–8 дн" },
                { min: 7, max: 10, label: "7–10 дн" },
                { min: 9, max: 11, label: "9–11 дн" },
                { min: 13, max: 16, label: "13–16 дн" },
              ].map((dp) => (
                <button
                  key={dp.label}
                  type="button"
                  onClick={() => {
                    setMinNights(dp.min);
                    setMaxNights(dp.max);
                  }}
                  className={`min-h-[36px] sm:min-h-0 px-2 py-1 sm:px-1.5 sm:py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                    minNights === dp.min && maxNights === dp.max
                      ? "bg-blue-600 text-white"
                      : "bg-white hover:bg-slate-200 text-slate-600 border border-slate-200"
                  }`}
                >
                  {dp.label}
                </button>
              ))}
            </div>
          </div>

          {/* Travelers & Children Selector (1:1 with Fly.pl) */}
          <div className="lg:col-span-4 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between uppercase">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-blue-600" />
                <span>5. Туристы</span>
              </span>
              <span className="text-blue-600 font-bold text-xs">
                {adults} взр. {childrenCount > 0 ? `+ ${childrenCount} реб.` : ""}
              </span>
            </label>

            {/* Quick travelers presets */}
            <div className="flex items-center gap-1.5 pb-1 text-[11px] flex-wrap">
              {[
                { ad: 1, ch: 0, label: "👤 1 взр" },
                { ad: 2, ch: 0, label: "👥 2 взр" },
                { ad: 2, ch: 1, label: "👨‍👩‍👧 2+1" },
                { ad: 2, ch: 2, label: "👨‍👩‍👧‍👦 2+2" },
              ].map((tp) => {
                const isActive = adults === tp.ad && childrenCount === tp.ch;
                return (
                  <button
                    key={tp.label}
                    type="button"
                    onClick={() => {
                      setAdults(tp.ad);
                      handleChildrenCountChange(tp.ch);
                    }}
                    className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-blue-600 text-white shadow-2xs font-bold ring-1 ring-blue-600"
                        : "bg-white hover:bg-slate-200 text-slate-600 border border-slate-200"
                    }`}
                  >
                    {tp.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                  Взрослые
                </label>
                <div className="flex items-center bg-white rounded-lg border border-slate-200 overflow-hidden min-h-[44px] sm:min-h-0">
                  <button
                    type="button"
                    onClick={() => handleAdultsChange(adults - 1)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-bold flex items-center justify-center cursor-pointer"
                  >
                    –
                  </button>
                  <span className="flex-1 text-center font-bold text-slate-800">
                    {adults}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAdultsChange(adults + 1)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-bold flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                  Дети (до 17 лет)
                </label>
                <div className="flex items-center bg-white rounded-lg border border-slate-200 overflow-hidden min-h-[44px] sm:min-h-0">
                  <button
                    type="button"
                    onClick={() => handleChildrenCountChange(childrenCount - 1)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-bold flex items-center justify-center cursor-pointer"
                  >
                    –
                  </button>
                  <span className="flex-1 text-center font-bold text-slate-800">
                    {childrenCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleChildrenCountChange(childrenCount + 1)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 py-1 text-slate-600 hover:bg-slate-100 font-bold flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Dynamic Child Ages Selectors (1:1 with Fly.pl) */}
            {childrenCount > 0 && (
              <div className="pt-2 border-t border-slate-200/80 space-y-1">
                <span className="text-[10px] font-semibold text-slate-500 block">
                  Возраст детей на момент поездки:
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {childrenAges.map((age, idx) => (
                    <div key={idx} className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400 font-bold">
                        #{idx + 1}:
                      </span>
                      <select
                        value={age}
                        onChange={(e) => handleChildAgeChange(idx, Number(e.target.value))}
                        className="min-h-[40px] sm:min-h-0 bg-white text-[11px] font-semibold text-slate-800 px-1.5 py-1 rounded border border-slate-200 flex-1"
                      >
                        {Array.from({ length: 18 }, (_, a) => (
                          <option key={a} value={a}>
                            {a} {a === 1 ? "год" : a < 5 ? "года" : "лет"}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ROW 4: CATERING, HOTEL CATEGORY & PRICE (ADVANCED EXPANDABLE) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
          {/* Catering */}
          <div className="lg:col-span-4 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 uppercase">
              <Utensils className="w-3.5 h-3.5 text-blue-600" />
              <span>6. Питание (Catering)</span>
            </label>
            <select
              value={catering}
              onChange={(e) => setCatering(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-semibold text-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {CATERING_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Hotel Category / Stars */}
          <div className="lg:col-span-3 bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 uppercase">
              <Star className="w-3.5 h-3.5 text-amber-500" />
              <span>7. Категория отеля</span>
            </label>
            <div className="grid grid-cols-4 gap-1">
              {HOTEL_STARS.map((s) => (
                <button
                  key={s.val}
                  type="button"
                  onClick={() => setStarsMin(s.val)}
                  className={`min-h-[44px] sm:min-h-0 py-1.5 rounded-lg text-xs font-semibold text-center transition-colors cursor-pointer ${
                    starsMin === s.val
                      ? "bg-amber-500 text-white shadow-sm font-bold"
                      : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* 8. Budget Range: От - До (PLN) with digits-only validation */}
          <div className="lg:col-span-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between uppercase">
              <span>8. Бюджет тура (PLN)</span>
              <span className="text-emerald-600 font-extrabold text-[11px]">
                {minPrice || maxPrice
                  ? `${minPrice ? `от ${Number(minPrice).toLocaleString("ru-RU")}` : "от 0"} ${
                      maxPrice ? `до ${Number(maxPrice).toLocaleString("ru-RU")}` : ""
                    } zł`
                  : "Любой"}
              </span>
            </label>

            {/* Inputs: От - До */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 uppercase">
                  От
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={minPrice}
                  onChange={(e) => handleMinPriceChange(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-bold text-slate-800 pl-7 pr-6 py-1.5 sm:py-1 rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-400">
                  zł
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 uppercase">
                  До
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={maxPrice}
                  onChange={(e) => handleMaxPriceChange(e.target.value)}
                  placeholder="20 000"
                  className="w-full min-h-[44px] sm:min-h-0 bg-white text-xs font-bold text-slate-800 pl-7 pr-6 py-1.5 sm:py-1 rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-400">
                  zł
                </span>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setMinPrice("");
                  setMaxPrice("");
                }}
                className={`min-h-[36px] sm:min-h-0 px-2 py-1 sm:px-1.5 sm:py-0.5 text-[10px] font-semibold rounded transition-colors cursor-pointer ${
                  !minPrice && !maxPrice
                    ? "bg-slate-800 text-white font-bold"
                    : "bg-white hover:bg-slate-100 text-slate-500 border border-slate-200"
                }`}
              >
                Любой
              </button>
              {[10000, 12000, 14000, 15000, 18000, 20000].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setMaxPrice(String(p))}
                  className={`min-h-[36px] sm:min-h-0 flex-1 py-1 sm:py-0.5 px-1.5 text-[10px] font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    maxPrice === String(p)
                      ? "bg-emerald-600 text-white font-bold"
                      : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"
                  }`}
                >
                  {p / 1000}k
                </button>
              ))}
            </div>
          </div>

          {/* Search Trigger Button */}
          <div className="lg:col-span-2 flex flex-col justify-end">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[44px] h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-500/25 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{isLoading ? "Поиск..." : "Найти туры"}</span>
            </button>
          </div>
        </div>

        {/* BOTTOM CONTROLS: LIVE REFRESH & SORTING */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[40px] sm:min-h-0">
            <input
              type="checkbox"
              checked={forceLive}
              onChange={(e) => setForceLive(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer shrink-0"
            />
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              Принудительный LIVE-запрос к Fly.pl
              <span className="text-[10px] text-slate-400 font-normal hidden sm:inline">
                (обратиться к живому скраперу прямо сейчас)
              </span>
            </span>
          </label>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-slate-400 font-semibold shrink-0">Сортировка:</span>
            <div className="relative flex-1 sm:flex-initial shrink-0">
              <select
                value={orderBy}
                onChange={(e) => setOrderBy(e.target.value)}
                className="appearance-none w-full sm:w-auto min-h-[44px] sm:min-h-0 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 pl-3.5 pr-10 py-2 sm:py-1.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer transition-colors"
              >
                <option value="price">Сначала дешёвые (цена ↑)</option>
                <option value="rating">По рейтингу TripAdvisor</option>
                <option value="deal_score">По выгодности (Deal Score)</option>
                <option value="discount">По величине скидки</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Авто-мониторинг цен */}
        {onSaveMonitor && (
          <div className="mt-3 p-3.5 sm:p-4 rounded-2xl bg-amber-50/80 border border-amber-200/90 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 border border-amber-200 shadow-2xs">
                <Radio className="w-5 h-5 text-amber-600 animate-pulse" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="font-black text-slate-900 text-sm">
                  Автоматический мониторинг цен по этому поиску
                </div>
                <p className="text-xs text-slate-600 font-medium leading-relaxed max-w-2xl">
                  Бот будет проверять чартеры и отели каждые 1–3 часа и пришлёт уведомление в Telegram, когда цена снизится.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
              <button
                type="button"
                onClick={onSaveMonitor}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm hover:shadow transition-all cursor-pointer whitespace-nowrap active:scale-[0.98]"
                title="Настроить авто-сканирование и Telegram-уведомления"
              >
                <BellRing className="w-4 h-4 text-white shrink-0" />
                <span>Отслеживать снижение цен</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
