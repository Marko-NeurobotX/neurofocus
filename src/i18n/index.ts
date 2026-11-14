import type { Locale } from "@/domain/types";
import { deepMerge } from "@/lib/utils";
import { en } from "./messages/en";
import { me, type Messages } from "./messages/me";
import { exercisesMe } from "./content/exercises.me";
import type { ExerciseCopy } from "./content/types";
import type { ExerciseId } from "@/domain/types";

export type { Messages };

/** Locales users can pick today. English is wired but not yet complete. */
export const AVAILABLE_LOCALES: Locale[] = ["me"];
/** Locale used where no user preference is available (server metadata). */
export const DEFAULT_LOCALE: Locale = "me";
export const PLANNED_LOCALES: Locale[] = ["en"];

const htmlLang: Record<Locale, string> = { me: "sr-Latn-ME", en: "en" };

export function getMessages(locale: Locale): Messages {
  if (locale === "en") return deepMerge<Messages>(me, en);
  return me as Messages;
}

export function getHtmlLang(locale: Locale) {
  return htmlLang[locale];
}

/** BCP 47 tag used for Intl date and number formatting. */
export function getIntlLocale(locale: Locale) {
  return locale === "me" ? "sr-Latn-ME" : "en-GB";
}

/** Long-form exercise content. English falls back to Montenegrin until translated. */
export function getExerciseCopy(_locale: Locale, id: ExerciseId): ExerciseCopy {
  return exercisesMe[id];
}
