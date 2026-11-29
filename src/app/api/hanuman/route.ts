import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { clientIp, rateLimited } from '@/lib/rate-limit';

/**
 * Same-origin relay for the Hanuman chat button. The key that lets this site talk to Hanuman stays on the
 * server (HANUMAN_WEB_KEY); the browser only ever talks to this route.
 *   POST { visitor, text }           -> Hanuman's reply: text, bike cards and photos
 *   POST { visitor, after, poll: 1 } -> replies a person wrote from the portal since message `after`
 */
// Hanuman's public address (not a secret). HANUMAN_URL overrides it. Hanuman accepts this site's server by its own
// address; HANUMAN_WEB_KEY, when the host provides it, is sent as well.
const DEFAULT_HANUMAN_URL = 'https://ais-mac-mini.tail8afa73.ts.net:8443';
const hanumanUrl = () => (process.env.HANUMAN_URL || DEFAULT_HANUMAN_URL).trim().replace(/\/$/, '');
const hanumanKey = () => (process.env.HANUMAN_WEB_KEY || '').trim();
export const dynamic = 'force-dynamic';
const SITE = 'hamroauto.com.np';

const schema = z.object({
  visitor: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  text: z.string().trim().min(1).max(500).optional(),
  after: z.number().int().min(0).optional(),
  poll: z.literal(1).optional(),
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
    body = schema.safeParse(JSON.parse(await request.text()));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!body.success || (!body.data.poll && !body.data.text)) return new NextResponse(null, { status: 400 });
  const { visitor, text, after, poll } = body.data;
  if (rateLimited(`hanuman:${poll ? 'poll' : 'chat'}:${ip}`, poll ? 60 : 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'too many messages' }, { status: 429 });
  }
  try {
    const res = await fetch(`${HANUMAN_URL}/web/${poll ? 'replies' : 'chat'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Visitor-IP': ip, ...(HANUMAN_WEB_KEY ? { 'X-Web-Key': HANUMAN_WEB_KEY } : {}) },
      body: JSON.stringify(poll ? { site: SITE, visitor, after: after ?? 0 } : { site: SITE, visitor, text }),
      signal: AbortSignal.timeout(poll ? 10_000 : 45_000),
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ error: 'busy' }, { status: res.status === 429 ? 429 : 502 });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ error: 'offline' }, { status: 502 });
  }
}
