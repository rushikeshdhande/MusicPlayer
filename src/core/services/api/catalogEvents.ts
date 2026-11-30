import { useEffect, useState } from "react";

// ── Internal state ──────────────────────────────────────────
let version = 0;
const listeners = new Set<() => void>();

// Re-entrancy guard: prevents infinite loops if any subscriber
// calls notifyCatalogChanged() from inside its own render/effect.
let notifying = false;
let pendingNotify = false;

// ── Public API ──────────────────────────────────────────────
export function notifyCatalogChanged() {
  // If we're already notifying, coalesce this call into a single
  // deferred pass. This breaks the "notify → re-render → notify" loop.
  if (notifying) {
    pendingNotify = true;
    return;
  }

  notifying = true;
  try {
    version += 1;
    listeners.forEach((listener) => {
      try {
        listener();
      } catch (e) {
        // One bad listener should never break the whole pass
        console.warn("[catalogEvents] listener threw:", e);
      }
    });
  } finally {
    notifying = false;

    if (pendingNotify) {
      pendingNotify = false;
      // Defer to next tick so React finishes the current render
      // before we notify again. Guarantees no synchronous recursion.
      setTimeout(() => notifyCatalogChanged(), 0);
    }
  }
}

export function useCatalogVersion() {
  const [, setV] = useState(0);

  useEffect(() => {
    const listener = () => setV(version);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return version;
}