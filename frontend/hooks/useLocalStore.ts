import { useMemo, useSyncExternalStore } from "react";

import type { LocalStore } from "@/lib/localStore";

/** Reads a browser-saved store and re-renders when it changes. */
export function useLocalStore<T>(store: LocalStore<T>): T {
  const raw = useSyncExternalStore(store.subscribe, store.getRaw, () => null);
  return useMemo(() => store.parse(raw), [store, raw]);
}