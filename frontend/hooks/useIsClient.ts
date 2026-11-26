import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Returns false during server render / hydration and true in the browser.
 * Use it before reading sessionStorage or localStorage instead of
 * calling setState inside useEffect.
 */
export function useIsClient() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
