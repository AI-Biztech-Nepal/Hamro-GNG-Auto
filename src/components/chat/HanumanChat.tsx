'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ChatSignIn, REOPEN_CHAT } from './ChatSignIn';
import { MessageCircle, Mic, Send, Square, X } from 'lucide-react';
import { bikePath, mayFollow, onlyBike, photosAsBikes, stockView } from '@/lib/chat-bikes';

/**
 * The floating "Ask Hanuman" button. Hanuman is the same AI assistant that answers the Facebook page: stock,
 * prices, photos and showroom questions, in Nepali or English. Messages go through /api/hanuman (the key stays
 * on the server). The conversation is kept in this browser so a reload does not lose it.
 *
 * Customers can also speak (the mic button: Hanuman hears it and answers in text and in Sagar's voice), and ask about
 * one bike: the "Ask Hanuman" button on a bike page (event "hanuman:ask") or on a card in the chat.
 *
 * Bikes are shown on the website itself: photos become a tile that opens the bike's page. Talk first, then show
 * (owner's choice): a list of bikes only adds a link to the filtered inventory; the page behind the chat (wide
 * screens) switches only once the reply is about one bike.
 */

type Card = { id?: string; title: string; subtitle?: string; image_url?: string; buttons?: { url: string; title: string }[] };
type Msg = { from: 'me' | 'bot'; text?: string; cards?: Card[]; image?: string; audio?: string; voice?: boolean; at?: number };
type Ask = { text?: string; bike?: string; audio?: string };
const MAX_RECORD_S = 60;
const WIDE = '(min-width: 768px)';                    // room for the page and the chat side by side

const STORE = 'hanuman-chat-v1';
// The chat's first message, the same words the greeting says aloud. Hanuman's own version for this visitor (by
// name when it knows them) replaces it once it arrives.
const GREETING: Msg = {
  from: 'bot',
  text: 'नमस्कार, हाम्रो जी एन्ड जी अटो इन्टरप्राइजेजमा तपाईंलाई स्वागत छ। म तपाईंलाई कसरी सहयोग गर्न सक्छु?',
};
const SUGGESTIONS = ['1 लाखमुनि स्कुटर', 'Bullet छ?', 'सोरुम कहाँ छ?', 'मेरो बाइक बेच्नु छ'];

// Spoken in Sagar's voice when someone taps the Hanuman icon: "नमस्ते, स्वागत छ! भन्नुहोस्, के सहयोग गरौं?", or for
// a returning visitor "नमस्ते <name> जी, फेरि स्वागत छ! …" (Hanuman picks it; asked when the page loads so it is
// ready on the tap). Browsers allow sound only after a tap, so it cannot play when the page opens. It plays on every
// tap that opens the chat (owner's choice). The file below is the fallback when Hanuman has no clip ready.
const GREETING_AUDIO = '/hanuman-greeting.m4a';

function newVisitor() {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return 'v-' + id.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
}

function load(): { visitor: string; msgs: Msg[]; last: number } {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw);
      if (typeof s.visitor === 'string' && Array.isArray(s.msgs)) return { visitor: s.visitor, msgs: s.msgs.slice(-60).map((m: Msg) => ({ ...m, at: m.at ?? 0 })), last: Number(s.last) || 0 };
    }
  } catch {}
  return { visitor: newVisitor(), msgs: [GREETING], last: 0 };
}

function save(state: { visitor: string; msgs: Msg[]; last: number }) {
  try {
    // a spoken reply is kept as words only: the recording would not fit in the browser's storage
    const msgs = state.msgs.filter((m) => !m.audio).slice(-60);
    localStorage.setItem(STORE, JSON.stringify({ ...state, msgs }));
  } catch {}
}

/** Text with its web links made clickable (links to this site open in the same tab). */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} className="underline underline-offset-2 break-all" {...(p.includes('hamroauto.com.np') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
            {p.includes('/inventory/')
              ? 'यो बाइक हेर्नुहोस् →'
              : /\/inventory\/?$/.test(p)
                ? 'सबै बाइक हेर्नुहोस् →'
                : /\/inventory\?/.test(p)
                  ? 'वेबसाइटमा यी बाइक हेर्नुहोस् →'
                : /maps\.app\.goo\.gl|google\.[a-z.]+\/maps/.test(p)
                  ? 'नक्सा खोल्नुहोस् →'
                  : p.replace(/^https?:\/\//, '')}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function HanumanChat() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);   // undefined until /api/auth/me has answered
  const [visitor, setVisitor] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [last, setLast] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [dictating, setDictating] = useState(false);      // the mic is writing what they say straight into the message box
  const speech = useRef<any>(null);                         // eslint-disable-line @typescript-eslint/no-explicit-any
  const signedInRef = useRef(false);                       // read by the greeting that plays on the tap
  const greetingShown = useRef('');                         // the welcome-back line already written at the bottom of this chat
  const greetingText = useRef('');                          // the words of this visitor's spoken greeting
  const greetingNamed = useRef(false);                      // the greeting we hold already has their name: a later one without it must not replace it
  const [busyText, setBusyText] = useState('');
  // On a phone the keyboard hides half the screen. While it is up the chat takes exactly the visible part of the
  // screen (top to keyboard), so the messages and the box you type in both stay on screen; the round button hides.
  const [kb, setKb] = useState<{ top: number; height: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const visitorRef = useRef('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const greetingRef = useRef<HTMLAudioElement | null>(null);
  const greetingSrc = useRef('');                      // this visitor's greeting from Hanuman, when it has one

  const stopGreeting = useCallback(() => {
    greetingRef.current?.pause();
    greetingRef.current = null;
  }, []);

  // called from the tap that opens the chat, so the browser lets it play
  const greetAloud = useCallback(() => {
    greetingRef.current?.pause();                       // a quick close-and-reopen must not play two at once
    if (!signedInRef.current) return;                   // not signed in: the chat only asks for the sign-in, it does not speak
    const a = new Audio(greetingSrc.current || GREETING_AUDIO);
    greetingRef.current = a;
    a.play().catch(() => {});                           // blocked or no sound: the written greeting is there
  }, []);

  const openChat = useCallback(() => {
    setOpen(true);
    greetAloud();
  }, [greetAloud]);

  useEffect(() => {
    const v = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!open || !v) {
      setKb(null);
      return;
    }
    const update = () => {
      const phone = !window.matchMedia(WIDE).matches;
      setKb(phone && window.innerHeight - v.height > 120 ? { top: v.offsetTop, height: v.height } : null);
    };
    update();
    v.addEventListener('resize', update);
    v.addEventListener('scroll', update);
    return () => {
      v.removeEventListener('resize', update);
      v.removeEventListener('scroll', update);
    };
  }, [open]);

  const closeChat = useCallback(() => {
    stopGreeting();
    setOpen(false);
  }, [stopGreeting]);

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((u) => { signedInRef.current = Boolean(u); setSignedIn(Boolean(u)); })
      .catch(() => setSignedIn(false));
    try {
      if (sessionStorage.getItem(REOPEN_CHAT)) {
        sessionStorage.removeItem(REOPEN_CHAT);
        setOpen(true);                                  // they signed in from the chat: the page reloaded once, now the chat is open again
      }
    } catch {}
  }, []);

  useEffect(() => {
    const s = load();
    setVisitor(s.visitor);
    visitorRef.current = s.visitor;
    setMsgs(s.msgs);
    setLast(s.last);
    setReady(true);
    fetch('/api/hanuman')
      .then((r) => r.json())
      .then((d) => setEnabled(Boolean(d.ready)))
      .catch(() => setEnabled(false));
    // the greeting for this visitor, fetched now so the tap can play it at once. When it has to make the voice for a
    // name first, it says so (pending) and the page asks again a little later, so the name is spoken on the tap.
    const loadGreeting = (left: number): void => {
      fetch('/api/hanuman', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitor: s.visitor, greet: 1, ...(left < 2 ? { retry: 1 } : {}) }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const named = Boolean(d && typeof d.name === 'string' && d.name);
          if (greetingNamed.current && !named) return;              // keep the greeting that knows who they are
          if (named) greetingNamed.current = true;
          if (d && typeof d.audio === 'string' && d.audio.startsWith('data:audio/')) greetingSrc.current = d.audio;
          // the first message says what the voice says ("नमस्ते, <name> जी, स्वागत छ! …"), in earlier chats too
          const said = d && typeof d.text === 'string' ? d.text.trim() : '';
          if (said && said.length <= 200) greetingText.current = said;
          if (said && said.length <= 200) {
            // coming back to an earlier conversation: the welcome back is also written at the bottom, as a new message with its
            // time (once per page load; a later, named version replaces it), whether or not the chat is open yet
            setMsgs((m) => {
              const top = m.length && m[0].from === 'bot' && !m[0].cards ? [{ ...m[0], text: said }, ...m.slice(1)] : m;
              if (top.length < 2) return top;
              const prev = greetingShown.current;
              const i = prev ? top.map((x) => x.from === 'bot' && x.text === prev).lastIndexOf(true) : -1;
              greetingShown.current = said;
              if (i >= 0) return top.map((x, j) => (j === i ? { ...x, text: said } : x));
              return top[top.length - 1].from === 'bot' && top[top.length - 1].text === said ? top : [...top, { from: 'bot' as const, text: said, at: Date.now() }];
            });
          }
          if (d && d.pending && left > 0) setTimeout(() => loadGreeting(left - 1), 25_000);
        })
        .catch(() => {});
    };
    loadGreeting(2);
    const t = setTimeout(() => setHint(true), 6000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (ready && msgs.some((m) => m.at === undefined)) {
      const now = Date.now();
      setMsgs((all) => all.map((m) => (m.at === undefined ? { ...m, at: now } : m)));
    }
  }, [ready, msgs]);

  useEffect(() => {
    if (ready) save({ visitor, msgs, last });
  }, [ready, visitor, msgs, last]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy, open]);

  useEffect(() => {
    if (open) {
      setHint(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // A person may answer from the office: look for their replies while the chat is open.
  useEffect(() => {
    if (!open || !visitor || last === 0) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch('/api/hanuman', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visitor, after: last, poll: 1 }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const got: { id: number; text: string }[] = data.messages || [];
        if (got.length) {
          setMsgs((m) => [...m, ...got.map((g) => ({ from: 'bot' as const, text: g.text }))]);
          setLast(Math.max(...got.map((g) => g.id)));
        }
      } catch {}
    }, 20_000);
    return () => clearInterval(id);
  }, [open, visitor, last]);

  const ask = useCallback(async (payload: Ask, mine: Msg) => {
    const who = visitorRef.current;
    if (!who) return;
    stopGreeting();                                     // they are talking: the greeting must not talk over the answer
    setMsgs((m) => [...m, mine]);
    setBusy(true);
    setBusyText(payload.audio ? 'सुन्दै र जवाफ तयार गर्दै…' : '');
    try {
      const res = await fetch('/api/hanuman', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitor: who, ...payload }),
      });
      if (res.status === 401) {
        setSignedIn(false);                              // the sign-in ended or never happened: show the Google button
        setMsgs((m) => m.filter((x) => x !== mine));
        return;
      }
      if (res.status === 429) throw new Error('slow');
      if (!res.ok) throw new Error('down');
      const data = await res.json();
      const got: (Msg & { heard?: string })[] = data.messages || [];
      const heard = got.find((m) => typeof m.heard === 'string')?.heard;
      const replies = got.filter((m) => m.heard === undefined);
      const out: Msg[] = photosAsBikes(replies).map((m) => ({ ...m, from: 'bot' as const }));
      const list = stockView(replies);
      if (list) out.push({ from: 'bot', text: `https://hamroauto.com.np${list}` });      // the link, for phones too
      const bike = list ? null : onlyBike(replies);        // a list is still talking, even a list of one
      if (bike && window.matchMedia(WIDE).matches && mayFollow(window.location.pathname) && window.location.pathname !== bikePath(bike)) {
        router.push(bikePath(bike));                      // one bike is picked: show it, the chat stays open
      }
      setMsgs((m) => {
        const next = [...m];
        if (payload.audio) {
          const i = next.map((x) => x.from === 'me' && x.voice).lastIndexOf(true);
          if (i >= 0) next[i] = { ...next[i], text: heard ? `🎤 ${heard}` : '🎤 (आवाज बुझिएन)' };
        }
        const fallback: Msg[] = [{ from: 'bot', text: 'हाम्रो साथीले चाँडै जवाफ दिनुहुनेछ।' }];
        return [...next, ...(out.length ? out : fallback)];
      });
      const voice = out.find((m) => m.audio)?.audio;
      if (voice) new Audio(voice).play().catch(() => {});      // the browser may block it: the player stays in the chat
      else if (!payload.audio) {
        // a typed question: the words are already on screen; the same answer in Sagar's voice follows, at once, and plays by itself
        const said = out.filter((m) => m.text && !m.audio).map((m) => m.text).join(' ').slice(0, 600);
        if (said) {
          fetch('/api/hanuman', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ visitor: who, voice: said }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((v) => {
              if (!v || typeof v.audio !== 'string' || !v.audio.startsWith('data:audio/')) return;
              setMsgs((m) => [...m, { from: 'bot', audio: v.audio, at: Date.now() }]);
              new Audio(v.audio).play().catch(() => {});
            })
            .catch(() => {});
        }
      }
      if (data.last) setLast(Number(data.last));
    } catch (e) {
      const slow = e instanceof Error && e.message === 'slow';
      setMsgs((m) => [
        ...m,
        {
          from: 'bot',
          text: slow
            ? 'धेरै सन्देश आयो, एकछिन पर्खेर फेरि लेख्नुहोस्।'
            : 'माफ गर्नुहोस्, अहिले जवाफ दिन सकिएन। कृपया 9860087161 मा फोन गर्नुहोस् वा केही बेरपछि फेरि लेख्नुहोस्।',
        },
      ]);
    } finally {
      setBusy(false);
      setBusyText('');
    }
  }, [stopGreeting, router]);

  const send = useCallback(
    (say: string) => {
      const q = say.trim();
      if (!q || busy) return;
      speech.current?.stop();                         // sending ends the dictation (some phones never say it has ended)
      setText('');
      ask({ text: q }, { from: 'me', text: q });
    },
    [ask, busy],
  );

  const askAbout = useCallback(
    (id: string, title: string) => {
      if (busy) return;
      setOpen(true);
      ask({ bike: id }, { from: 'me', text: `${title} को पूरा विवरण चाहियो` });
    },
    [ask, busy],
  );

  // the "Ask Hanuman about this bike" button on a bike's page
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; title: string }>).detail;
      if (d?.id) askAbout(d.id, d.title || 'यो बाइक');
    };
    window.addEventListener('hanuman:ask', on);
    return () => window.removeEventListener('hanuman:ask', on);
  }, [askAbout]);

  // the mic: tap to start, tap again (or after a minute) to send
  const toggleRecording = useCallback(async () => {
    if (dictating) {
      speech.current?.stop();
      return;
    }
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (busy) return;
    stopGreeting();                                     // do not record the greeting into their message
    // Where the browser can turn speech into words (Chrome on Android, Safari), the words are written straight into
    // the message box as they are spoken; they read it and press send. Only without that is a voice message recorded.
    const w = window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (Speech) {
      const rec = new Speech();
      const base = text.trim();
      rec.lang = 'ne-NP';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
        let said = '';
        for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
        setText(((base ? base + ' ' : '') + said.trim()).slice(0, 500));
        if (e.results.length && (e.results[e.results.length - 1] as unknown as { isFinal?: boolean }).isFinal) rec.stop();      // a finished sentence: stop, so the mic is not left on
      };
      rec.onerror = (e: { error?: string }) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          setMsgs((m) => [...m, { from: 'bot', text: 'माइक्रोफोन चलाउन अनुमति चाहिन्छ। ब्राउजरमा "Allow" थिच्नुहोस्, वा लेखेर पठाउनुहोस्।' }]);
        }
      };
      rec.onend = () => {
        setDictating(false);
        speech.current = null;
        setTimeout(() => inputRef.current?.focus(), 50);
      };
      try {
        speech.current = rec;
        rec.start();
        setDictating(true);
        return;
      } catch {
        speech.current = null;                          // could not start: fall through to recording a voice message
      }
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMsgs((m) => [...m, { from: 'bot', text: 'यो ब्राउजरमा आवाज रेकर्ड हुँदैन। कृपया लेखेर पठाउनुहोस्।' }]);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setMsgs((m) => [...m, { from: 'bot', text: 'माइक्रोफोन चलाउन अनुमति चाहिन्छ। ब्राउजरमा "Allow" थिच्नुहोस्, वा लेखेर पठाउनुहोस्।' }]);
      return;
    }
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t));
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    const started = Date.now();
    const tick = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_RECORD_S && rec.state === 'recording') rec.stop();
    }, 250);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      setSeconds(0);
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      if (Date.now() - started < 800 || blob.size < 1000) return;      // a tap, not a message
      const b64 = await new Promise<string>((ok) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || '');
        r.readAsDataURL(blob);
      });
      ask({ audio: b64 }, { from: 'me', text: '🎤 आवाज सन्देश…', voice: true });
    };
    recorder.current = rec;
    rec.start();
    setRecording(true);
  }, [ask, busy, recording, dictating, text, stopGreeting]);

  // a link to this site's stock opens inside the page, so the chat and the conversation stay; on a phone the chat
  // would cover the bike, so it closes
  const openOnSite = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href, window.location.href);
    const ours = url.origin === window.location.origin || /(^|\.)hamroauto\.com\.np$/.test(url.hostname);
    if (!ours || !url.pathname.startsWith('/inventory')) return;
    e.preventDefault();
    router.push(url.pathname + url.search);
    if (!window.matchMedia(WIDE).matches) closeChat();
  };

  const fresh = msgs.length <= 1;
  if (!enabled) return null;                          // not set up on this server: no button at all

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-3 print:hidden">
      {open && (
        <section
          aria-label="Hanuman chat"
          style={kb ? { position: 'fixed', top: kb.top, left: 0, right: 0, width: 'auto', height: kb.height, borderRadius: 0 } : undefined}
          className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl
                     w-[min(calc(100vw-2rem),340px)] h-[min(56dvh,460px)] sm:h-[min(600px,calc(100dvh-6.5rem))] sm:w-[380px]"
        >
          <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
            <img src="/hanuman.png" alt="" className="h-9 w-9 rounded-full bg-white object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">Hanuman</p>
              <p className="text-xs opacity-80">G&amp;G Auto को AI सहायक · नेपाली वा English</p>
            </div>
            <button onClick={closeChat} aria-label="Close chat" className="rounded-full p-1.5 hover:bg-white/15">
              <X className="h-5 w-5" />
            </button>
          </header>

          {signedIn !== true ? (
            <ChatSignIn />
          ) : (
            <>
          <div ref={listRef} onClick={openOnSite} className="flex-1 space-y-3 overflow-y-auto bg-muted/40 px-3 py-4 text-sm">
            {msgs.map((m, i) =>
              m.cards ? (
                <div key={i} className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1">
                  {m.cards.map((c, j) => {
                    const url = c.buttons?.[0]?.url;
                    return (
                      <div key={j} className="flex w-52 shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-border bg-background">
                        <a href={url || '#'} className="block hover:opacity-90">
                          {c.image_url ? (
                            <img src={c.image_url} alt={c.title} loading="lazy" className="h-32 w-full object-cover" />
                          ) : (
                            <div className="flex h-32 w-full items-center justify-center bg-muted">
                              <img src="/logo.png" alt="" className="h-12 opacity-40" />
                            </div>
                          )}
                          <div className="p-2.5 pb-1">
                            <p className="line-clamp-2 font-medium leading-snug">{c.title}</p>
                            {c.subtitle && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{c.subtitle}</p>}
                          </div>
                        </a>
                        <div className="mt-auto flex gap-1.5 p-2.5 pt-1.5">
                          {c.id && (
                            <button
                              onClick={() => askAbout(c.id!, c.title)}
                              disabled={busy}
                              className="flex-1 rounded-full bg-primary px-2 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                            >
                              पूरा विवरण
                            </button>
                          )}
                          {url && (
                            <a href={url} className="flex-1 rounded-full border border-border px-2 py-1.5 text-center text-xs font-semibold hover:bg-accent">
                              हेर्नुहोस् →
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : m.image ? (
                <img key={i} src={m.image} alt="" loading="lazy" className="max-h-64 rounded-xl border border-border" />
              ) : m.audio ? (
                <audio key={i} controls src={m.audio} className="h-10 w-[85%]" />
              ) : (
                <div key={i} className={`flex ${m.from === 'me' ? 'justify-end' : 'justify-start'}`}>
                  <p
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 leading-relaxed ${
                      m.from === 'me' ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm border border-border bg-background'
                    }`}
                  >
                    <Linked text={m.text || ''} />
                    {m.at ? (
                      <span className={`mt-1 block text-right text-[10px] ${m.from === 'me' ? 'opacity-70' : 'text-muted-foreground'}`}>
                        {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    ) : null}
                  </p>
                </div>
              ),
            )}
            {busy && (
              <div className="flex">
                <p className="rounded-2xl rounded-bl-sm border border-border bg-background px-3.5 py-2 text-muted-foreground">
                  {busyText && <span className="mr-2 text-xs">{busyText}</span>}
                  <span className="inline-flex gap-1">
                    <span className="animate-bounce">•</span>
                    <span className="animate-bounce [animation-delay:150ms]">•</span>
                    <span className="animate-bounce [animation-delay:300ms]">•</span>
                  </span>
                </p>
              </div>
            )}
            {fresh && !busy && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-full border border-border bg-background px-3 py-1.5 text-xs hover:bg-accent">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
            className="flex items-center gap-2 border-t border-border bg-background p-2"
          >
            {recording ? (
              <button
                type="button"
                onClick={toggleRecording}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700"
              >
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                रेकर्ड हुँदैछ 0:{String(seconds).padStart(2, '0')} · पठाउन थिच्नुहोस्
              </button>
            ) : (
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="यहाँ लेख्नुहोस्… (Type here)"
              aria-label="Your message"
              className="min-w-0 flex-1 rounded-full border border-input bg-background px-4 py-2.5 text-sm outline-none focus:border-ring"
            />
            )}
            {(!text.trim() || dictating) && (
              <button
                type="button"
                onClick={toggleRecording}
                disabled={busy && !recording && !dictating}
                aria-label={recording || dictating ? 'Stop' : 'Speak'}
                title={recording ? 'पठाउन थिच्नुहोस्' : dictating ? 'रोक्नुहोस्' : 'बोलेर लेख्नुहोस्'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-40 ${
                  recording || dictating ? 'bg-red-600 text-white' : 'border border-border bg-background hover:bg-accent'
                }`}
              >
                {recording || dictating ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !text.trim() || recording}
              aria-label="Send"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          <p className="bg-background pb-2 text-center text-[10px] text-muted-foreground">AI ले जवाफ दिन्छ · मूल्य र उपलब्धता सोरुममा पक्का गर्नुहोस्</p>
            </>
          )}
        </section>
      )}

      {!open && hint && (
        <button
          onClick={openChat}
          className="max-w-[230px] rounded-2xl rounded-br-sm border border-border bg-background px-3.5 py-2 text-left text-sm shadow-lg"
        >
          बाइक खोज्दै हुनुहुन्छ? मलाई सोध्नुहोस् 👋
        </button>
      )}

      {!kb && (
      <button
        onClick={open ? closeChat : openChat}
        aria-label={open ? 'Close chat' : 'Chat with Hanuman'}
        title="Hanuman सँग कुरा गर्नुहोस्"
        className="group relative flex h-16 w-16 items-center justify-center rounded-full bg-primary shadow-xl ring-4 ring-background transition-transform hover:scale-105"
      >
        {open ? (
          <X className="h-7 w-7 text-primary-foreground" />
        ) : (
          <>
            <img src="/hanuman.png" alt="Hanuman" className="h-14 w-14 rounded-full bg-white object-cover" />
            <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-background">
              <MessageCircle className="h-3 w-3 text-white" />
            </span>
          </>
        )}
      </button>
      )}
    </div>
  );
}
