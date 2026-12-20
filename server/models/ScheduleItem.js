import mongoose from "mongoose";

const scheduleItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    endDate: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, default: null, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    endTime: { type: String, default: null, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    endsNextDay: { type: Boolean, default: false },
    duration: { type: Number, min: 1, default: null },
    category: {
      type: String,
      enum: ["Coding", "Study", "Fitness", "Work", "Personal"],
      default: "Personal",
    },
    priority: { type: String, enum: ["High", "Medium", "Low"], default: "Medium" },
    notes: { type: String, default: "", trim: true, maxlength: 2000 },
    completed: { type: Boolean, default: false },
    diverted: { type: Boolean, default: false },
    notified: { type: Boolean, default: false },
    routineBatchId: { type: mongoose.Schema.Types.ObjectId, ref: "RoutineBatch", default: null },
  },
  { timestamps: true }
);

scheduleItemSchema.index({ date: 1, startTime: 1 });
export default mongoose.model("ScheduleItem", scheduleItemSchema);
