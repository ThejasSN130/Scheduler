import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    recipientNumber: { type: String, default: "" },
    remindersEnabled: { type: Boolean, default: true },
    morningBriefingEnabled: { type: Boolean, default: false },
    morningBriefingTime: { type: String, default: "08:00" },
    nightlySummaryEnabled: { type: Boolean, default: false },
    nightlySummaryTime: { type: String, default: "21:00" },
    lastMorningBriefDate: { type: String, default: "" },
    lastNightlySummaryDate: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("Settings", settingsSchema);
