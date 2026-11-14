/** Local-time date helpers. Keys are YYYY-MM-DD in the user's time zone. */

export function dayKey(date: Date | string | number) {
  const d = new Date(date);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function startOfDay(date: Date | number) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date: Date | number, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Monday-based start of week. */
export function startOfWeek(date: Date | number) {
  const d = startOfDay(date);
  const dow = (d.getDay() + 6) % 7;
  return addDays(d, -dow);
}

/** The last `count` days ending today, oldest first. */
export function lastNDays(count: number, now: Date | number = Date.now()) {
  const today = startOfDay(now);
  return Array.from({ length: count }, (_, i) => addDays(today, i - (count - 1)));
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const base = `${mm}:${String(sec).padStart(2, "0")}`;
  return h > 0 ? `${h}:${base}` : base;
}

export function partOfDay(date: Date = new Date()): "morning" | "day" | "evening" {
  const h = date.getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "day";
  return "evening";
}
