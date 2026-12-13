// Which bikes this browser has been shown, so that on the next visit the home page leads with others. Kept in the
// browser only; the inventory page is not affected.
const KEY = 'hamro_seen';
const VISIT = 'hamro_seen_visit';

/** Bike id to the time it was last shown. */
export type Seen = Record<string, number>;

function read(store: Storage, key: string): Seen | null {
  try {
    const value = JSON.parse(store.getItem(key) || 'null');
    return value && typeof value === 'object' ? (value as Seen) : null;
  } catch {
    return null;
  }
}

/**
 * What had been seen when this visit began. It stays the same for the whole visit, so the rows do not move about
 * when someone opens a bike and comes back.
 */
export function seenBeforeThisVisit(): Seen {
  try {
    const kept = read(sessionStorage, VISIT);
    if (kept) return kept;
    const seen = read(localStorage, KEY) ?? {};
    sessionStorage.setItem(VISIT, JSON.stringify(seen));
    return seen;
  } catch {
    return {};
  }
}

export function markSeen(id: string) {
  try {
    const seen = read(localStorage, KEY) ?? {};
    seen[id] = Date.now();
    const newest = Object.entries(seen).sort((a, b) => b[1] - a[1]).slice(0, 600);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    // storage is off or full: the page just shows the usual order
  }
}

/** Never seen first (in the order given), then the ones seen longest ago. */
export const unseenFirst = <T extends { id: string }>(list: T[], seen: Seen): T[] =>
  [...list].sort((a, b) => (seen[a.id] ?? 0) - (seen[b.id] ?? 0));
