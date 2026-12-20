import { Router } from "express";
import ScheduleItem from "../models/ScheduleItem.js";
import { breakDownGoal, createDailyBriefing, parseTask } from "../services/aiService.js";
import { absoluteInterval, dateOrdinal, durationMinutes, effectiveEndDate, localDateKey, nextDateKey, previousDateKey } from "../utils/schedule.js";
import { normalizePlanDurations, placeTasksInOpenSlots, scheduledDuration } from "../utils/aiScheduling.js";

const router = Router();
const categories = ["Coding", "Study", "Fitness", "Work", "Personal"];
const priorities = ["High", "Medium", "Low"];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isValidDate(value) {
  if (!datePattern.test(value || "")) return false;
  const parsed = new Date(`${value}T12:00:00`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function getContext(body = {}) {
  const now = new Date();
  const referenceDate = body.referenceDate || localDateKey(now);
  const referenceTime = body.referenceTime || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (!isValidDate(referenceDate) || !timePattern.test(referenceTime)) {
    return { error: "Provide a valid local reference date and time." };
  }
  return {
    referenceDate,
    referenceTime,
    timezone: typeof body.timezone === "string" && body.timezone.length <= 64 ? body.timezone : "local time",
  };
}

function validScheduleTask(task) {
  if (!task || typeof task.title !== "string" || !task.title.trim() || task.title.length > 120 || !isValidDate(task.date)) return false;
  if (!isValidDate(task.endDate) || task.endDate < task.date) return false;
  if (!categories.includes(task.category) || !priorities.includes(task.priority)) return false;
  if (!task.startTime && !task.endTime) return Number.isInteger(task.duration) && task.duration >= 1 && task.duration <= 1440;
  if (!timePattern.test(task.startTime || "") || !timePattern.test(task.endTime || "")) return false;
  return task.endDate > task.date || task.endTime > task.startTime;
}

router.post("/parse-task", async (req, res, next) => {
  try {
    const { text } = req.body;
    const context = getContext(req.body);
    if (context.error) return res.status(400).json({ error: context.error });
    if (typeof text !== "string" || !text.trim() || text.length > 1000) {
      return res.status(400).json({ error: "Enter a scheduling request of 1-1000 characters." });
    }
    const parsed = await parseTask(text.trim(), context);
    const hasValidEndDate = isValidDate(parsed.endDate) && parsed.endDate >= parsed.date;
    if (!parsed.startTime && !parsed.endTime) {
      parsed.startTime = "";
      parsed.endTime = "";
      parsed.endDate = hasValidEndDate ? parsed.endDate : parsed.date;
      parsed.duration = Math.max(1, Math.min(1440, Math.round(Number(parsed.duration) || 30)));
      parsed.endsNextDay = false;
    } else {
      parsed.duration = null;
      if (!hasValidEndDate || (parsed.endDate === parsed.date && parsed.endTime <= parsed.startTime)) {
        parsed.endDate = parsed.endTime <= parsed.startTime ? nextDateKey(parsed.date) : parsed.date;
      }
      parsed.endsNextDay = parsed.endDate > parsed.date;
    }
    if (!validScheduleTask(parsed)) return res.status(502).json({ error: "Gemini returned task data that does not match the schedule format. Try rephrasing the request." });
    res.json({ task: { ...parsed, title: parsed.title.trim() } });
  } catch (error) {
    next(error);
  }
});

router.post("/auto-plan", async (req, res, next) => {
  try {
    const { goal, topics, estimatedHours, deadline } = req.body;
    const context = getContext(req.body);
    if (context.error) return res.status(400).json({ error: context.error });
    const hours = Number(estimatedHours);
    if (typeof goal !== "string" || !goal.trim() || goal.length > 500) {
      return res.status(400).json({ error: "Provide a goal of 1-500 characters." });
    }
    if (!Array.isArray(topics) || !topics.length || topics.length > 50 ||
        topics.some((topic) => typeof topic !== "string" || !topic.trim() || topic.length > 120)) {
      return res.status(400).json({ error: "Provide 1-50 non-empty topics, each at most 120 characters." });
    }
    if (!Number.isFinite(hours) || hours <= 0 || hours > 500 || !isValidDate(deadline) || deadline < context.referenceDate) {
      return res.status(400).json({ error: "Provide estimated hours greater than 0 and at most 500, and a valid deadline on or after the local date." });
    }
    const generated = await breakDownGoal({
      goal: goal.trim(),
      topics: topics.map((topic) => topic.trim()),
      estimatedHours: hours,
      deadline,
      ...context,
    });
    if (!Array.isArray(generated.subtasks) || !generated.subtasks.length) {
      return res.status(502).json({ error: "Gemini did not return any subtasks. Try adding more detail to the goal." });
    }
    const validSubtasks = generated.subtasks.filter((task) =>
      typeof task.title === "string" && task.title.trim() && categories.includes(task.category) && priorities.includes(task.priority)
    ).slice(0, 20);
    if (!validSubtasks.length) return res.status(502).json({ error: "Gemini returned no usable subtasks. Try again with clearer topics." });

    const totalMinutes = Math.max(validSubtasks.length, Math.round(hours * 60));
    const subtasks = normalizePlanDurations(validSubtasks, totalMinutes)
      .map((task) => ({ ...task, title: task.title.slice(0, 120) }));
    const occupied = await ScheduleItem.find({
      date: { $gte: previousDateKey(context.referenceDate), $lte: deadline },
      startTime: { $ne: null },
      endTime: { $ne: null },
    });
    const windowStart = dateOrdinal(context.referenceDate) * 1440 +
      Math.max(8 * 60, Math.ceil((Number(context.referenceTime.slice(0, 2)) * 60 + Number(context.referenceTime.slice(3)) + 14) / 15) * 15);
    const windowEnd = (dateOrdinal(deadline) + 1) * 1440;
    const plan = placeTasksInOpenSlots(subtasks, occupied, {
      startDate: context.referenceDate,
      endDate: deadline,
      windowStart,
      windowEnd,
    });
    res.json({
      goal: goal.trim(),
      deadline,
      totalEstimatedMinutes: totalMinutes,
      ...plan,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/rebalance", async (req, res, next) => {
  try {
    const context = getContext(req.body);
    if (context.error) return res.status(400).json({ error: context.error });
    const todayOrdinal = dateOrdinal(context.referenceDate);
    const nowAbsolute = todayOrdinal * 1440 +
      Number(context.referenceTime.slice(0, 2)) * 60 + Number(context.referenceTime.slice(3));
    const missedCandidates = await ScheduleItem.find({
      date: { $gte: previousDateKey(context.referenceDate), $lte: context.referenceDate },
      startTime: { $ne: null },
      endTime: { $ne: null },
      completed: false,
    }).sort({ date: 1, startTime: 1 });
    const missed = missedCandidates.filter((item) => absoluteInterval(item).end <= nowAbsolute);
    if (!missed.length) {
      return res.json({
        briefing: "You are up to date. There are no missed schedule blocks from today or yesterday.",
        suggestions: [],
        unscheduled: [],
      });
    }

    const briefing = await createDailyBriefing({
      tasks: missed.map((item) => ({
        id: String(item._id),
        title: item.title,
        category: item.category,
        priority: item.priority,
        durationMinutes: scheduledDuration(item),
      })),
      ...context,
    });
    const byId = new Map(missed.map((item) => [String(item._id), item]));
    const ordered = [];
    for (const id of briefing.orderedTaskIds || []) {
      if (byId.has(id) && !ordered.includes(byId.get(id))) ordered.push(byId.get(id));
    }
    for (const item of missed) if (!ordered.includes(item)) ordered.push(item);
    const tasks = ordered.map((item) => ({
      itemId: String(item._id),
      title: item.title,
      category: item.category,
      priority: item.priority,
      estimatedMinutes: durationMinutes(item),
      oldDate: item.date,
      oldEndDate: effectiveEndDate(item),
      oldStartTime: item.startTime,
      oldEndTime: item.endTime,
    }));
    const horizonEnd = nowAbsolute + 48 * 60;
    const finalDate = new Date(horizonEnd * 60000).toISOString().slice(0, 10);
    const busy = await ScheduleItem.find({
      date: { $lte: finalDate },
      startTime: { $ne: null },
      endTime: { $ne: null },
      $or: [
        { endDate: { $gte: context.referenceDate } },
        { endDate: null, date: { $gte: previousDateKey(context.referenceDate) } },
      ],
    });
    const plan = placeTasksInOpenSlots(tasks, busy, {
      startDate: context.referenceDate,
      endDate: finalDate,
      windowStart: nowAbsolute,
      windowEnd: horizonEnd,
    });
    const originalById = new Map(tasks.map((task) => [task.itemId, task]));
    res.json({
      briefing: typeof briefing.briefing === "string" ? briefing.briefing : "Here are suggested times to catch up on missed schedule blocks.",
      suggestions: plan.scheduled.map((slot) => ({
        itemId: slot.itemId,
        title: slot.title,
        category: slot.category,
        priority: slot.priority,
        oldDate: originalById.get(slot.itemId).oldDate,
        oldEndDate: originalById.get(slot.itemId).oldEndDate,
        oldStartTime: originalById.get(slot.itemId).oldStartTime,
        oldEndTime: originalById.get(slot.itemId).oldEndTime,
        date: slot.date,
        endDate: slot.endDate,
        startTime: slot.startTime,
        endTime: slot.endTime,
        endsNextDay: slot.endsNextDay,
      })),
      unscheduled: plan.unscheduled.map((task) => ({
        itemId: task.itemId,
        title: task.title,
        reason: task.reason,
      })),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
