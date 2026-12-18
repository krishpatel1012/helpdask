import { groq } from "@ai-sdk/groq";

type Model = ReturnType<typeof groq>;

// The HTTP status and message of a failed model call. The SDK throws an APICallError, or after
// its own retries a RetryError with the last one in `lastError`. Read by shape, not with the
// SDK's classes, so tests can fake the "ai" module.
function callError(error: unknown): { statusCode?: unknown; message?: unknown } {
  if (typeof error !== "object" || error === null) return {};
  return "lastError" in error ? callError(error.lastError) : error;
}

function isRateLimit(error: unknown) {
  return callError(error).statusCode === 429;
}

// True when Groq refused a call because the day's quota is used up, not the minute's. Its message
// then says "... on requests per day (RPD): Limit 100, ..." (or "tokens per day (TPD)").
export function isDailyLimit(error: unknown) {
  return isRateLimit(error) && /per day/i.test(String(callError(error).message));
}

// A model that answers with `primary`, or with `fallback` when Groq refuses the call because
// primary's limit is reached (each model has its own). It switches at once, inside one SDK try,
// so the caller's timeout covers both. Other errors are not a reason to switch.
export function withFallback(primary: Model, fallback: Model): Model {
  async function run<T>(call: (model: Model) => PromiseLike<T>): Promise<T> {
    try {
      return await call(primary);
    } catch (error) {
      if (!isRateLimit(error)) throw error;
      console.warn(`${primary.modelId} reached its limit, using ${fallback.modelId}.`);
      try {
        return await call(fallback);
      } catch (fallbackError) {
        // Only primary has a short wait: report that one, since trying again soon can work.
        throw isDailyLimit(fallbackError) && !isDailyLimit(error) ? error : fallbackError;
      }
    }
  }
  return {
    specificationVersion: primary.specificationVersion,
    provider: primary.provider,
    modelId: primary.modelId,
    supportedUrls: primary.supportedUrls,
    doGenerate: (options) => run((model) => model.doGenerate(options)),
    doStream: (options) => run((model) => model.doStream(options)),
  };
}

// The model the AI features use, through the Vercel AI SDK. The Groq provider reads
// GROQ_API_KEY from the environment.
export const replyModel = withFallback(groq("openai/gpt-oss-120b"), groq("openai/gpt-oss-20b"));

// True when the AI features can run. Without a key they answer 503 instead of failing at start.
export function aiConfigured() {
  return Boolean(process.env.GROQ_API_KEY);
}

// Keep the messages in sync with the AI errors in client/src/components/TicketReplies.tsx
// (polish) and client/src/components/TicketSummary.tsx (summary).
export const AI_BUSY_POLISH =
  "The AI is busy right now. Try again in a minute, or send your reply as it is.";
export const AI_BUSY_SUMMARY = "The AI is busy right now. Try again in a minute.";
export const AI_DAILY_LIMIT_POLISH =
  "The daily AI limit has been reached. Try again later, or send your reply as it is.";
export const AI_DAILY_LIMIT_SUMMARY = "The daily AI limit has been reached. Try again later.";

// `code` goes into the 503 response, so the client can tell the daily limit from a busy AI.
export class AiUnavailableError extends Error {
  constructor(
    message = AI_BUSY_POLISH,
    readonly code?: "daily_limit",
  ) {
    super(message);
  }
}

// The error to answer with after a failed model call.
export function aiUnavailable(error: unknown, busy: string, dailyLimit: string) {
  return isDailyLimit(error)
    ? new AiUnavailableError(dailyLimit, "daily_limit")
    : new AiUnavailableError(busy);
}
