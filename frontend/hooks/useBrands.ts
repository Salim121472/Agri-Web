import { useMemo, useSyncExternalStore } from "react";

import {
  getStoredBrands,
  parseBrands,
  subscribeBrands,
} from "@/data/brands/brands";

/** Shared brands and manufacturers. Updates everywhere when a record changes. */
export function useBrands() {
  const raw = useSyncExternalStore(
    subscribeBrands,
    getStoredBrands,
    () => null
  );

  return useMemo(() => parseBrands(raw), [raw]);
}