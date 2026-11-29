import { useEffect, useRef } from "react";

interface OverlayStackEntry {
  id: symbol;
  onClose: () => void;
}

let activeScrollLockCount = 0;
let savedBodyOverflow: string | null = null;
const overlayStack: OverlayStackEntry[] = [];
let isKeydownListenerAttached = false;

function handleOverlayEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) {
    return;
  }
  const topOverlay = overlayStack[overlayStack.length - 1];
  if (!topOverlay) {
    return;
  }
  event.preventDefault();
  topOverlay.onClose();
}

function attachEscapeListenerIfNeeded(): void {
  if (typeof window === "undefined" || isKeydownListenerAttached || overlayStack.length === 0) {
    return;
  }
  window.addEventListener("keydown", handleOverlayEscape);
  isKeydownListenerAttached = true;
}

function detachEscapeListenerIfEmpty(): void {
  if (typeof window === "undefined" || !isKeydownListenerAttached || overlayStack.length > 0) {
    return;
  }
  window.removeEventListener("keydown", handleOverlayEscape);
  isKeydownListenerAttached = false;
}

/**
 * Locks `document.body.style.overflow` using a module-level reference count so
 * stacked modals/drawers closing out of order never prematurely restore scroll.
 * Optionally registers the overlay on a LIFO Escape-key stack so pressing Escape
 * closes only the top-most active overlay.
 */
export function useBodyScrollLock(isLocked: boolean, onEscapeClose?: () => void): void {
  const overlayIdRef = useRef<symbol | null>(null);
  if (overlayIdRef.current === null) {
    overlayIdRef.current = Symbol("overlay-scroll-lock");
  }

  const onEscapeCloseRef = useRef(onEscapeClose);
  onEscapeCloseRef.current = onEscapeClose;
  const hasEscapeHandler = typeof onEscapeClose === "function";

  useEffect(() => {
    if (!isLocked || typeof document === "undefined") {
      return;
    }

    if (activeScrollLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    activeScrollLockCount += 1;

    const overlayId = overlayIdRef.current!;
    if (hasEscapeHandler) {
      overlayStack.push({
        id: overlayId,
        onClose: () => onEscapeCloseRef.current?.(),
      });
      attachEscapeListenerIfNeeded();
    }

    return () => {
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow ?? "";
        savedBodyOverflow = null;
      }

      if (hasEscapeHandler) {
        const idx = overlayStack.findIndex((entry) => entry.id === overlayId);
        if (idx !== -1) {
          overlayStack.splice(idx, 1);
        }
        detachEscapeListenerIfEmpty();
      }
    };
  }, [isLocked, hasEscapeHandler]);
}
