'use client';

import {translate as uiText,useLanguage as useUiLocale} from "@/components/Language";
export default function Loading() {
  const uiLocale=useUiLocale();
  return <main data-loading="" role="status" aria-label={uiText("Loading page",uiLocale)} />;
}
