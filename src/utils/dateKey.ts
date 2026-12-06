/** YYYY-MM-DD key of a moment in the DEVICE's local time zone. */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Converts a stored ISO timestamp (e.g. an event's createdAt) to the local YYYY-MM-DD key. */
export function isoToLocalDateKey(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso.slice(0, 10) : localDateKey(parsed);
}
