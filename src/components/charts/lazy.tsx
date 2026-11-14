import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/misc";

/** Recharts is loaded only on screens that draw a chart. */
export const FocusBars = dynamic(() => import("./focus-bars"), {
  ssr: false,
  loading: () => <Skeleton className="h-[200px] w-full" />,
});
export const ExerciseTrend = dynamic(() => import("./exercise-trend"), {
  ssr: false,
  loading: () => <Skeleton className="h-[160px] w-full" />,
});
