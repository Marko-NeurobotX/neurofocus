import type { ExerciseId, ParamValue } from "@/domain/types";
import type { DiscreteLogic } from "./engine";
import { flanker } from "./flanker";
import { goNoGo } from "./go-no-go";
import { nBack } from "./n-back";
import { patternRecognition } from "./pattern-recognition";
import { memoryGrid, sequenceRecall, type RecallLogic } from "./recall";
import { ruleShift } from "./rule-shift";
import { stroop } from "./stroop";
import { sustainedAttention } from "./sustained-attention";
import { symbolMatching } from "./symbol-matching";
import { taskSwitching } from "./task-switching";
import { visualSearch } from "./visual-search";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDiscrete = DiscreteLogic<Record<string, ParamValue>, any>;
export type AnyLogic = AnyDiscrete | RecallLogic;

export const LOGIC: Record<ExerciseId, AnyLogic> = {
  stroop: stroop as unknown as AnyDiscrete,
  "visual-search": visualSearch as unknown as AnyDiscrete,
  "sustained-attention": sustainedAttention as unknown as AnyDiscrete,
  "memory-grid": memoryGrid,
  "n-back": nBack as unknown as AnyDiscrete,
  "sequence-recall": sequenceRecall,
  "go-no-go": goNoGo as unknown as AnyDiscrete,
  "task-switching": taskSwitching as unknown as AnyDiscrete,
  flanker: flanker as unknown as AnyDiscrete,
  "symbol-matching": symbolMatching as unknown as AnyDiscrete,
  "rule-shift": ruleShift as unknown as AnyDiscrete,
  "pattern-recognition": patternRecognition as unknown as AnyDiscrete,
};
