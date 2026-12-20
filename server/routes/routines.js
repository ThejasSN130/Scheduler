import { Router } from "express";
import RoutineBatch from "../models/RoutineBatch.js";
import ScheduleItem from "../models/ScheduleItem.js";
import { intervalsOverlap, nextDateKey, previousDateKey, timeToMinutes } from "../utils/schedule.js";

const router = Router();
const patterns = ["All Days", "Weekdays Only", "Weekends Only", "Alternating Odd/Even Days", "Custom Schedule"];
const conflictModes = ["Skip Conflicting Slots", "Overwrite Existing Routine Blocks"];
const routineTypes = ["Class Day", "Holiday", "Custom"];

function validDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

router.get("/", async (_req, res, next) => {
  try {
    res.json(await RoutineBatch.find().sort({ createdAt: -1 }));
  } catch (error) {
    next(error);
  }
});

async function removeRoutineBlocks(items) {
  if (!items.length) return;
  const countsByBatch = new Map();
  for (const item of items) {
    const batchId = String(item.routineBatchId);
    countsByBatch.set(batchId, (countsByBatch.get(batchId) || 0) + 1);
  }
  await ScheduleItem.deleteMany({ _id: { $in: items.map((item) => item._id) } });
  await Promise.all([...countsByBatch].map(([batchId, count]) =>
    RoutineBatch.updateOne({ _id: batchId }, { $inc: { itemCount: -count } })
  ));
}

router.post("/", async (req, res, next) => {
  try {
    const { name, startDate, days, pattern, routineType = "Custom", weekdays = [], customDates = [], conflictMode, templates } = req.body;
    if (!name?.trim() || !validDate(startDate) || !Number.isInteger(Number(days)) || days < 1 || days > 365) {
      return res.status(400).json({ error: "Provide a routine name, valid start date, and 1-365 days." });
    }
    if (!patterns.includes(pattern) || !routineTypes.includes(routineType) || !conflictModes.includes(conflictMode) || !Array.isArray(templates) || !templates.length) {
      return res.status(400).json({ error: "Choose a valid pattern and conflict mode, and add at least one template." });
    }
    if (!Array.isArray(weekdays) || weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
        !Array.isArray(customDates) || customDates.some((date) => !validDate(date))) {
      return res.status(400).json({ error: "Choose valid weekly days and custom holiday dates." });
    }
    if (pattern === "Custom Schedule" && !weekdays.length && !customDates.length) {
      return res.status(400).json({ error: "Choose at least one weekday or custom date for this routine." });
    }
    for (const block of templates) {
      if (!block.title?.trim() || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(block.startTime || "") || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(block.endTime || "")) {
        return res.status(400).json({ error: "Each template needs a title and valid times." });
      }
      const endsNextDay = block.endsNextDay ?? timeToMinutes(block.endTime) <= timeToMinutes(block.startTime);
      if ((endsNextDay && timeToMinutes(block.endTime) > timeToMinutes(block.startTime)) ||
          (!endsNextDay && timeToMinutes(block.endTime) <= timeToMinutes(block.startTime))) {
        return res.status(400).json({ error: "An overnight template must end at or before its start time." });
      }
      if ((block.category && !["Coding", "Study", "Fitness", "Work", "Personal"].includes(block.category)) ||
          (block.priority && !["High", "Medium", "Low"].includes(block.priority))) {
        return res.status(400).json({ error: "Each template needs a valid category and priority." });
      }
    }

    const batch = await RoutineBatch.create({
      name: name.trim(),
      startDate,
      days: Number(days),
      pattern,
      routineType,
      weekdays: [...new Set(weekdays)],
      customDates: [...new Set(customDates)],
      conflictMode,
    });
    const generated = [];
    const skipped = [];
    const replaceIds = new Set();
    for (let offset = 0; offset < Number(days); offset += 1) {
      const current = new Date(`${startDate}T12:00:00`);
      current.setDate(current.getDate() + offset);
      const date = current.toISOString().slice(0, 10);
      const weekday = current.getDay();
      const matches = pattern === "All Days" ||
        (pattern === "Weekdays Only" && weekday >= 1 && weekday <= 5) ||
        (pattern === "Weekends Only" && (weekday === 0 || weekday === 6)) ||
        (pattern === "Alternating Odd/Even Days" && current.getDate() % 2 === 1) ||
        (pattern === "Custom Schedule" && (weekdays.includes(weekday) || customDates.includes(date)));
      if (!matches) continue;

      if (routineType === "Holiday" && customDates.includes(date)) {
        const oldRoutineBlocks = await ScheduleItem.find({ date, routineBatchId: { $ne: null } });
        await removeRoutineBlocks(oldRoutineBlocks);
      }
      const existing = await ScheduleItem.find({
        date: { $lte: nextDateKey(date) },
        startTime: { $ne: null },
        endTime: { $ne: null },
        $or: [
          { endDate: { $gte: date } },
          { endDate: null, date: { $gte: previousDateKey(date) } },
        ],
      });
      const previousGenerated = generated.filter((item) => item.date === previousDateKey(date));
      const acceptedForDate = [];
      for (const template of templates) {
        const endsNextDay = template.endsNextDay ?? timeToMinutes(template.endTime) <= timeToMinutes(template.startTime);
        const endDate = endsNextDay ? nextDateKey(date) : date;
        const notes = typeof template.notes === "string" ? template.notes.trim() : "";
        const candidate = { ...template, notes, date, endDate, endsNextDay };
        const collisions = [...existing, ...previousGenerated, ...acceptedForDate].filter((item) =>
          intervalsOverlap(candidate, item)
        );
        if (collisions.length && conflictMode === "Overwrite Existing Routine Blocks" && collisions.every((item) => item._id && item.routineBatchId)) {
          collisions.forEach((item) => replaceIds.add(String(item._id)));
          generated.push({ ...candidate, category: template.category, priority: template.priority, routineBatchId: batch._id });
          acceptedForDate.push(candidate);
        } else if (collisions.length) {
          skipped.push({ date, title: template.title });
        } else {
          const item = { ...candidate, category: template.category || "Personal", priority: template.priority || "Medium", routineBatchId: batch._id };
          generated.push(item);
          acceptedForDate.push(item);
        }
      }
    }
    if (replaceIds.size) {
      const replacedItems = await ScheduleItem.find({ _id: { $in: [...replaceIds] } });
      await removeRoutineBlocks(replacedItems);
    }
    const items = generated.length ? await ScheduleItem.insertMany(generated) : [];
    batch.itemCount = items.length;
    await batch.save();
    res.status(201).json({ batch, items, skipped });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const batch = await RoutineBatch.findByIdAndDelete(req.params.id);
    if (!batch) return res.status(404).json({ error: "Routine batch not found." });
    await ScheduleItem.deleteMany({ routineBatchId: batch._id });
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/items", async (req, res, next) => {
  try {
    res.json(await ScheduleItem.find({ routineBatchId: req.params.id }).sort({ date: 1, startTime: 1 }));
  } catch (error) {
    next(error);
  }
});

export default router;
