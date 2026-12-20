import { absoluteInterval, dateOrdinal, durationMinutes, isTimedItem } from "./schedule.js";

function dateFromOrdinal(ordinal) {
  return new Date(ordinal * 86400000).toISOString().slice(0, 10);
}

export function placeTasksInOpenSlots(tasks, busyItems, {
  startDate,
  endDate,
  windowStart,
  windowEnd,
}) {
  const firstDay = dateOrdinal(startDate);
  const lastDay = dateOrdinal(endDate);
  const occupied = busyItems.filter(isTimedItem).map(absoluteInterval);
  const scheduled = [];
  const unscheduled = [];
  let taskIndex = 0;

  for (let day = firstDay; day <= lastDay && taskIndex < tasks.length; day += 1) {
    const dayStart = day * 1440;
    const workStart = Math.max(dayStart + 8 * 60, windowStart ?? dayStart);
    const workEnd = Math.min(dayStart + 22 * 60, windowEnd ?? (lastDay + 1) * 1440);
    let cursor = workStart;
    const dayBusy = occupied
      .filter((interval) => interval.end > dayStart && interval.start < dayStart + 1440)
      .map((interval) => ({
        start: Math.max(dayStart, interval.start),
        end: Math.min(dayStart + 1440, interval.end),
      }))
      .sort((a, b) => a.start - b.start);

    while (taskIndex < tasks.length) {
      const task = tasks[taskIndex];
      const minutes = Math.max(1, Math.round(task.estimatedMinutes ?? task.durationMinutes ?? 30));
      let candidate = cursor;
      for (const interval of dayBusy) {
        if (candidate + minutes <= interval.start) break;
        if (candidate < interval.end) candidate = interval.end;
      }
      if (candidate + minutes > workEnd) break;

      const startMinute = candidate - dayStart;
      const endMinute = startMinute + minutes;
      const item = {
        ...task,
        date: dateFromOrdinal(day),
        endDate: dateFromOrdinal(day),
        startTime: `${String(Math.floor(startMinute / 60)).padStart(2, "0")}:${String(startMinute % 60).padStart(2, "0")}`,
        endTime: `${String(Math.floor(endMinute / 60)).padStart(2, "0")}:${String(endMinute % 60).padStart(2, "0")}`,
        duration: null,
        endsNextDay: false,
      };
      scheduled.push(item);
      const interval = { start: candidate, end: candidate + minutes };
      occupied.push(interval);
      dayBusy.push({ start: interval.start, end: interval.end });
      dayBusy.sort((a, b) => a.start - b.start);
      cursor = interval.end;
      taskIndex += 1;
    }
  }

  for (; taskIndex < tasks.length; taskIndex += 1) {
    const { estimatedMinutes, durationMinutes: plannedDuration, ...task } = tasks[taskIndex];
    unscheduled.push({
      ...task,
      estimatedMinutes: estimatedMinutes ?? plannedDuration ?? 30,
      reason: "No conflict-free work-hour slot was available before the deadline.",
    });
  }
  return { scheduled, unscheduled };
}

export function normalizePlanDurations(subtasks, targetMinutes) {
  if (!subtasks.length) return [];
  const weights = subtasks.map((task) => Math.max(1, Number(task.estimatedMinutes) || 30));
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  const durations = weights.map((weight) => Math.floor((weight / weightTotal) * targetMinutes));
  let remaining = targetMinutes - durations.reduce((sum, minutes) => sum + minutes, 0);
  for (let index = 0; remaining > 0; index = (index + 1) % durations.length) {
    durations[index] += 1;
    remaining -= 1;
  }
  return subtasks.flatMap((task, index) => {
    let remainingMinutes = durations[index];
    const blocks = [];
    const blockCount = Math.ceil(remainingMinutes / 90);
    while (remainingMinutes > 0) {
      const blockMinutes = Math.min(remainingMinutes, 90);
      const blockNumber = blocks.length + 1;
      blocks.push({
        ...task,
        title: blockCount > 1 ? `${task.title} (Part ${blockNumber})` : task.title,
        estimatedMinutes: blockMinutes,
      });
      remainingMinutes -= blockMinutes;
    }
    return blocks;
  });
}

export function scheduledDuration(item) {
  return isTimedItem(item) ? durationMinutes(item) : Number(item.duration) || 30;
}
