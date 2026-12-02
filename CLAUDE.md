# hamroauto-storefront (Hamro G&G Auto website)

Next.js (App Router) + Tailwind + shadcn/ui. Repo: AI-Biztech-Nepal/Hamro-GNG-Auto, branch `main`. Hosted on Hostinger,
rebuilds on every push to `main` (about 2 minutes). Never commit secrets: `.env*` stays in the host's settings.

## Where things come from
- Stock: public API `NEXT_PUBLIC_INVENTORY_API_URL` (Auto-Stock-Manager, `/api/public/vehicles`) through `src/lib/inventory-api.ts`.
- Chat: `src/components/chat/HanumanChat.tsx` -> same-origin relay `src/app/api/hanuman/route.ts` -> Hanuman server (HANUMAN_URL, HANUMAN_WEB_KEY).
- Contact numbers, name, map link: `src/lib/constants.ts` (CONTACT_INFO). Change numbers there only.

## Decisions already made (do not undo without asking the owner)
- Sold bikes show as SOLD with "sold N days ago", price hidden; only sales from 1 Nov 2026, kept 30 days (backend `storefront_sold.py`).
- The chat talks first, then shows: it never sends photo cards. It sends the link to that bike's page or the stock list.
- The chat needs a Google sign-in first (`ChatSignIn.tsx`); `/api/hanuman` returns 401 for messages without a session. The greeting voice stays silent until signed in.
- WhatsApp buttons use +977 9851076875 (`CONTACT_INFO.whatsapp`, with country code).
- Legal name: Hamro G&G auto Pvt. Ltd. (footer, privacy page, structured data).
- Inventory, sell and exchange pages need sign-in (`AuthGate.tsx`); the home page and a single bike page stay open so shared links work.
- Customer-facing chat text is Nepali (Devanagari); Roman Nepali and English are answered in kind by Hanuman, not by this site.

## Before you push
`npx tsc --noEmit` (the calendar.tsx errors already exist) and `npx next build` must pass. Push only what was asked.
