import { parseDateOnly } from "@/lib/dateOnly";

const LONG = new Intl.DateTimeFormat("es-CO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "18:30:00" -> "6:30 p. m.", with no-break spaces so it never splits. */
export function formatTime(time: string | null): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  if (!match) return "";
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]}\u00a0${hours < 12 ? "a.\u00a0m." : "p.\u00a0m."}`;
}

/** Date in words, plus the time when the event has one. */
export function formatEventDate(date: string, time: string | null): string {
  const day = parseDateOnly(date);
  if (!day) return "—";
  const text = LONG.format(day);
  const label = text.charAt(0).toUpperCase() + text.slice(1);
  return time ? `${label}, ${formatTime(time)}` : label;
}
