import test from "node:test";
import assert from "node:assert/strict";
import { durationMinutes, effectiveEndDate, intervalsOverlap } from "../utils/schedule.js";

test("computes duration for same-day, overnight, and multi-day blocks", () => {
  assert.equal(durationMinutes({ date: "2026-12-20", endDate: "2026-12-20", startTime: "09:00", endTime: "10:30" }), 90);
  assert.equal(durationMinutes({ date: "2026-12-20", endDate: "2026-12-21", startTime: "23:00", endTime: "07:00" }), 480);
  assert.equal(durationMinutes({ date: "2026-12-20", endDate: "2026-12-22", startTime: "09:00", endTime: "17:00" }), 3360);
});

test("derives effectiveEndDate for legacy endsNextDay items", () => {
  assert.equal(effectiveEndDate({ date: "2026-12-20", endsNextDay: false }), "2026-12-20");
  assert.equal(effectiveEndDate({ date: "2026-12-20", endsNextDay: true }), "2026-12-21");
  assert.equal(effectiveEndDate({ date: "2026-12-20", endDate: "2026-12-23", endsNextDay: true }), "2026-12-23");
});

test("detects overlap across multi-day blocks", () => {
  const multiDay = { date: "2026-12-20", endDate: "2026-12-22", startTime: "09:00", endTime: "17:00" };
  assert.equal(intervalsOverlap(multiDay, { date: "2026-12-21", endDate: "2026-12-21", startTime: "12:00", endTime: "13:00" }), true);
  assert.equal(intervalsOverlap(multiDay, { date: "2026-12-22", endDate: "2026-12-22", startTime: "17:00", endTime: "18:00" }), false);
});
