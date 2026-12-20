export function timeToMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function formatTime12(value) {
  const [hours, minutes] = value.split(":").map(Number);
  const hour12 = hours % 12 || 12;
  const period = hours < 12 ? "AM" : "PM";
  return `${hour12}:${String(minutes).padStart(2, "0")} ${period}`;
}

export function dateOrdinal(value) {
  const [year, month, day] = value.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

export function dateFromOrdinal(ordinal) {
  return new Date(ordinal * 86400000).toISOString().slice(0, 10);
}

export function effectiveEndDate(item) {
  if (item.endDate) return item.endDate;
  return item.endsNextDay ? nextDateKey(item.date) : item.date;
}

export function durationMinutes(item) {
  const start = dateOrdinal(item.date) * 1440 + timeToMinutes(item.startTime);
  const end = dateOrdinal(effectiveEndDate(item)) * 1440 + timeToMinutes(item.endTime);
  return end - start;
}

export function absoluteInterval(item) {
  const start = dateOrdinal(item.date) * 1440 + timeToMinutes(item.startTime);
  return { start, end: start + durationMinutes(item) };
}

export function intervalsOverlap(itemA, itemB) {
  const intervalA = absoluteInterval(itemA);
  const intervalB = absoluteInterval(itemB);
  return intervalA.start < intervalB.end && intervalB.start < intervalA.end;
}

export function previousDateKey(value) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return localDateKey(date);
}

export function nextDateKey(value) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + 1);
  return localDateKey(date);
}

export function isTimedItem(item) {
  return Boolean(item.startTime && item.endTime);
}

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
