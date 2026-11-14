import type { DeepPartial } from "@/lib/utils";
import type { Messages } from "./me";

/**
 * English — planned for phase 2. Keys left out here fall back to Montenegrin,
 * which is why the language switch stays disabled until this file is complete.
 */
export const en: DeepPartial<Messages> = {
  meta: {
    title: "NeuroFocus",
    description: "Structured focus sessions, short attention exercises and healthier digital habits.",
  },
  nav: {
    dashboard: "Home",
    focus: "Focus",
    training: "Training",
    balance: "Balance",
    insights: "Progress",
    settings: "Settings",
  },
};
