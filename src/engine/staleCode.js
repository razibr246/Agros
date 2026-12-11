// Tells an error caused by out-of-date app files from a real fault in a page. After a new version is deployed, or the
// dev server rebuilds its packages while a tab is open, the tab can hold old files that no longer fit the new ones:
// a page's code cannot be fetched, or two copies of React meet and every hook fails. A fresh load fixes that, so the
// error screens reload once on their own (guarded, so a real fault never loops) and keep the person's saved work.

const STALE = [
  /dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /ChunkLoadError|Loading (CSS )?chunk \S+ failed/i,
  /Outdated Optimize Dep/i,
  /Invalid hook call/i,
  // two copies of React: the dispatcher is null, so the first hook a component calls throws
  /reading '(useState|useContext|useRef|useEffect|useLayoutEffect|useMemo|useReducer|useCallback|useId|useSyncExternalStore)'/,
  /is not a function.*\b(jsxDEV|jsx)\b/,
];

/** True when the error comes from app files that are out of date, not from a fault in the page itself. */
export function isStaleCodeError(error) {
  const msg = String(error?.message ?? error ?? '');
  return STALE.some((re) => re.test(msg));
}

/** True when the error is a page's code that could not be fetched over the network (offline, or the file is gone). */
export function isFetchError(error) {
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|Failed to fetch/i.test(String(error?.message ?? error ?? ''));
}

export const AUTO_RELOAD_KEY = 'agros.staleReloadAt';
export const AUTO_RELOAD_GAP_MS = 60_000;

/** Reload on its own only if it has not already done so in the last minute; otherwise show the screen and let the
 *  person choose, so a fault that a reload does not cure never turns into a reload loop. */
export function shouldAutoReload(lastAt, now = Date.now(), gap = AUTO_RELOAD_GAP_MS) {
  const t = Number(lastAt);
  return !Number.isFinite(t) || t <= 0 || now - t > gap;
}

/** The error as one short line for the "details" fold: name and message, no stack, capped. */
export function errorSummary(error, max = 300) {
  if (error == null) return '';
  const name = error?.name && error.name !== 'Error' ? `${error.name}: ` : '';
  const line = `${name}${String(error?.message ?? error)}`.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
