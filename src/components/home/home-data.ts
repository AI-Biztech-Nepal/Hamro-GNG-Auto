import type { Vehicle } from '@/types/vehicle';
import { unseenFirst, type Seen } from '@/lib/seen-bikes';

/** Quick filters above the rails. Each one narrows every rail on the page at once. */
export const FILTERS = [
  { id: 'all', label: 'All Bikes & Scooters' },
  { id: 'under-1l', label: 'Under NPR 1 Lakh' },
  { id: 'under-1-5l', label: 'Under NPR 1.5 Lakh' },
  { id: 'under-2l', label: 'Under NPR 2.0 Lakh' },
  { id: 'scooters', label: 'Scooters Only' },
  { id: 'commuter', label: '125cc - 160cc Commuter' },
  { id: 'recent', label: 'Recently Listed' },
] as const;

export type FilterId = (typeof FILTERS)[number]['id'];

/** The first price row, and the "under 1 lakh" filter, hold bikes at or under this price. */
export const BUDGET_CAP = 100000;
export const MID_CAP = 150000;
export const UPPER_CAP = 200000;

const DAY = 24 * 60 * 60 * 1000;
export const daysOld = (v: Vehicle) => (Date.now() - new Date(v.created_at).getTime()) / DAY;

export function matchesFilter(v: Vehicle, filter: FilterId): boolean {
  switch (filter) {
    case 'under-1l': return v.price > 0 && v.price <= BUDGET_CAP;
    case 'under-1-5l': return v.price > 0 && v.price <= MID_CAP;
    case 'under-2l': return v.price > 0 && v.price <= UPPER_CAP;
    case 'scooters': return v.type === 'scooter';
    case 'commuter': return v.engine_cc != null && v.engine_cc >= 125 && v.engine_cc <= 160;
    case 'recent': return daysOld(v) <= 14;
    default: return true;
  }
}

export type Badge = 'Most Viewed' | 'Lowest Price' | 'Fresh Arrival';

const newestFirst = (a: Vehicle, b: Vehicle) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

/** The first price row ends here; each row after it covers the next BAND_STEP. */
export const BAND_STEP = 50000;
const RAIL_SIZE = 12;
const ROW_AT_LEAST = 4;
/** Above this price there is one row, "More than 2.5 lakh", instead of further 50k steps. */
const OPEN_FROM = 250000;
/** Above this price a vehicle is in the Premium series, not in a price row. */
export const PREMIUM_FROM = 400000;
/** How long a bike counts as a fresh arrival. */
export const FRESH_DAYS = 30;

const lakh = (n: number) => `${n / 100000} lakh`;

export type Band = { min: number; max: number; title: string; bikes: Vehicle[] };

/**
 * The home page rows, built from the real stock. Only vehicles with a photo appear (photoless ones are kept off the
 * homepage until staff add one).
 *  - Most popular: ranked by how often each bike's page was opened in the last 30 days.
 *  - Price rows: under 1 lakh, then 1 to 1.5, 1.5 to 2, 2 to 2.5 and one row for more than 2.5 lakh. A bike is in one of them only.
 *  - Premium series: everything above PREMIUM_FROM, all of it.
 *  - Scooters and bikes: newest first.
 * In every row the bikes this visitor has not been shown yet come first (`seen`), and a bike already in a row above
 * is left out of the ones below, unless that would leave the row with fewer than four.
 */
export function buildRails(all: Vehicle[], seen: Seen = {}) {
  const list = all.filter(v => v.has_photos && v.status !== 'sold');
  const newest = [...list].sort(newestFirst);
  const priced = list.filter(v => v.price > 0).sort((a, b) => a.price - b.price);

  const shown = new Set<string>();
  const take = (pool: Vehicle[]) => {
    const others = unseenFirst(pool.filter(v => !shown.has(v.id)), seen).slice(0, RAIL_SIZE);
    // a row of one or two looks broken, so it is filled up with bikes from the rows above
    const again = unseenFirst(pool.filter(v => shown.has(v.id)), seen).slice(0, Math.max(0, ROW_AT_LEAST - others.length));
    const row = [...others, ...again];
    row.forEach(v => shown.add(v.id));
    return row;
  };

  const viewed = list
    .filter(v => (v.view_count ?? 0) > 0)
    .sort((a, b) => (b.view_count ?? 0) - (a.view_count ?? 0) || newestFirst(a, b));
  const popular = take(viewed);

  const bands: Band[] = [];
  const top = priced.length ? priced[priced.length - 1].price : 0;
  for (let min = 0, max = BUDGET_CAP; min < Math.min(top, OPEN_FROM); min = max, max += BAND_STEP) {
    const pool = priced.filter(v => v.price > min && v.price <= max);
    if (!pool.length) continue;
    bands.push({ min, max, title: min ? `NPR ${min / 100000} to ${lakh(max)}` : `Under NPR ${lakh(max)}`, bikes: take(pool) });
  }

  const over = priced.filter(v => v.price > OPEN_FROM && v.price <= PREMIUM_FROM);
  if (over.length) bands.push({ min: OPEN_FROM, max: PREMIUM_FROM, title: `More than NPR ${lakh(OPEN_FROM)}`, bikes: take(over) });

  const premium = unseenFirst(priced.filter(v => v.price > PREMIUM_FROM), seen);
  premium.forEach(v => shown.add(v.id));

  // The newest scooters and bikes: the rails that lead to the second hand scooter / bike pages.
  const scooters = take(newest.filter(v => v.type === 'scooter'));
  const bikes = take(newest.filter(v => v.type === 'bike'));

  const badges = new Map<string, Badge>();
  viewed.slice(0, 3).forEach(v => badges.set(v.id, 'Most Viewed'));
  newest.filter(v => daysOld(v) <= 7).forEach(v => { if (!badges.has(v.id)) badges.set(v.id, 'Fresh Arrival'); });
  priced.filter(v => v.price <= BUDGET_CAP).slice(0, 3).forEach(v => { if (!badges.has(v.id)) badges.set(v.id, 'Lowest Price'); });

  return { popular, bands, premium, scooters, bikes, badges, total: list.length };
}

/** "1,65,000" style, matching how prices are written elsewhere on the site. */
export const formatNpr = (n: number) => `NPR ${n.toLocaleString('en-IN')}`;
/** "Sold today", "Sold yesterday", "Sold 5 days ago"; just "Sold" when the date is not known. */
export const soldLabel = (days: number | null | undefined) =>
  days == null ? 'Sold' : days === 0 ? 'Sold today' : days === 1 ? 'Sold yesterday' : `Sold ${days} days ago`;
