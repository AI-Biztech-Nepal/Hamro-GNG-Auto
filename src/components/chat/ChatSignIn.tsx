'use client';

import { useEffect, useState } from 'react';

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const GSI_SRC = 'https://accounts.google.com/gsi/client';
export const REOPEN_CHAT = 'hanuman-reopen';

function loadGsi(): Promise<void> {
  if ((window as any).google?.accounts) return Promise.resolve(); // eslint-disable-line @typescript-eslint/no-explicit-any
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('gsi failed to load')), { once: true });
  });
}

/**
 * What the chat shows before a visitor has signed in with Google: Hanuman answers people it can identify (so it can greet
 * them by name and know them again), so the chat starts after sign-in. After it, the page reloads once and the chat reopens.
 */
export function ChatSignIn() {
  const [button, setButton] = useState<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID || !button) return;
    let cancelled = false;
    loadGsi()
      .then(() => {
        if (cancelled) return;
        const gsi = (window as any).google.accounts.id; // eslint-disable-line @typescript-eslint/no-explicit-any
        gsi.initialize({
          client_id: CLIENT_ID,
          callback: async ({ credential }: { credential: string }) => {
            const res = await fetch('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ credential }),
            }).catch(() => null);
            if (!res?.ok) return setFailed(true);
            try {
              sessionStorage.setItem(REOPEN_CHAT, '1');
            } catch {}
            window.location.reload();
          },
        });
        gsi.renderButton(button, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', width: 260 });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [button]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-muted/40 px-6 py-8 text-center text-sm">
      <p className="text-base font-semibold">हनुमानसँग कुरा गर्न Google बाट साइन इन गर्नुहोस्</p>
      <p className="text-muted-foreground">Sign in with Google to chat with Hanuman. We use your name to greet you and remember you next time.</p>
      <div ref={setButton} className="min-h-[44px]" />
      {failed && <p className="text-xs text-red-600">साइन इन भएन। फेरि प्रयास गर्नुहोस् (Sign-in failed, please try again).</p>}
    </div>
  );
}
