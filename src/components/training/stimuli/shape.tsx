import { useId } from "react";
import { cn } from "@/lib/utils";

/** Geometric stimulus. `tone` maps to an Okabe–Ito colour, or to a fill pattern when patterns are on. */

export type ShapeKind = "circle" | "square" | "triangle" | "diamond" | "star" | "hexagon" | "cross" | "ring";

const PATHS: Record<ShapeKind, string> = {
  circle: "M50 8a42 42 0 1 0 0.01 0Z",
  square: "M12 12h76v76H12Z",
  triangle: "M50 8 92 88H8Z",
  diamond: "M50 4 96 50 50 96 4 50Z",
  star: "M50 5l12.6 28.5 31 3-23.3 20.7 6.9 30.4L50 72.1 22.8 87.6l6.9-30.4L6.4 36.5l31-3Z",
  hexagon: "M28 10h44l22 40-22 40H28L6 50Z",
  cross: "M36 6h28v30h30v28H64v30H36V64H6V36h30Z",
  ring: "M50 6a44 44 0 1 0 .01 0Zm0 22a22 22 0 1 1-.01 0Z",
};

export const TONE_COUNT = 7;
const PATTERNS = ["solid", "outline", "stripes", "dots", "grid", "half", "dense"] as const;

export function Shape({
  kind,
  tone,
  patterns,
  size = 48,
  className,
  rotate = 0,
  title,
}: {
  kind: ShapeKind;
  tone: number;
  patterns: boolean;
  size?: number | string;
  className?: string;
  rotate?: number;
  title?: string;
}) {
  const id = useId().replace(/:/g, "");
  const pattern = PATTERNS[tone % PATTERNS.length];
  const color = `var(--tone-${tone % TONE_COUNT})`;
  let fill = color;
  let stroke = "var(--ink)";
  let strokeOpacity = 0.18;
  let defs: React.ReactNode = null;
  if (patterns) {
    stroke = "var(--ink)";
    strokeOpacity = 1;
    if (pattern === "solid") fill = "var(--ink)";
    else if (pattern === "outline") fill = "none";
    else {
      fill = `url(#p${id})`;
      defs = (
        <pattern id={`p${id}`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform={pattern === "stripes" ? "rotate(45)" : undefined}>
          {pattern === "stripes" ? <rect width="4" height="10" fill="var(--ink)" /> : null}
          {pattern === "dots" ? <circle cx="5" cy="5" r="2.2" fill="var(--ink)" /> : null}
          {pattern === "grid" ? <path d="M0 5h10M5 0v10" stroke="var(--ink)" strokeWidth="2" /> : null}
          {pattern === "half" ? <rect width="10" height="5" fill="var(--ink)" /> : null}
          {pattern === "dense" ? <path d="M0 0l10 10M10 0 0 10" stroke="var(--ink)" strokeWidth="2.2" /> : null}
        </pattern>
      );
    }
  }
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ transform: rotate ? `rotate(${rotate}deg)` : undefined }}
    >
      {defs ? <defs>{defs}</defs> : null}
      <path d={PATHS[kind]} fill={fill} fillRule="evenodd" stroke={stroke} strokeOpacity={strokeOpacity} strokeWidth={patterns ? 5 : 3} strokeLinejoin="round" />
    </svg>
  );
}
