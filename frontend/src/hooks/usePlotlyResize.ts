import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

type PlotlyRef = RefObject<HTMLElement | null>;
export type PlotlyRefInput = PlotlyRef | ReadonlyArray<PlotlyRef>;

interface PlotlyGlobal {
  Plots?: {
    resize?: (el: HTMLElement) => void;
  };
}

interface PlotlyWindow extends Window {
  Plotly?: PlotlyGlobal;
}

const RESIZE_DELAYS_MS = [40, 150, 350] as const;

function normalizeRefs(refs: PlotlyRefInput): ReadonlyArray<PlotlyRef> {
  return Array.isArray(refs) ? refs : [refs as PlotlyRef];
}

export function usePlotlyResize(
  refs: PlotlyRefInput,
  deps: ReadonlyArray<unknown> = []
): { triggerResize: () => void } {
  const refsRef = useRef<ReadonlyArray<PlotlyRef>>(normalizeRefs(refs));
  refsRef.current = normalizeRefs(refs);

  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    if (timersRef.current.length === 0) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const resizeNow = useCallback(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const plotlyResize = (window as PlotlyWindow).Plotly?.Plots?.resize;
    if (typeof plotlyResize !== "function") return;

    refsRef.current.forEach((ref) => {
      const el = ref.current;
      if (!el || !document.body.contains(el)) return;
      try {
        plotlyResize(el);
      } catch {
        // Ignore resize calls before Plotly initializes the plot element
      }
    });
  }, []);

  const triggerResize = useCallback(() => {
    if (typeof window === "undefined") return;
    clearTimers();
    RESIZE_DELAYS_MS.forEach((delay) => {
      const id = window.setTimeout(resizeNow, delay);
      timersRef.current.push(id);
    });
  }, [clearTimers, resizeNow]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    window.addEventListener("resize", triggerResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      const lastSizes = new WeakMap<Element, { width: number; height: number }>();

      observer = new ResizeObserver((entries) => {
        let shouldResize = false;
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width <= 0 || height <= 0) continue;
          const prev = lastSizes.get(entry.target);
          if (!prev || Math.abs(width - prev.width) > 1 || Math.abs(height - prev.height) > 1) {
            lastSizes.set(entry.target, { width, height });
            shouldResize = true;
          }
        }
        if (shouldResize) {
          triggerResize();
        }
      });

      refsRef.current.forEach((ref) => {
        if (ref.current) {
          observer?.observe(ref.current);
        }
      });
    }

    triggerResize();

    return () => {
      window.removeEventListener("resize", triggerResize);
      observer?.disconnect();
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerResize, clearTimers, ...deps]);

  return { triggerResize };
}
