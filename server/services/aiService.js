import { GoogleGenAI } from "@google/genai";

const categories = ["Coding", "Study", "Fitness", "Work", "Personal"];
const priorities = ["High", "Medium", "Low"];

function getClient() {
  if (!process.env.GEMINI_API_KEY) {
    const error = new Error("Gemini is not configured. Add GEMINI_API_KEY to server/.env.");
    error.status = 503;
    throw error;
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_FALLBACK_MODELS = ["gemini-3.8-flash"];

function getModelCandidates() {
  const primary = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const configuredFallbacks = process.env.GEMINI_FALLBACK_MODELS
    ? process.env.GEMINI_FALLBACK_MODELS.split(",").map((name) => name.trim()).filter(Boolean)
    : DEFAULT_FALLBACK_MODELS;
  return [...new Set([primary, DEFAULT_MODEL, ...configuredFallbacks].filter(Boolean))];
}

function isRetryableError(error) {
  const status = Number(error?.status) || 0;
  return (
    error?.name === "TimeoutError" ||
    error?.name === "AbortError" ||
    error?.name === "APIConnectionTimeoutError" ||
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

function formatProviderError(providerError, model) {
  const status = Number(providerError?.status) || 0;
  const timedOut =
    providerError?.name === "TimeoutError" ||
    providerError?.name === "AbortError" ||
    providerError?.name === "APIConnectionTimeoutError";
  if (timedOut) {
    return "Gemini took too long to respond. Try again or choose a faster model in GEMINI_MODEL.";
  }
  if (status === 401 || status === 403) {
    return "Gemini rejected the API key or the key does not have Gemini API access.";
  }
  if (status === 404) {
    return `Gemini model "${model}" is unavailable. Set GEMINI_MODEL to a model available to your API key.`;
  }
  if (status === 429) {
    return "Gemini request quota or rate limit was reached. Check the API key's quota and try again later.";
  }
  if (status === 400) {
    return "Gemini rejected the request format. Check that the selected model supports structured JSON output.";
  }
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return "Gemini is temporarily unavailable or overloaded. Try again shortly or set GEMINI_MODEL to gemini-3.5-flash-lite.";
  }
  return "Gemini could not be reached. Check network access and the configured API key.";
}

async function generateStructuredContent(contents, responseSchema) {
  const ai = getClient();
  const candidates = getModelCandidates();
  let response;
  let lastError;
  let lastModel = candidates[0];

  for (let index = 0; index < candidates.length; index += 1) {
    const model = candidates[index];
    lastModel = model;
    try {
      response = await ai.interactions.create({
        model,
        input: contents,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: responseSchema,
        },
        generation_config: {
          thinking_level: "low",
          max_output_tokens: 2048,
        },
      }, {
        timeout_ms: index < candidates.length - 1 ? 15000 : 30000,
        retries: { strategy: "none" },
      });
      lastError = null;
      break;
    } catch (providerError) {
      lastError = providerError;
      const status = Number(providerError?.status) || 0;
      const label = status ? `HTTP ${status}` : (providerError?.name || "Error");
      console.error(`Gemini request failed for ${model} (${label}).`);
      if (!isRetryableError(providerError) || index === candidates.length - 1) {
        break;
      }
      console.warn(`Retrying Gemini request with fallback model ${candidates[index + 1]}.`);
    }
  }

  if (lastError) {
    const error = new Error(formatProviderError(lastError, lastModel));
    error.status = 502;
    throw error;
  }

  if (!response.output_text) {
    const error = new Error("Gemini returned an empty response. Try again.");
    error.status = 502;
    throw error;
  }
  try {
    return JSON.parse(response.output_text);
  } catch {
    const error = new Error("Gemini returned invalid structured data. Try again.");
    error.status = 502;
    throw error;
  }
}

const taskSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    date: { type: "string" },
    endDate: { type: "string" },
    startTime: { type: "string" },
    endTime: { type: "string" },
    duration: { type: "integer" },
    category: { type: "string", enum: categories },
    priority: { type: "string", enum: priorities },
  },
  required: ["title", "date", "endDate", "startTime", "endTime", "duration", "category", "priority"],
};

export async function parseTask(text, { referenceDate, referenceTime, timezone }) {
  return generateStructuredContent(
    `Convert this scheduling request into one task. Return a title of at most 120 characters, a local start calendar date (date) as YYYY-MM-DD, a local end calendar date (endDate) as YYYY-MM-DD, 24-hour HH:mm start/end times, an estimated duration in minutes, one exact category from ${categories.join(", ")}, and one exact priority from ${priorities.join(", ")}. If no specific time is given, use empty strings for both time fields and estimate a duration from 15 to 180 minutes. Do not invent a specific time when none is stated. Resolve relative dates using the supplied local date and timezone. If the date is omitted, use the supplied local date. For same-day tasks, set endDate equal to date. For overnight or multi-day tasks (for example, sleep from 11pm to 7am), set endDate to the actual ending date after date. If priority is omitted, use Medium. If category is omitted, infer the best fit or use Personal.\n\nLocal date: ${referenceDate}\nLocal time: ${referenceTime}\nTimezone: ${timezone}\nRequest: ${JSON.stringify(text)}`,
    taskSchema
  );
}

const planSchema = {
  type: "object",
  properties: {
    subtasks: { type: "string" },
  },
  required: ["subtasks"],
};

export async function breakDownGoal({ goal, topics, estimatedHours, deadline, referenceDate, timezone }) {
  const maxSubtasks = Math.min(8, Math.max(1, Math.ceil(estimatedHours * 2)));
  const result = await generateStructuredContent(
    `Split this goal into at most ${maxSubtasks} concise, actionable subtasks. Use the supplied topics and fit the total estimated hours. Return the subtasks as plain lines inside the subtasks field, with exactly four fields per line separated by " | ": short task title | estimated minutes (15-180) | category (${categories.join(", ")}) | priority (${priorities.join(", ")}). Do not use markdown, dates, times, or extra explanations.\n\nGoal: ${JSON.stringify(goal)}\nTopics: ${JSON.stringify(topics)}\nTotal estimate: ${estimatedHours} hours\nDeadline: ${deadline}\nTimezone: ${timezone}`,
    planSchema
  );
  if (typeof result.subtasks !== "string") return { subtasks: [] };
  const subtasks = result.subtasks.split(/\r?\n/).flatMap((line) => {
    const [title, rawMinutes, rawCategory, rawPriority] = line.split("|").map((part) => part.trim());
    const estimatedMinutes = Number(rawMinutes);
    if (!title || !Number.isInteger(estimatedMinutes) || estimatedMinutes < 15 || estimatedMinutes > 180) return [];
    return [{
      title: title.replace(/^\d+[.)]\s*/, "").slice(0, 120),
      estimatedMinutes,
      category: categories.includes(rawCategory) ? rawCategory : "Study",
      priority: priorities.includes(rawPriority) ? rawPriority : "Medium",
    }];
  });
  return { subtasks };
}

const briefingSchema = {
  type: "object",
  properties: {
    briefing: { type: "string" },
    orderedTaskIds: { type: "array", items: { type: "string" } },
  },
  required: ["briefing", "orderedTaskIds"],
};

export async function createDailyBriefing({ tasks, referenceDate, referenceTime, timezone }) {
  return generateStructuredContent(
    `Prepare a concise, supportive daily briefing for these incomplete schedule items that were missed by the given local time. Order their IDs by urgency and practical priority for rescheduling. Include only IDs provided. Do not create or alter any task data.\n\nLocal date: ${referenceDate}\nLocal time: ${referenceTime}\nTimezone: ${timezone}\nMissed tasks: ${JSON.stringify(tasks)}`,
    briefingSchema
  );
}
