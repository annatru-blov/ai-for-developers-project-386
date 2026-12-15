/** Duration as the guest reads it: «15 мин», «1 ч», «1 ч 30 мин». */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} мин`;
  if (rest === 0) return `${hours} ч`;
  return `${hours} ч ${rest} мин`;
}

const ownerTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Moscow wall-clock time of a UTC instant: «10:00». */
export function formatTime(instant: string): string {
  return ownerTime.format(new Date(instant));
}

const longDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** A calendar date (`YYYY-MM-DD`, already in owner time) as the guest reads it: «вторник, 15 декабря». */
export function formatDay(date: string): string {
  return longDay.format(new Date(`${date}T12:00:00Z`));
}
