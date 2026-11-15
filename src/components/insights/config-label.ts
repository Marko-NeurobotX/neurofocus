import type { ExerciseCopy } from "@/i18n/content/types";
import type { Messages } from "@/i18n";
import type { DifficultyLevel } from "@/domain/types";

/** "Srednji, slova, vremenski izazov" from a configKey (id|variant|level|options). */
export function configLabel(m: Messages, copy: ExerciseCopy, configKey: string) {
  const [, variant, level, opts] = configKey.split("|");
  const parts: string[] = [m.training.levels[level as DifficultyLevel] ?? level];
  if (variant && variant !== "default") parts.push(copy.variants?.[variant]?.label ?? variant);
  if (opts && opts !== "-") {
    for (const kv of opts.split(",")) {
      const [k] = kv.split("=");
      parts.push((copy.options as Record<string, { label: string } | undefined> | undefined)?.[k]?.label ?? kv);
    }
  }
  return parts.join(", ");
}
