import { useMemo, useSyncExternalStore } from "react";

import {
  getStoredCategories,
  parseCategories,
  subscribeCategories,
} from "@/data/categories/categories";

/** Shared category list. Updates everywhere (admin, product form, website) when it changes. */
export function useCategories() {
  const raw = useSyncExternalStore(
    subscribeCategories,
    getStoredCategories,
    () => null
  );

  return useMemo(() => parseCategories(raw), [raw]);
}