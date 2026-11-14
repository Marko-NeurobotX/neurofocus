import { PREFS_MIRROR_KEY } from "@/data/adapters/local-storage";

/**
 * Runs synchronously in <head> before first paint, so the stored theme and
 * accessibility preferences apply without a flash. Mirrors `applyPreferences`.
 * Light is the default; the OS theme is followed only when the user picks "system".
 */
export const THEME_SCRIPT = `(function(){try{
var p=JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_MIRROR_KEY)})||"{}");
var d=document.documentElement;
var t=p.theme==="dark"?"dark":p.theme==="system"&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
d.dataset.theme=t;
if(p.motion==="reduce"||p.motion==="full")d.dataset.motion=p.motion;
if(p.highContrast)d.dataset.contrast="more";
if(p.textSize==="large")d.dataset.text="large";
}catch(e){document.documentElement.dataset.theme="light";}})();`;
