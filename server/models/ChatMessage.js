import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema({
  sender: { type: String, required: true, trim: true },
  senderName: { type: String, default: "User", trim: true },
  direction: { type: String, enum: ["inbound", "outbound"], required: true },
  source: { type: String, enum: ["whatsapp", "website"], default: "whatsapp" },
  message: { type: String, required: true, trim: true },
  reply: { type: String, default: "" },
  status: { type: String, default: "delivered" },
  timestamp: { type: Date, default: Date.now },
});

chatMessageSchema.index({ timestamp: -1 });
chatMessageSchema.index({ sender: 1, timestamp: -1 });

export default mongoose.model("ChatMessage", chatMessageSchema);
