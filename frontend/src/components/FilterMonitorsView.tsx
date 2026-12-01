import React, { useState, useEffect } from "react";
import { Radio, RefreshCw, Plus, ExternalLink, Clock, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";
import { getFilterMonitors, runMonitorNow, createCustomMonitor } from "../services/api";
import { LoadingSpinner } from "./common/LoadingSpinner";
import { ResponsiveModal } from "./common/ResponsiveModal";

interface MonitorItem {
  id: string;
  group_id: string;
  title: string;
  subtitle?: string;
  destination: string;
  target_url: string;
  is_active: boolean;
  is_hourly: boolean;
  last_scraped_at?: string;
  last_offers_count: number;
  last_min_price_pln?: number;
  last_status: string;
  created_by: string;
}

interface Props {
  onSelectMonitor: (monitor: MonitorItem) => void;
}

export const FilterMonitorsView: React.FC<Props> = ({ onSelectMonitor }) => {
  const [monitors, setMonitors] = useState<MonitorItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<string>("all");
  const [runningId, setRunningId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form state
  const [newTitle, setNewTitle] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newDest, setNewDest] = useState("turkey");
  const [newUrl, setNewUrl] = useState("");

  const loadMonitors = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await getFilterMonitors();
      setMonitors(data);
    } catch (err: any) {
      console.error("Failed to load monitors:", err);
      setLoadError(err?.message || "Не удалось загрузить список радаров");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMonitors();
  }, []);

  const handleRunNow = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRunningId(id);
    try {
      await runMonitorNow(id);
      await loadMonitors();
    } catch (err: any) {
      alert("Ошибка запуска скрапинга: " + err.message);
    } finally {
      setRunningId(null);
    }
  };

  const handleCreateMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newUrl) {
      alert("Заполните название и URL с Fly.pl");
      return;
    }

    try {
      await createCustomMonitor({
        title: newTitle,
        subtitle: newSubtitle || "Пользовательский фильтр",
        destination: newDest,
        target_url: newUrl,
      });
      setIsAddModalOpen(false);
      setNewTitle("");
      setNewSubtitle("");
      setNewUrl("");
      await loadMonitors();
    } catch (err: any) {
      alert("Ошибка создания: " + err.message);
    }
  };

  const filteredMonitors = monitors.filter((m) => {
    if (activeGroup === "all") return true;
    if (activeGroup === "lastminute") {
      return m.group_id === "lastminute" || m.id?.includes("lastminute");
    }
    if (activeGroup === "cyprus") {
      return m.group_id === "cyprus" || m.id?.includes("cyprus");
    }
    return m.group_id === activeGroup;
  });

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-3xl border border-slate-200 shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-3 w-3 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              24/7 МОНИТОРИНГ ЗАДАННЫХ ФИЛЬТРОВ
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Автоматический почасовой опрос заданных когорт (Турция 7-10, Египет, Греция, Раннее бронирование) с фиксацией динамики в БД
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 justify-center px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Добавить фильтр</span>
          </button>
          <button
            type="button"
            onClick={loadMonitors}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors flex items-center justify-center cursor-pointer"
            title="Обновить статусы"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-blue-600" : ""}`} />
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
        {[
          { id: "all", label: `Все фильтры (${monitors.length})` },
          { id: "lastminute", label: "⚡ Горящие (0–4 дня)" },
          { id: "turkey", label: "🇹🇷 Турция" },
          { id: "egypt", label: "🇪🇬 Египет" },
          { id: "greece", label: "🇬🇷 Греция" },
          { id: "cyprus", label: "🇨🇾 Кипр" },
          { id: "early_booking", label: "🏷️ Раннее бронирование 2027" },
          { id: "arbitrage", label: "🇩🇪 Немецкий арбитраж" },
          { id: "custom", label: "✨ Мои фильтры" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveGroup(tab.id)}
            className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeGroup === tab.id
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Monitors Grid */}
      {loadError ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-rose-700 text-xs font-bold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadMonitors}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Повторить
          </button>
        </div>
      ) : isLoading && monitors.length === 0 ? (
        <LoadingSpinner
          variant="card"
          size="lg"
          label="Загрузка списка 24/7 мониторов..."
          description="Получение актуальных статусов 22 канонических поисковых фильтров"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMonitors.map((m) => {
          const isRunning = runningId === m.id;
          return (
            <div
              key={m.id}
              onClick={() => onSelectMonitor(m)}
              className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {m.group_id}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Почасовой 24/7</span>
                  </div>
                </div>

                <h3 className="font-extrabold text-slate-900 text-sm group-hover:text-blue-600 transition-colors">
                  {m.title}
                </h3>
                {m.subtitle && (
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {m.subtitle}
                  </p>
                )}
              </div>

              <div className="mt-5 pt-3.5 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-600 mb-3">
                  <span className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="w-3 h-3" />
                    {m.last_scraped_at ? new Date(m.last_scraped_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Не запускался"}
                  </span>
                  <span className="font-bold text-slate-800">
                    {m.last_offers_count > 0 ? `${m.last_offers_count} отелей` : "База готова"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMonitor(m);
                    }}
                    className="flex-1 min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors text-center cursor-pointer"
                  >
                    Открыть офферы
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleRunNow(m.id, e)}
                    disabled={isRunning}
                    className="min-h-[44px] sm:min-h-0 py-2 px-3 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    title="Запустить опрос Fly.pl прямо сейчас"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? "animate-spin text-blue-600" : ""}`} />
                    <span>{isRunning ? "Скрапинг..." : "Скрап"}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        </div>
      )}

      {/* Add Custom Monitor Modal */}
      <ResponsiveModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Добавить свой фильтр на почасовой мониторинг"
        subtitle="Вставьте поисковую ссылку с сайта Fly.pl с нужными вам датами, курортами и составом семьи."
      >
        <form onSubmit={handleCreateMonitor} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Название фильтра</label>
            <input
              type="text"
              placeholder="например: Турция • Кемер 5* • Отпуск в июне"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full min-h-[44px] text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Описание / Заметка</label>
            <input
              type="text"
              placeholder="например: 2 взрослых + ребенок 6 лет • Первая линия"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              className="w-full min-h-[44px] text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Направление</label>
            <select
              value={newDest}
              onChange={(e) => setNewDest(e.target.value)}
              className="w-full min-h-[44px] text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="turkey">Турция</option>
              <option value="egypt">Египет</option>
              <option value="greece">Греция</option>
              <option value="spain">Испания</option>
              <option value="cyprus">Кипр</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">URL поиска с Fly.pl</label>
            <input
              type="url"
              placeholder="https://fly.pl/szukaj-wycieczek/?..."
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              className="w-full min-h-[44px] text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              Поставить на мониторинг 24/7
            </button>
          </div>
        </form>
      </ResponsiveModal>
    </div>
  );
};

