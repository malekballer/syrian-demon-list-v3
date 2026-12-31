'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { Scope } from '@/lib/public-version';

export default function VersionCheck({ scope, version }: { scope: Scope; version: string }) {
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    let checked = 0;
    async function check() {
      if (document.hidden || busy || Date.now() - checked < 5000) return;
      busy = true;
      checked = Date.now();
      try {
        const res = await fetch('/api/public/version?scope=' + scope, {
          cache: 'no-store', signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!controller.signal.aborted && data.version && data.version !== version) router.refresh();
      } catch { /* Keep the current page available while offline. */ }
      finally { busy = false; }
    }
    void check();
    const timer = window.setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('online', check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('online', check);
    };
  }, [scope, version, router]);
  return null;
}
