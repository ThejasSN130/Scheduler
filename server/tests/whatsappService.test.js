import test from "node:test";
import assert from "node:assert/strict";
import { formatWhatsAppPhone, generateBotReply, getBotStatus, sendWhatsAppMessage } from "../services/whatsappService.js";

test("formats 10-digit Indian numbers and preserves explicit international codes", () => {
  assert.equal(formatWhatsAppPhone("98765 43210"), "919876543210@c.us");
  assert.equal(formatWhatsAppPhone("+1 (415) 555-2671"), "14155552671@c.us");
  assert.equal(formatWhatsAppPhone("0091 98765 43210"), "919876543210@c.us");
});

test("rejects invalid numbers and sends while disconnected", async () => {
  assert.throws(() => formatWhatsAppPhone("123"), { status: 400 });
  await assert.rejects(
    sendWhatsAppMessage("919876543210", "Hello"),
    { status: 503 }
  );
});

test("exposes a disconnected initial state and replies to help keywords", async () => {
  assert.equal(getBotStatus().status, "DISCONNECTED");
  assert.match(await generateBotReply("919876543210@c.us", "help"), /Send \*status\*/);
  assert.match(await generateBotReply("919876543210@c.us", "hey ana"), /Hi! I'm ANA/);
  assert.match(await generateBotReply("919876543210@c.us", "status"), /status: DISCONNECTED/);
});
