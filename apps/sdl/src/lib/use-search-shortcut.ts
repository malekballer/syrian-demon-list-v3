"use client";

import { useEffect, useRef } from 'react';

export function useSearchShortcut() {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.defaultPrevented || event.repeat || event.isComposing
        || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.target instanceof HTMLElement && (
        event.target.isContentEditable || event.target.closest('input, textarea, select, [role="textbox"]')
      )) return;
      const input = inputRef.current;
      if (!input?.getClientRects().length || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      input.focus();
      input.select();
    }

    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  return inputRef;
}
