import React from "react";

interface DealScoreLegendProps {
  isLastMinute?: boolean;
}

export const DealScoreLegend: React.FC<DealScoreLegendProps> = ({ isLastMinute = false }) => {
  const legendContent = isLastMinute ? (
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
  );

  return (
    <>
      {/* Deal Score Legend: collapsible on <640px, expanded on >=640px */}
      <details className="sm:hidden deal-legend bg-slate-50 border border-slate-200/90 rounded-2xl p-3 text-xs text-slate-700 leading-relaxed shadow-2xs group">
        <summary className="font-bold text-slate-900 cursor-pointer select-none flex items-center justify-between gap-2 min-h-[36px] list-none">
          <span>ℹ️ {isLastMinute ? "Статусы горящих туров" : "Как читать Deal Score"}</span>
          <span className="text-[11px] font-semibold text-blue-600 group-open:hidden">Показать</span>
          <span className="text-[11px] font-semibold text-slate-500 hidden group-open:inline">Скрыть</span>
        </summary>
        <div className="mt-2 pt-2 border-t border-slate-200/70">
          {legendContent}
        </div>
      </details>

      <div className="hidden sm:block deal-legend bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 text-xs text-slate-700 leading-relaxed shadow-2xs">
        <strong className="text-slate-900 font-bold">
          {isLastMinute ? "Статусы горящих туров:" : "Как читать Deal Score:"}
        </strong>{" "}
        {legendContent}
      </div>
    </>
  );
};
