import whatsappWeb from "whatsapp-web.js";
import qrcode from "qrcode-terminal";
import ChatMessage from "../models/ChatMessage.js";

const { Client, LocalAuth } = whatsappWeb;
let client = null;
let initializationPromise = null;
let status = "DISCONNECTED";
let qrCode = null;

function serviceError(message, statusCode) {
  const error = new Error(message);
  error.status = statusCode;
  return error;
}

export function formatWhatsAppPhone(phone) {
  if (typeof phone !== "string") throw serviceError("Provide a phone number with country code.", 400);
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = `91${digits.slice(1)}`;
  else if (digits.length === 10) digits = `91${digits}`;
  if (digits.length < 8 || digits.length > 15) {
    throw serviceError("Provide a valid phone number with country code (8-15 digits).", 400);
  }
  return `${digits}@c.us`;
}

export function getBotStatus() {
  return { status, qrCode: status === "QR_READY" ? qrCode : null };
}

export async function generateBotReply(senderPhone, text) {
  const normalized = text.trim().toLowerCase();
  if (/^(hi|hello|hey|help|menu)\b/.test(normalized)) {
    return [
      "Hi! I'm ANA, your schedule assistant.",
      "Send *help* to see this menu.",
      "Send *status* to check the chatbot connection.",
      "For schedule changes, use the ANA website.",
    ].join("\n");
  }
  if (normalized === "status") {
    return status === "CONNECTED"
      ? "ANA WhatsApp chatbot is connected and ready."
      : `ANA WhatsApp chatbot status: ${status}.`;
  }

  // Extend this handler with Gemini or sender-scoped MongoDB lookups as needed.
  return `I couldn't match that request yet. Send *help* for the available commands.`;
}

async function handleIncomingMessage(message) {
  const sender = message.from || "";
  if (!sender || sender === "status@broadcast" || sender.endsWith("@g.us") || sender.endsWith("@broadcast")) return;
  const text = typeof message.body === "string" ? message.body.trim() : "";
  if (!text) return;

  let senderName = message._data?.notifyName || message._data?.pushname || "User";
  try {
    const contact = await message.getContact();
    senderName = contact.pushname || contact.name || senderName;
  } catch (error) {
    senderName = message._data?.notifyName || message._data?.pushname || "User";
    console.warn("ANA WhatsApp contact name lookup failed:", error.message);
  }

  const log = await ChatMessage.create({
    sender,
    senderName,
    direction: "inbound",
    message: text,
    status: "received",
  });
  try {
    const reply = await generateBotReply(sender, text);
    await message.reply(reply);
    log.reply = reply;
    log.status = "replied";
  } catch (error) {
    log.status = "reply_failed";
    console.error("ANA WhatsApp auto-reply failed:", error.message);
  }
  await log.save();
}

export function initializeWhatsApp() {
  if (client && status !== "DISCONNECTED") return initializationPromise || Promise.resolve(getBotStatus());
  status = "INITIALIZING";
  qrCode = null;
  const activeClient = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    },
  });
  client = activeClient;
  activeClient.on("qr", (code) => {
    qrCode = code;
    status = "QR_READY";
    try {
      qrcode.generate(code, { small: true });
      console.info("Scan the WhatsApp QR code above to connect ANA.");
    } catch (error) {
      status = "DISCONNECTED";
      qrCode = null;
      console.error("ANA WhatsApp QR display failed:", error.message);
    }
  });
  activeClient.on("authenticated", () => {
    status = "INITIALIZING";
    qrCode = null;
    console.info("ANA WhatsApp session authenticated.");
  });
  activeClient.on("ready", () => {
    status = "CONNECTED";
    qrCode = null;
    console.info("ANA WhatsApp chatbot connected.");
  });
  activeClient.on("auth_failure", (message) => {
    status = "DISCONNECTED";
    qrCode = null;
    console.error("ANA WhatsApp authentication failed:", message);
  });
  activeClient.on("disconnected", (reason) => {
    status = "DISCONNECTED";
    qrCode = null;
    if (client === activeClient) {
      client = null;
      initializationPromise = null;
    }
    console.error("ANA WhatsApp disconnected:", reason);
  });
  activeClient.on("message", (message) => {
    void handleIncomingMessage(message).catch((error) => {
      console.error("ANA WhatsApp inbound message handling failed:", error);
    });
  });
  try {
    initializationPromise = activeClient.initialize().catch((error) => {
      if (client === activeClient) {
        status = "DISCONNECTED";
        qrCode = null;
        client = null;
        initializationPromise = null;
      }
      console.error("ANA WhatsApp initialization failed:", error.message);
      return getBotStatus();
    });
  } catch (error) {
    status = "DISCONNECTED";
    qrCode = null;
    if (client === activeClient) client = null;
    console.error("ANA WhatsApp initialization failed:", error.message);
    initializationPromise = Promise.resolve(getBotStatus());
  }
  return initializationPromise;
}

export async function sendWhatsAppMessage(phone, text) {
  if (typeof text !== "string" || !text.trim() || text.length > 4096) {
    throw serviceError("Enter a message of 1-4096 characters.", 400);
  }
  if (!client || status !== "CONNECTED") {
    throw serviceError("WhatsApp is not connected. Scan the QR code in the server terminal first.", 503);
  }
  const recipient = formatWhatsAppPhone(phone);
  const record = await ChatMessage.create({
    sender: recipient,
    senderName: "You",
    direction: "outbound",
    source: "website",
    message: text.trim(),
    status: "sending",
  });
  try {
    await client.sendMessage(recipient, text.trim());
  } catch (error) {
    record.status = "failed";
    try {
      await record.save();
    } catch (logError) {
      console.error("ANA WhatsApp failed-send log could not be saved:", logError.message);
    }
    throw serviceError(`WhatsApp could not send the message: ${error.message}`, 502);
  }
  record.status = "sent";
  await record.save();
  return record;
}
