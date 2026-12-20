import test from "node:test";
import assert from "node:assert/strict";
import { normalizePlanDurations, placeTasksInOpenSlots } from "../utils/aiScheduling.js";

test("places generated tasks only in conflict-free work-hour gaps", () => {
  const result = placeTasksInOpenSlots(
    [
      { title: "Review notes", estimatedMinutes: 30, category: "Study", priority: "High" },
      { title: "Practice questions", estimatedMinutes: 45, category: "Study", priority: "Medium" },
    ],
    [
      { date: "2026-12-16", startTime: "08:00", endTime: "09:00", endsNextDay: false },
      { date: "2026-12-16", startTime: "09:30", endTime: "10:30", endsNextDay: false },
    ],
    { startDate: "2026-12-16", endDate: "2026-12-16" }
  );

  assert.deepEqual(result.scheduled.map(({ startTime, endTime }) => [startTime, endTime]), [
    ["09:00", "09:30"],
    ["10:30", "11:15"],
  ]);
  assert.equal(result.unscheduled.length, 0);
});

test("reports tasks that cannot fit before the deadline", () => {
  const result = placeTasksInOpenSlots(
    [{ title: "Long task", estimatedMinutes: 900 }],
    [],
    { startDate: "2026-12-16", endDate: "2026-12-16" }
  );

  assert.equal(result.scheduled.length, 0);
  assert.equal(result.unscheduled[0].title, "Long task");
  assert.match(result.unscheduled[0].reason, /No conflict-free/);
});

test("splits normalized estimates into blocks no longer than 90 minutes", () => {
  const result = normalizePlanDurations([
    { title: "Study", estimatedMinutes: 30, category: "Study", priority: "High" },
    { title: "Review", estimatedMinutes: 60, category: "Study", priority: "Medium" },
  ], 240);

  assert.equal(result.reduce((total, task) => total + task.estimatedMinutes, 0), 240);
  assert.ok(result.every((task) => task.estimatedMinutes <= 90));
  assert.ok(result.some((task) => task.title === "Review (Part 1)"));
});
