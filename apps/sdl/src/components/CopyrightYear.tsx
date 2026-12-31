'use client';

import { useEffect, useState } from 'react';

const format = new Intl.DateTimeFormat('en', { year:'numeric', timeZone:'Asia/Damascus' });
export default function CopyrightYear() {
  const [year, setYear] = useState(() => format.format(new Date()));
  useEffect(() => {
    const refresh = () => setYear(format.format(new Date()));
    refresh();
    const id = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return <span suppressHydrationWarning>{year}</span>;
}
