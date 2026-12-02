import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { clientIp, rateLimited } from '@/lib/rate-limit';
import { SESSION_COOKIE, readSession } from '@/lib/session';
import { TENANT } from '@/lib/tenant';

/**
 * Same-origin relay for the Hanuman chat button. The key that lets this site talk to Hanuman stays on the
 * server (HANUMAN_WEB_KEY); the browser only ever talks to this route.
 *   POST { visitor, text }           -> Hanuman's reply: text, bike cards and photos
 *   POST { visitor, after, poll: 1 } -> replies a person wrote from the portal since message `after`
 *   POST { visitor, greet: 1 }       -> the spoken greeting for this visitor (welcome back, by name if known)
 * A visitor who is signed in with Google is known to Hanuman by name (and by mobile number once they have added it): the
 * server reads the signed session cookie, so the browser cannot claim someone else's name. Their visitor id then comes
 * from their Google account, not from the browser, so Hanuman knows them again on a new phone. The email is never sent.
 */
// Hanuman's public address (not a secret). HANUMAN_URL overrides it. Hanuman accepts this site's server by its own
// address; HANUMAN_WEB_KEY, when the host provides it, is sent as well.
const DEFAULT_HANUMAN_URL = 'https://ais-mac-mini.tail8afa73.ts.net:8443';
const hanumanUrl = () => (process.env.HANUMAN_URL || DEFAULT_HANUMAN_URL).trim().replace(/\/$/, '');
const hanumanKey = () => (process.env.HANUMAN_WEB_KEY || '').trim();
export const dynamic = 'force-dynamic';
const SITE = TENANT.hanumanSite;

const schema = z.object({
  visitor: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  text: z.string().trim().min(1).max(500).optional(),
  bike: z.string().regex(/^[A-Za-z0-9-]{1,64}$/).optional(),
  // a voice message: base64 of the recording, up to about 2 MB (a minute of speech is far less)
  audio: z.string().max(2_800_000).regex(/^[A-Za-z0-9+/=]+$/).optional(),
  after: z.number().int().min(0).optional(),
  poll: z.literal(1).optional(),
  greet: z.literal(1).optional(),
  retry: z.literal(1).optional(),      // the same page load asking again for the greeting (its voice was still being made)
  voice: z.string().trim().min(1).max(600).optional(),      // a reply the page just showed: asks for it in Sagar's voice
});

/** Whether the chat button should show: only when this server can reach Hanuman. */
export async function GET() {
  return NextResponse.json({ ready: Boolean(hanumanUrl()) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  const HANUMAN_URL = hanumanUrl();
  const HANUMAN_WEB_KEY = hanumanKey();
  if (!HANUMAN_URL) return NextResponse.json({ error: 'chat is not set up' }, { status: 503 });
  const ip = clientIp(request);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 3_000_000) return new NextResponse(null, { status: 413 });
    body = schema.safeParse(JSON.parse(raw));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!body.success || (!body.data.poll && !body.data.greet && !body.data.text && !body.data.bike && !body.data.audio && !body.data.voice)) {
    return new NextResponse(null, { status: 400 });
  }
  const { text, after, poll, bike, audio, greet, voice, retry } = body.data;
  const user = readSession(request.cookies.get(SESSION_COOKIE)?.value);
  // the chat is for people signed in with Google: Hanuman knows them by name and again on a new phone
  if (!user && !greet && !poll) return NextResponse.json({ error: 'signin' }, { status: 401 });
  const visitor = user ? 'g-' + createHash('sha256').update(user.sub).digest('hex').slice(0, 32) : body.data.visitor;
  const person = user
    ? {
        name: (user.name || '').replace(/[^\p{L}\p{M}\s.'-]/gu, '').trim().slice(0, 60),
        phone: (user.phone || '').replace(/\D/g, '').slice(-10),
        device: body.data.visitor,      // this browser's own id: Hanuman remembers the pair, so a request without the sign-in is still known
      }
    : {};
  const headers = { 'Content-Type': 'application/json', 'X-Visitor-IP': ip, ...(HANUMAN_WEB_KEY ? { 'X-Web-Key': HANUMAN_WEB_KEY } : {}) };
  if (greet) {
    // asked once per page load; a missing greeting is fine (the chat falls back to its own recording)
    if (rateLimited(`hanuman:greet:${ip}`, 30, 10 * 60_000)) return NextResponse.json({ audio: '' });
    try {
      const res = await fetch(`${HANUMAN_URL}/web/greeting`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ site: SITE, visitor, retry: Boolean(retry), ...person }),
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      });
      return NextResponse.json(res.ok ? await res.json() : { audio: '' }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return NextResponse.json({ audio: '' });
    }
  }
  if (voice) {
    // the written reply is already on screen; the clip follows. A missing clip is fine: the words are the answer
    if (rateLimited(`hanuman:voice:${ip}`, 60, 10 * 60_000)) return NextResponse.json({ audio: '' });
    try {
      const res = await fetch(`${HANUMAN_URL}/web/voice`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ site: SITE, visitor, text: voice }),
        signal: AbortSignal.timeout(60_000),
        cache: 'no-store',
      });
      return NextResponse.json(res.ok ? await res.json() : { audio: '' }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return NextResponse.json({ audio: '' });
    }
  }
  if (rateLimited(`hanuman:${poll ? 'poll' : 'chat'}:${ip}`, poll ? 60 : 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'too many messages' }, { status: 429 });
  }
  try {
    const res = await fetch(`${HANUMAN_URL}/web/${poll ? 'replies' : 'chat'}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(poll ? { site: SITE, visitor, after: after ?? 0 } : { site: SITE, visitor, text, bike, audio, ...person }),
      // a spoken reply is made in Sagar's voice before it comes back: allow it time
      signal: AbortSignal.timeout(poll ? 10_000 : audio ? 90_000 : 45_000),
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ error: 'busy' }, { status: res.status === 429 ? 429 : 502 });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ error: 'offline' }, { status: 502 });
  }
}
