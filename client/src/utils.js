export const pad = (value) => String(value).padStart(2, "0");

export function dateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDate(value) {
  return new Date(`${value}T12:00:00`);
}

export function addDays(value, days) {
  const date = parseDate(value);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function daysBetweenInclusive(start, end) {
  const diff = Math.round((parseDate(end) - parseDate(start)) / 86400000);
  return diff + 1;
}

export function effectiveEndDate(item) {
  if (item.endDate) return item.endDate;
  return item.endsNextDay ? addDays(item.date, 1) : item.date;
}

export function minuteOfDay(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function formatTime12(time) {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return "";
  const [hours, minutes] = time.split(":").map(Number);
  const hour12 = hours % 12 || 12;
  const period = hours < 12 ? "AM" : "PM";
  return `${hour12}${minutes ? `:${pad(minutes)}` : ""} ${period}`;
}

export function to12HourParts(time) {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return { hour: "", minute: "", period: "AM" };
  const [hours, minutes] = time.split(":").map(Number);
  return {
    hour: String(hours % 12 || 12),
    minute: pad(minutes),
    period: hours < 12 ? "AM" : "PM",
  };
}

export function from12HourParts(hour, minute, period) {
  if (!hour || minute === "") return "";
  const parsedHour = Number(hour);
  const parsedMinute = Number(minute);
  if (!Number.isInteger(parsedHour) || parsedHour < 1 || parsedHour > 12) return "";
  if (!Number.isInteger(parsedMinute) || parsedMinute < 0 || parsedMinute > 59) return "";
  let hours24 = parsedHour % 12;
  if (period === "PM") hours24 += 12;
  return `${pad(hours24)}:${pad(parsedMinute)}`;
}

export function formatDay(date) {
  return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

export function makeCalendarDays(anchor) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}
