import { Router } from "express";
import ChatMessage from "../models/ChatMessage.js";
import Settings from "../models/Settings.js";
import { sendWhatsAppMessage as sendCloudWhatsAppMessage } from "../services/whatsappCloudService.js";
import { formatWhatsAppPhone, generateBotReply, getBotStatus, sendWhatsAppMessage } from "../services/whatsappService.js";

const router = Router();
const defaults = {
  recipientNumber: process.env.MY_WHATSAPP_NUMBER || "",
  remindersEnabled: true,
  morningBriefingEnabled: false,
  morningBriefingTime: "08:00",
  nightlySummaryEnabled: false,
  nightlySummaryTime: "21:00",
};

function requireLocalAdmin(req, res, next) {
  const address = req.socket.remoteAddress || req.ip || "";
  if (!/^(::1|127(?:\.\d{1,3}){3}|::ffff:127(?:\.\d{1,3}){3})$/.test(address)) {
    return res.status(403).json({ error: "The WhatsApp dashboard is available only from this machine." });
  }
  next();
}

router.get("/status", requireLocalAdmin, (_req, res) => {
  res.json(getBotStatus());
});

router.get("/logs", requireLocalAdmin, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.phone) {
      filter.sender = formatWhatsAppPhone(String(req.query.phone));
    }
    const logs = await ChatMessage.find(filter).sort({ timestamp: -1 }).limit(100).lean();
    res.json(logs);
  } catch (error) {
    next(error);
  }
});

router.post("/website-chat/preview", requireLocalAdmin, async (req, res, next) => {
  const { message } = req.body;
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Provide a non-empty message." });
  }
  if (message.length > 4096) {
    return res.status(400).json({ error: "Message must be 4096 characters or fewer." });
  }

  try {
    const text = message.trim();
    const reply = await generateBotReply("website@local", text);
    const log = await ChatMessage.create({
      sender: "website@local",
      senderName: "Website",
      direction: "inbound",
      source: "website",
      message: text,
      reply,
      status: "replied",
    });
    res.status(201).json({ reply, log });
  } catch (error) {
    next(error);
  }
});

router.post("/website-chat", requireLocalAdmin, async (req, res, next) => {
  const { phone, message } = req.body;
  if (typeof phone !== "string" || typeof message !== "string" || !phone.trim() || !message.trim()) {
    return res.status(400).json({ error: "Provide a phone number and a non-empty message." });
  }
  if (message.length > 4096) {
    return res.status(400).json({ error: "Message must be 4096 characters or fewer." });
  }

  let promptLog;
  try {
    const recipient = formatWhatsAppPhone(phone);
    if (getBotStatus().status !== "CONNECTED") {
      const error = new Error("WhatsApp is not connected. Scan the QR code in the server terminal first.");
      error.status = 503;
      throw error;
    }

    promptLog = await ChatMessage.create({
      sender: recipient,
      senderName: "Website",
      direction: "inbound",
      source: "website",
      message: message.trim(),
      status: "received",
    });
    const reply = await generateBotReply(recipient, message.trim());
    const outboundLog = await sendWhatsAppMessage(phone, reply);
    promptLog.reply = reply;
    promptLog.status = "replied";
    await promptLog.save();
    res.status(201).json({ reply, outboundLog });
  } catch (error) {
    if (promptLog) {
      promptLog.status = "reply_failed";
      try {
        await promptLog.save();
      } catch (logError) {
        console.error("ANA website prompt failure could not be logged:", logError.message);
      }
    }
    next(error);
  }
});

router.post("/send", requireLocalAdmin, async (req, res, next) => {
  try {
    const { phone, message } = req.body;
    if (typeof phone !== "string" || typeof message !== "string" || !phone.trim() || !message.trim()) {
      return res.status(400).json({ error: "Provide a phone number and a non-empty message." });
    }
    const log = await sendWhatsAppMessage(phone, message);
    res.status(201).json(log);
  } catch (error) {
    next(error);
  }
});

router.get("/settings", async (_req, res, next) => {
  try {
    const settings = await Settings.findOneAndUpdate({}, { $setOnInsert: defaults }, { upsert: true, returnDocument: "after" });
    res.json(settings);
  } catch (error) {
    next(error);
  }
});

router.put("/settings", async (req, res, next) => {
  try {
    const booleanFields = ["remindersEnabled", "morningBriefingEnabled", "nightlySummaryEnabled"];
    const timeFields = ["morningBriefingTime", "nightlySummaryTime"];
    if (typeof req.body.recipientNumber !== "string" ||
        booleanFields.some((key) => key in req.body && typeof req.body[key] !== "boolean") ||
        timeFields.some((key) => key in req.body && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(req.body[key]))) {
      return res.status(400).json({ error: "Provide a phone number, boolean notification toggles, and valid times." });
    }
    const settings = await Settings.findOneAndUpdate({}, { $set: req.body }, { upsert: true, returnDocument: "after", runValidators: true });
    res.json(settings);
  } catch (error) {
    next(error);
  }
});

router.post("/test", async (req, res, next) => {
  try {
    const settings = await Settings.findOne();
    const recipient = req.body.recipientNumber || settings?.recipientNumber || process.env.MY_WHATSAPP_NUMBER;
    const result = await sendCloudWhatsAppMessage(recipient, "ANA test ping: your WhatsApp integration is ready.");
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
