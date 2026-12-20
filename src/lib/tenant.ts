/**
 * Everything that makes this website one customer's: names, address, numbers, map, and the addresses of the systems
 * behind it. The rest of the code reads it from here (see CONTACT_INFO in constants.ts) so a second customer is a second entry.
 *
 * Which entry is used: the site's own domain (SITE_URL host). A host that is not listed gets the default, Hamro G&G Auto.
 * Secrets (AUTH_SECRET, HANUMAN_WEB_KEY, ...) never belong here: they stay in the host's environment settings.
 */
export type Tenant = {
  id: string;
  domain: string;
  siteUrl: string;
  businessName: string;       // the shop's name as shown to visitors
  siteName: string;           // the name in the browser tab, install name and search results
  shortName: string;
  legalName: string;          // as on the registration certificate
  /** the name spelled for people to read in headings and search results */
  displayName: string;
  tagline: string;
  phone: string;              // local number, no country code
  whatsapp: string;           // with country code (wa.me)
  email: string;
  address: string;
  addressLocality: string;
  region: string;
  country: string;
  geo: { lat: number; lng: number };
  mapsLink: string;
  googlePlaceId: string;
  facebook: string;
  logoUrl: string;
  heroUrl: string;
  inventoryApi: string;       // the stock system's public address for this customer
  hanumanSite: string;        // the name Hanuman knows this website by
  chatSubtitle: string;       // the line under "Hanuman" in the chat header
  chatDownMessage: string;    // shown when Hanuman cannot answer
};

const HAMRO: Tenant = {
  id: 'hamro-gng-auto',
  domain: 'hamroauto.com.np',
  siteUrl: 'https://hamroauto.com.np',
  businessName: 'G&G AUTO Enterprises',
  siteName: 'G&G Auto Enterprises',
  shortName: 'G&G Auto',
  legalName: 'Hamro G&G auto Pvt. Ltd.',
  displayName: 'Hamro G&G Auto Enterprises',
  tagline: 'Second-hand bikes and scooters in Nayabasti, Boudha, Kathmandu — inspected, fixed-price, with genuine paperwork.',
  phone: '9714593625',
  whatsapp: '9779714593625',  // wa.me wants the country code; without +977 it dials a wrong number
  email: 'chandan9808027608@gmail.com',
  address: 'Nayabasti, Boudha',
  addressLocality: 'Kathmandu',
  region: 'Bagmati Province',
  country: 'NP',
  geo: { lat: 27.7114563, lng: 85.3689337 },  // showroom pin on Google Maps
  mapsLink: 'https://maps.app.goo.gl/HVmWQXMgEefpc5rP7',
  googlePlaceId: 'ChIJcRmLdk4b6zkRI2pToermlUw',
  facebook: 'https://www.facebook.com/hamrogngauto',
  logoUrl: '/logo-280.png',
  heroUrl: 'https://images.unsplash.com/photo-1622185135505-2d795003994a?q=80&w=1470&auto=format&fit=crop',
  inventoryApi: 'https://api.hamroauto.com.np',
  hanumanSite: 'hamroauto.com.np',
  chatSubtitle: 'G&G Auto को AI सहायक · नेपाली वा English',
  chatDownMessage: 'माफ गर्नुहोस्, अहिले जवाफ दिन सकिएन। कृपया 9714593625 मा फोन गर्नुहोस् वा केही बेरपछि फेरि लेख्नुहोस्।',
};

const TENANTS: Record<string, Tenant> = { [HAMRO.domain]: HAMRO };

/** The customer for a domain; unknown domains (preview builds, localhost) get the default. */
export function tenantFor(host?: string): Tenant {
  const h = (host || '').toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '');
  return TENANTS[h] ?? HAMRO;
}

/** This build's customer: the host of NEXT_PUBLIC_SITE_URL, or the default. */
export const TENANT: Tenant = tenantFor(
  (() => {
    try {
      return new URL(process.env.NEXT_PUBLIC_SITE_URL || HAMRO.siteUrl).host;
    } catch {
      return HAMRO.domain;
    }
  })(),
);
