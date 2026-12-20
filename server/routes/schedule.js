import { Router } from "express";
import ScheduleItem from "../models/ScheduleItem.js";
import {
  absoluteInterval,
  dateFromOrdinal,
  dateOrdinal,
  durationMinutes,
  effectiveEndDate,
  intervalsOverlap,
  isTimedItem,
  minutesToTime,
  nextDateKey,
  previousDateKey,
  timeToMinutes,
} from "../utils/schedule.js";

const router = Router();
const categories = ["Coding", "Study", "Fitness", "Work", "Personal"];
const priorities = ["High", "Medium", "Low"];

function validDate(value) {
  const parsed = new Date(`${value}T12:00:00`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function resolveEndDate(body) {
  if (body.endDate) return body.endDate;
  if (body.endsNextDay && validDate(body.date)) return nextDateKey(body.date);
  return body.date;
}

function validateItem(body, allowBacklog = true) {
  const { title, date, startTime, endTime, duration, category, priority } = body;
  if (!title?.trim() || !validDate(date)) return "A title and valid start date are required.";
  const endDate = resolveEndDate(body);
  if (!validDate(endDate)) return "A valid end date is required.";
  if (endDate < date) return "End date cannot be before start date.";
  if (category && !categories.includes(category)) return "Invalid category.";
  if (priority && !priorities.includes(priority)) return "Invalid priority.";
  if (!startTime && !endTime && allowBacklog) {
    if (!Number.isInteger(Number(duration)) || Number(duration) < 1) return "Backlog tasks need a duration in minutes.";
    return null;
  }
  if (!startTime || !endTime || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime)) {
    return "A valid start and end time are required.";
  }
  const hasExplicitEndDate = Boolean(body.endDate);
  if (hasExplicitEndDate && endDate === date && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    return "End time must be after start time on the same date, or set a later end date.";
  }
  if (!hasExplicitEndDate) {
    const endsNextDay = body.endsNextDay ?? timeToMinutes(endTime) <= timeToMinutes(startTime);
    if ((endsNextDay && timeToMinutes(endTime) > timeToMinutes(startTime)) ||
        (!endsNextDay && timeToMinutes(endTime) <= timeToMinutes(startTime))) {
      return "An overnight block must end at or before its start time.";
    }
  }
  return null;
}

async function findConflictingItems(item, excludedId) {
  const itemEndDate = effectiveEndDate(item);
  const filter = {
    date: { $lte: itemEndDate },
    startTime: { $ne: null },
    endTime: { $ne: null },
    $or: [
      { endDate: { $gte: item.date } },
      { endDate: null, date: { $gte: previousDateKey(item.date) } },
    ],
  };
  if (excludedId) filter._id = { $ne: excludedId };
  const candidates = await ScheduleItem.find(filter);
  return candidates.filter((candidate) => intervalsOverlap(item, candidate));
}

router.get("/", async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.date) {
      filter.$or = [
        { date: req.query.date },
        { date: { $lt: req.query.date }, endDate: { $gte: req.query.date } },
        { date: previousDateKey(req.query.date), endsNextDay: true, endDate: null },
      ];
    }
    else if (req.query.from || req.query.to) {
      const dateRange = {};
      if (req.query.from) dateRange.$gte = req.query.from;
      if (req.query.to) dateRange.$lte = req.query.to;
      filter.$or = [{ date: dateRange }];
      if (req.query.from) {
        filter.$or.push(
          { date: { $lt: req.query.from }, endDate: { $gte: req.query.from } },
          { date: previousDateKey(req.query.from), endsNextDay: true, endDate: null }
        );
      }
    }
    const items = await ScheduleItem.find(filter).sort({ date: 1, startTime: 1, createdAt: 1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const validationError = validateItem(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    const startTime = req.body.startTime || null;
    const endTime = req.body.endTime || null;
    const endDate = req.body.endDate || (
      startTime && (req.body.endsNextDay ?? timeToMinutes(endTime) <= timeToMinutes(startTime))
        ? nextDateKey(req.body.date)
        : req.body.date
    );
    const itemData = {
      ...req.body,
      startTime,
      endTime,
      endDate,
      notes: typeof req.body.notes === "string" ? req.body.notes.trim() : "",
      duration: startTime ? null : Number(req.body.duration),
      endsNextDay: Boolean(startTime && endDate > req.body.date),
    };
    if (itemData.startTime && (await findConflictingItems(itemData)).length) {
      return res.status(409).json({ error: "This time block overlaps another scheduled block." });
    }
    const item = await ScheduleItem.create(itemData);
    res.status(201).json(item);
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const existing = await ScheduleItem.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Schedule item not found." });
    const nextItem = { ...existing.toObject(), ...req.body };
    if (!("endDate" in req.body) && ("startTime" in req.body || "endTime" in req.body || "endsNextDay" in req.body)) {
      const overnight = req.body.endsNextDay ?? timeToMinutes(nextItem.endTime) <= timeToMinutes(nextItem.startTime);
      nextItem.endDate = overnight ? nextDateKey(nextItem.date) : nextItem.date;
    } else if (!nextItem.endDate) {
      nextItem.endDate = effectiveEndDate(nextItem);
    }
    nextItem.endsNextDay = Boolean(nextItem.startTime && nextItem.endDate > nextItem.date);
    const validationError = validateItem(nextItem, false);
    if (validationError) return res.status(400).json({ error: validationError });
    if (nextItem.startTime && (await findConflictingItems(nextItem, existing._id)).length) {
      return res.status(409).json({ error: "This time block overlaps another scheduled block." });
    }
    const update = { ...req.body, endDate: nextItem.endDate, endsNextDay: nextItem.endsNextDay };
    if (typeof update.notes === "string") update.notes = update.notes.trim();
    const item = await ScheduleItem.findByIdAndUpdate(existing._id, update, { returnDocument: "after", runValidators: true });
    res.json(item);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await ScheduleItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ error: "Schedule item not found." });
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

router.post("/auto-slot", async (req, res, next) => {
  try {
    const { itemId, date } = req.body;
    const item = await ScheduleItem.findById(itemId);
    if (!item || isTimedItem(item)) return res.status(404).json({ error: "Unscheduled task not found." });
    if (!validDate(date)) return res.status(400).json({ error: "A valid date is required." });
    const duration = Number(item.duration);
    const dayStart = dateOrdinal(date) * 1440;
    const blocks = await ScheduleItem.find({
      date: { $lte: date },
      startTime: { $ne: null },
      endTime: { $ne: null },
      $or: [
        { endDate: { $gte: date } },
        { endDate: null, date: { $gte: previousDateKey(date) } },
      ],
    });
    const occupied = blocks.map((block) => absoluteInterval(block))
      .filter((interval) => interval.end > dayStart && interval.start < dayStart + 1440)
      .map((interval) => ({ start: Math.max(0, interval.start - dayStart), end: Math.min(1440, interval.end - dayStart) }))
      .sort((a, b) => a.start - b.start);
    let start = 8 * 60;
    const latestStart = 22 * 60 - duration;
    for (const interval of occupied) {
      if (start + duration <= interval.start) break;
      start = Math.max(start, interval.end);
    }
    if (start > latestStart) return res.status(409).json({ error: "No available gap long enough for this task today." });
    item.date = date;
    item.endDate = date;
    item.startTime = minutesToTime(start);
    item.endTime = minutesToTime(start + duration);
    item.duration = null;
    item.endsNextDay = false;
    item.notified = false;
    await item.save();
    res.json(item);
  } catch (error) {
    next(error);
  }
});

router.post("/push", async (req, res, next) => {
  try {
    const { date, minutes = 15 } = req.body;
    const shift = Number(minutes);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || ![15, 30].includes(shift)) {
      return res.status(400).json({ error: "Choose a valid date and a 15- or 30-minute shift." });
    }
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const remaining = await ScheduleItem.find({ date, completed: false, startTime: { $ne: null } }).sort({ startTime: 1 });
    const toShift = remaining.filter((item) => date !== today || timeToMinutes(item.startTime) > nowMinutes);
    if (!toShift.length) return res.json({ shifted: 0, items: [] });
    const shifted = toShift.map((item) => {
      const startAbs = dateOrdinal(item.date) * 1440 + timeToMinutes(item.startTime) + shift;
      const endAbs = startAbs + durationMinutes(item);
      const startDate = dateFromOrdinal(Math.floor(startAbs / 1440));
      const endDate = dateFromOrdinal(Math.floor(endAbs / 1440));
      return {
        item,
        startAbs,
        startDate,
        endDate,
        startTime: minutesToTime(startAbs % 1440),
        endTime: minutesToTime(endAbs % 1440),
        endsNextDay: endDate > startDate,
      };
    });
    if (shifted.some(({ startDate }) => startDate !== date)) {
      return res.status(409).json({ error: "Shifting these blocks would move a start time into the next day." });
    }
    const maxEndDate = shifted.reduce((max, entry) => entry.endDate > max ? entry.endDate : max, date);
    const stationary = await ScheduleItem.find({
      date: { $lte: maxEndDate },
      _id: { $nin: shifted.map(({ item }) => item._id) },
      startTime: { $ne: null },
      endTime: { $ne: null },
      $or: [
        { endDate: { $gte: date } },
        { endDate: null, date: { $gte: previousDateKey(date) } },
      ],
    });
    const collision = shifted.some(({ endDate, startTime, endTime, endsNextDay }) =>
      stationary.some((other) => intervalsOverlap(
        { date, endDate, startTime, endTime, endsNextDay },
        other
      ))
    );
    if (collision) return res.status(409).json({ error: "The ripple shift conflicts with a completed or earlier block." });
    const updates = shifted.map(({ item, endDate, startTime, endTime, endsNextDay }) => ({
      updateOne: { filter: { _id: item._id }, update: { $set: { endDate, startTime, endTime, endsNextDay, notified: false } } },
    }));
    await ScheduleItem.bulkWrite(updates);
    res.json({ shifted: shifted.length, items: await ScheduleItem.find({ _id: { $in: shifted.map(({ item }) => item._id) } }).sort({ startTime: 1 }) });
  } catch (error) {
    next(error);
  }
});

export default router;
