/*
 * Small helper for demo data saved in the browser (localStorage).
 * Every page that reads the same store sees changes at once, also in other tabs.
 * Replace each store with the NestJS API when the backend is ready.
 */
export type LocalStore<T> = {
  getRaw: () => string | null;
  parse: (raw: string | null) => T;
  load: () => T;
  save: (value: T) => void;
  subscribe: (callback: () => void) => () => void;
};

export function createLocalStore<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => boolean
): LocalStore<T> {
  const event = `${key}-updated`;

  const parse = (raw: string | null): T => {
    if (!raw) return initial;

    try {
      const value: unknown = JSON.parse(raw);
      return isValid(value) ? (value as T) : initial;
    } catch {
      return initial;
    }
  };

  const getRaw = () => localStorage.getItem(key);

  return {
    getRaw,
    parse,
    load: () => (typeof window === "undefined" ? initial : parse(getRaw())),
    save: (value) => {
      localStorage.setItem(key, JSON.stringify(value));
      window.dispatchEvent(new Event(event));
    },
    subscribe: (callback) => {
      window.addEventListener(event, callback);
      window.addEventListener("storage", callback);
      return () => {
        window.removeEventListener(event, callback);
        window.removeEventListener("storage", callback);
      };
    },
  };
}