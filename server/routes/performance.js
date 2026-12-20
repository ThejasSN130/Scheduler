import { Router } from "express";
import ScheduleItem from "../models/ScheduleItem.js";
import { dailyMoneyUsed } from "../utils/performance.js";
import { durationMinutes, isTimedItem, timeToMinutes } from "../utils/schedule.js";

const router = Router();

function validDate(value) {
  const parsed = new Date(`${value}T12:00:00`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

router.get("/", async (req, res, next) => {
  try {
    const { from, to } = req.query;
    if (!validDate(from) || !validDate(to) || from > to) {
      return res.status(400).json({ error: "Provide a valid from and to date range." });
    }
    const items = await ScheduleItem.find({ date: { $gte: from, $lte: to }, startTime: { $ne: null }, endTime: { $ne: null } });
    const days = new Map();
    const categories = new Map();
    const slots = new Map();
    let completed = 0;
    let plannedMinutes = 0;
    let completedMinutes = 0;
    for (const item of items) {
      if (!isTimedItem(item)) continue;
      const duration = durationMinutes(item);
      plannedMinutes += duration;
      if (!days.has(item.date)) days.set(item.date, { date: item.date, plannedHours: 0, completedHours: 0, total: 0, completed: 0 });
      const day = days.get(item.date);
      day.total += 1;
      day.plannedHours += duration / 60;
      if (item.completed) {
        completed += 1;
        day.completed += 1;
        day.completedHours += duration / 60;
        completedMinutes += duration;
      } else {
        const slot = `${String(Math.floor(timeToMinutes(item.startTime) / 60)).padStart(2, "0")}:00`;
        slots.set(slot, (slots.get(slot) || 0) + 1);
      }
      categories.set(item.category, (categories.get(item.category) || 0) + duration);
    }
    const daily = [...days.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => ({ ...day, moneyUsed: dailyMoneyUsed(day.total, day.completed) }));
    const moneyUsed = daily.reduce((total, day) => total + day.moneyUsed, 0);
    const mostSkipped = [...slots.entries()].sort((a, b) => b[1] - a[1])[0];
    res.json({
      executionScore: items.length ? Math.round((completed / items.length) * 100) : 0,
      scheduledHours: Number((plannedMinutes / 60).toFixed(1)),
      completedHours: Number((completedMinutes / 60).toFixed(1)),
      completedBlocks: completed,
      totalBlocks: items.length,
      moneyUsed,
      daily,
      categories: [...categories.entries()].map(([name, minutes]) => ({ name, hours: Number((minutes / 60).toFixed(1)) })),
      mostSkippedSlot: mostSkipped ? { time: mostSkipped[0], skipped: mostSkipped[1] } : null,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
