"use client";

import { T } from '@/components/Language';
import { LanguageProvider } from './Language';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const preferenceKey = "sdl-liquid-glass-alpha-v1";
const GlassContext = createContext({ enabled: false, activate: () => {}, disable: () => {} });
const warnings = [
  {
    title: "Liquid Glass is in alpha",
    detail: "This experimental appearance can flicker, render incorrectly, or make parts of SDL harder to read. It applies across the site, including the mobile interface and staff tools.",
    next: "Continue to performance warning",
  },
  {
    title: "Performance can drop sharply",
    detail: "Live refraction can push your GPU hard. Expect stuttering, slower scrolling, heat, and faster battery drain on some devices. SDL may reduce the effects automatically if it detects sustained lag.",
    next: "Continue to final warning",
  },
  {
    title: "Enable buggy effects anyway?",
    detail: "If anything looks broken or feels slow, return to Settings and choose Turn off Liquid Glass. Your choice is saved in this browser and applies on future visits.",
    next: "Enable Liquid Glass alpha",
  },
];

export function LiquidGlassProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [engineError, setEngineError] = useState(false);

  useEffect(() => {
    const read = () => {
      try { setEnabled(localStorage.getItem(preferenceKey) === "on"); } catch { /* Storage may be blocked. */ }
    };
    read();
    const synchronize = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === preferenceKey || event.key === null)) read();
    };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, []);

  function save(value: boolean) {
    setEnabled(value);
    try {
      if (value) localStorage.setItem(preferenceKey, "on");
      else localStorage.removeItem(preferenceKey);
    } catch { /* The setting still works for this visit. */ }
  }

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    document.body.setAttribute("data-liquid-glass", "");
    void import("@/lib/liquid-glass/engine").then(({ startLiquidGlass }) => {
      if (!cancelled) dispose = startLiquidGlass();
    }).catch(() => {
      if (!cancelled) {
        document.body.setAttribute("data-simple", "");
        setEngineError(true);
      }
    });
    return () => {
      cancelled = true;
      document.body.removeAttribute("data-liquid-glass");
      dispose?.();
      document.body.removeAttribute("data-simple");
    };
  }, [enabled]);

  const warning = warnings[step];
  function activate() {
    setStep(0);
    dialog.current?.showModal();
  }
  function disable() {
    setEngineError(false);
    save(false);
  }
  function confirm() {
    if (step < warnings.length - 1) {
      setStep(step + 1);
      return;
    }
    dialog.current?.close();
    save(true);
  }

  return (
    <GlassContext.Provider value={{ enabled, activate, disable }}>
      <LanguageProvider saveTheme={on=>on ? activate() : disable()}>{children}
      {engineError && enabled && <span role="status" className="glass-alpha-status"><T text="Liquid Glass is using simplified rendering."/></span>}
      <dialog className="glass-alpha-dialog" ref={dialog} aria-labelledby="glass-alpha-title" aria-describedby="glass-alpha-detail">
        <p className="glass-alpha-stage"><T text="Experimental appearance"/> · <T text="Warning"/> {step + 1} / {warnings.length}</p>
        <div aria-live="polite" aria-atomic="true">
          <h2 id="glass-alpha-title"><T text={warning.title}/></h2>
          <p id="glass-alpha-detail"><T text={warning.detail}/></p>
        </div>
        <div className="glass-alpha-actions">
          <button type="button" autoFocus onClick={() => dialog.current?.close()}><T text={"Keep standard appearance"}/></button>
          <button type="button" onClick={confirm}><T text={warning.next}/></button>
        </div>
      </dialog>
    </LanguageProvider>
    </GlassContext.Provider>
  );
}

export function LiquidGlassSettings() {
  const { enabled, activate, disable } = useContext(GlassContext);
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <span><T text={"Site Appearance"}/></span>
        <small><T text={"Changes apply to this browser"}/></small>
      </div>
      <div className="account-toggle-row glass-settings-row">
        <div>
          <strong><T text="Liquid Glass · Alpha"/></strong>
          <p><T text={"Experimental refraction and animations that may cause rendering bugs or slowdowns."}/></p>
        </div>
        <button
          type="button"
          className="glass-alpha-control"
          aria-haspopup={enabled ? undefined : "dialog"}
          onClick={enabled ? disable : activate}
        >
          <T text={enabled ? "Turn off Liquid Glass" : "Try Liquid Glass"}/>
        </button>
      </div>
    </section>
  );
}
