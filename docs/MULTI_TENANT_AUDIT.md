# What is Hamro-specific in this site (audit, 2 Dec 2026)

Goal: one website app serving many customers, each described by a config (by domain), with Hamro G&G the first.
Counts are from a text search of `src/` and `public/`; no code was changed.

## 1. Words and facts written into pages (31 files)
Company name "G&G / Hamro" appears in 31 files (about 72 places); the address "Boudha / Nayabasti / Everest petrol pump" in 18
files (34 places). Folders most affected: offers, layout, inventory, home, about, book-service, landing, terms, services, sell,
`src/ai/flows`, chat. Needs: a config with name, legal name, tagline, address, hours, about text, services, team.

## 2. Constants
- `src/lib/constants.ts`: phone 9860087161, WhatsApp 9779851076875, email, address, map pin 27.7114563 / 85.3689337, map link,
  Google place id (reviews). Already one place; needs to become per-customer.
- 2 files hold the phone number outside constants.ts; 1 file holds a WhatsApp number; 1 holds the owner's email.

## 3. Addresses of other systems (7 files default to https://api.hamroauto.com.np)
`NEXT_PUBLIC_INVENTORY_API_URL` falls back to Hamro's stock API in inventory-api, leads, auth/google, offers, ContactGate,
VisitBeacon. Hanuman's address `ais-mac-mini...` is the default in `api/hanuman/route.ts`. Needs: per-customer API base + key.

## 4. Environment per customer
NEXT_PUBLIC_GOOGLE_CLIENT_ID, AUTH_SECRET, REVALIDATE_SECRET, HANUMAN_URL, HANUMAN_WEB_KEY, GOOGLE_PLACES_API_KEY,
NEXT_PUBLIC_GA_ID, NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_GSC_VERIFICATION. One value each today; a multi-customer host needs one set per domain.

## 5. Look and brand
`public/` logo, mark, og image, hero photos, team photos, brand logos, welcome popup, Hanuman greeting recording (Sagar's voice);
`tailwind.config.ts` / `globals.css` colours (the maroon); `manifest.ts`, icons.

## 6. Hamro-only pages
second-hand-bikes-nepal, second-hand-scooters-nepal (Nepal wording), book-service, offers (Dashain), exchange, sell: keep as optional
features switched by config.

## 7. Not site code
Stock system (Auto-Stock-Manager) and Hanuman already have a tenant concept or can get one: the stock API needs a tenant id.

## Size
About 40-50 files to touch, mostly replacing text with config values. First step: one `tenant` config object (read by domain)
holding sections 1-3 and 5; then sections 4 and 6; then the host (one server, many domains).
