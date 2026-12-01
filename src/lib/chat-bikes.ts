/**
 * The bikes a Hanuman chat reply is about, so the website can show them itself: photos become one tile per bike that
 * opens the bike's own page, and a reply about a single bike can switch the page to it.
 */
type Card = { id?: string; title: string; subtitle?: string; image_url?: string; buttons?: { url: string; title: string }[] };
export type BikeReply = { text?: string; cards?: Card[]; image?: string; audio?: string };

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PHOTO = new RegExp(`/vehicles/(${ID})/photos/`, 'i');
const PAGE = new RegExp(`/inventory/(${ID})`, 'gi');
const WHOLE = new RegExp(`^${ID}$`, 'i');

export const bikePath = (id: string) => `/inventory/${id}`;
export const TILE_TITLE = 'फोटो र पूरा विवरण';

/** A bike's photos become one tile that opens its page. A bike already shown as a card needs no tile; other pictures stay. */
export function photosAsBikes<T extends BikeReply>(replies: T[]): (T | { cards: Card[] })[] {
  const shown = new Set(replies.flatMap((r) => r.cards?.map((c) => c.id) ?? []));
  const out: (T | { cards: Card[] })[] = [];
  for (const r of replies) {
    const id = r.image?.match(PHOTO)?.[1];
    if (!id) {
      out.push(r);
    } else if (!shown.has(id)) {
      shown.add(id);
      const url = bikePath(id);
      out.push({ ...r, image: undefined, cards: [{ id, title: TILE_TITLE, image_url: r.image, buttons: [{ url, title: TILE_TITLE }] }] });
    }
  }
  return out;
}

/** The bike's id when the whole reply (photos, cards, links) is about exactly one bike, else null. */
export function onlyBike(replies: BikeReply[]): string | null {
  const ids = new Set<string>();
  for (const r of replies) {
    const photo = r.image?.match(PHOTO)?.[1];
    if (photo) ids.add(photo.toLowerCase());
    for (const c of r.cards ?? []) if (c.id && WHOLE.test(c.id)) ids.add(c.id.toLowerCase());
    for (const m of (r.text ?? '').matchAll(PAGE)) ids.add(m[1].toLowerCase());
  }
  return ids.size === 1 ? [...ids][0] : null;
}

/** Pages where switching to a bike loses nothing: never pull someone away from a form they are filling in. */
export const mayFollow = (path: string) => path === '/' || /^\/(inventory|second-hand-)/.test(path);

const rupees = (s: string) => Number(s.replace(/,/g, ''));
const kindOf = (s: string) =>
  /bikes and scooters|बाइक र स्कुटर/.test(s) ? null : /scooters|स्कुटर/.test(s) ? 'scooter' : /bikes|बाइक/.test(s) ? 'bike' : null;

/**
 * The inventory page that shows what a list reply is about ("scooters up to Rs 50,000"), read from the heading
 * Hanuman puts on its stock lists, in English or Nepali. Null for any other reply.
 */
export function stockView(replies: BikeReply[]): string | null {
  for (const r of replies) {
    const head = (r.text ?? '').split('\n')[0].trim();
    let min = 0;
    let max = 0;
    let cheapest = false;
    let m: RegExpMatchArray | null;
    if ((m = head.match(/^Our .+ between Rs ([\d,]+) and Rs ([\d,]+):$/))) [min, max] = [rupees(m[1]), rupees(m[2])];
    else if ((m = head.match(/^Our .+ up to Rs ([\d,]+):$/))) max = rupees(m[1]);
    else if ((m = head.match(/^Our .+ above Rs ([\d,]+):$/))) min = rupees(m[1]);
    else if (/^Our lowest priced .+:$/.test(head)) cheapest = true;
    else if ((m = head.match(/^रु ([\d,]+) देखि रु ([\d,]+) सम्मका .+ यी हुन्:$/))) [min, max] = [rupees(m[1]), rupees(m[2])];
    else if ((m = head.match(/^रु ([\d,]+) मुनि यी .+ छन्:$/))) max = rupees(m[1]);
    else if ((m = head.match(/^रु ([\d,]+) माथि यी .+ छन्:$/))) min = rupees(m[1]);
    else if (/^हाम्रो सबैभन्दा कम मूल्यका .+ यी हुन्:$/.test(head)) cheapest = true;
    else continue;
    const query = new URLSearchParams();
    const kind = kindOf(head);
    if (kind) query.set('type', kind);
    if (min) query.set('min', String(min));
    if (max) query.set('max', String(max));
    query.set('sort', cheapest || max ? (cheapest ? 'price-low' : 'price-high') : 'price-low');
    return `/inventory?${query}`;
  }
  return null;
}
