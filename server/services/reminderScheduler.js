import cron from "node-cron";
import ScheduleItem from "../models/ScheduleItem.js";
import Settings from "../models/Settings.js";
import { formatTime12, localDateKey, timeToMinutes } from "../utils/schedule.js";
import { sendWhatsAppMessage } from "./whatsappCloudService.js";

function currentTimeKey(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function startReminderScheduler() {
  cron.schedule("* * * * *", async () => {
    try {
      const now = new Date();
      const date = localDateKey(now);
      const settings = await Settings.findOne();
      if (!settings) return;
      const recipient = settings.recipientNumber || process.env.MY_WHATSAPP_NUMBER;
      if (settings.remindersEnabled) {
        const target = timeToMinutes(currentTimeKey(now)) + 10;
        const startTime = `${String(Math.floor(target / 60) % 24).padStart(2, "0")}:${String(target % 60).padStart(2, "0")}`;
        const reminderDate = target >= 24 * 60
          ? localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
          : date;
        const upcoming = await ScheduleItem.find({ date: reminderDate, startTime, completed: false, notified: false });
        for (const item of upcoming) {
          await sendWhatsAppMessage(recipient, `ANA reminder: "${item.title}" starts at ${formatTime12(item.startTime)} in 10 minutes.`);
          await ScheduleItem.updateOne({ _id: item._id, notified: false }, { $set: { notified: true } });
        }
      }
      const nowTime = currentTimeKey(now);
      if (settings.morningBriefingEnabled && settings.morningBriefingTime === nowTime && settings.lastMorningBriefDate !== date) {
        const items = await ScheduleItem.find({ date, startTime: { $ne: null } }).sort({ startTime: 1 });
        const list = items.length ? items.map((item) => `${formatTime12(item.startTime)} ${item.title}`).join("\n") : "No scheduled blocks today.";
        await sendWhatsAppMessage(recipient, `ANA morning briefing\n${list}`);
        settings.lastMorningBriefDate = date;
        await settings.save();
      }
      if (settings.nightlySummaryEnabled && settings.nightlySummaryTime === nowTime && settings.lastNightlySummaryDate !== date) {
        const items = await ScheduleItem.find({ date, startTime: { $ne: null } });
        const done = items.filter((item) => item.completed).length;
        await sendWhatsAppMessage(recipient, `ANA nightly summary: completed ${done} of ${items.length} scheduled blocks today.`);
        settings.lastNightlySummaryDate = date;
        await settings.save();
      }
    } catch (error) {
      console.error("ANA reminder scheduler failed:", error);
    }
  });
}
