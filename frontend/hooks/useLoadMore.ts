import { useEffect, useRef } from "react";

/**
 * Loads the next page when the end of a list comes near the screen.
 * Put the returned ref on an empty element after the list.
 */
export function useLoadMore(canLoad: boolean, loadMore: () => void) {
  const endRef = useRef<HTMLDivElement>(null);

  // Runs again after each page: when the end is still on the screen, the next page follows at once.
  useEffect(() => {
    const end = endRef.current;
    if (!end || !canLoad) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadMore();
      },
      { rootMargin: "600px" }
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [canLoad, loadMore]);

  return endRef;
}