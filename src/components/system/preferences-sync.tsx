"use client";

import { useEffect } from "react";
import { useAppState } from "@/data/hooks";
import type { Preferences } from "@/domain/types";
import { getHtmlLang } from "@/i18n";

function applyPreferences(p: Preferences, systemDark: boolean) {
  const d = document.documentElement;
  d.dataset.theme = p.theme === "system" ? (systemDark ? "dark" : "light") : p.theme;
  if (p.motion === "system") delete d.dataset.motion;
  else d.dataset.motion = p.motion;
  if (p.highContrast) d.dataset.contrast = "more";
  else delete d.dataset.contrast;
  if (p.textSize === "large") d.dataset.text = "large";
  else delete d.dataset.text;
  d.lang = getHtmlLang(p.locale);
}

/** Keeps <html> attributes in sync with stored preferences and the OS theme. */
export function PreferencesSync() {
  const { ready, data } = useAppState();
  const prefs = data.preferences;
  useEffect(() => {
    // Before load, the inline head script has already applied stored values.
    if (!ready) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => applyPreferences(prefs, mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [ready, prefs]);
  return null;
}
