import { useMemo } from "react";

import { normalizeSettings, settingsStore } from "@/data/settings/businessSettings";
import { useLocalStore } from "@/hooks/useLocalStore";

/** Current business settings. Re-renders when the Owner saves new settings. */
export function useBusinessSettings() {
  const saved = useLocalStore(settingsStore);
  return useMemo(() => normalizeSettings(saved), [saved]);
}