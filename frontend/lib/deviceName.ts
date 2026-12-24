/** The order matters: Edge and Opera also call themselves "Chrome", and Chrome also calls itself "Safari". */
const browsers: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/OPR|Opera/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];

/** Android also calls itself "Linux", and iPhones mention "Mac OS X". */
const systems: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/CrOS/, "Chromebook"],
  [/Linux/, "Linux"],
];

/** "Mozilla/5.0 (Windows NT 10.0…) Chrome/…" → "Chrome on Windows". */
export function getDeviceName(userAgent: string | null) {
  const browser = browsers.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];
  const system = systems.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];

  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? "Unknown device";
}