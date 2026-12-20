import mongoose from "mongoose";

const routineBatchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    startDate: { type: String, required: true },
    days: { type: Number, required: true, min: 1, max: 365 },
    pattern: { type: String, required: true },
    routineType: { type: String, enum: ["Class Day", "Holiday", "Custom"], default: "Custom" },
    weekdays: { type: [Number], default: [] },
    customDates: { type: [String], default: [] },
    conflictMode: { type: String, required: true },
    itemCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("RoutineBatch", routineBatchSchema);
