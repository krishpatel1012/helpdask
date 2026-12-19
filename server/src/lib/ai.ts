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

// True when another model may well answer: this one's limit is reached, or Groq is overloaded
// (498) or failing (5xx).
function isBusy(error: unknown) {
  const { statusCode } = callError(error);
  return isRateLimit(error) || statusCode === 498 || (typeof statusCode === "number" && statusCode >= 500);
}

// A model that answers with the first of `models` that isn't busy (each has its own limit). It
// switches at once, inside one SDK try, so the caller's timeout covers all of them. Any other
// error of the first model (e.g. a bad request) is thrown; a later model that fails that way
// (e.g. Groq withdrew it) is skipped.
export function withFallback(primary: Model, ...fallbacks: Model[]): Model {
  async function run<T>(call: (model: Model) => PromiseLike<T>): Promise<T> {
    const busy: unknown[] = [];
    for (const model of [primary, ...fallbacks]) {
      try {
        return await call(model);
      } catch (error) {
        const unavailable = model !== primary && typeof callError(error).statusCode === "number";
        if (!isBusy(error) && !unavailable) throw error;
        if (isBusy(error)) busy.push(error);
        console.warn(`${model.modelId} is not available (${callError(error).statusCode}).`);
      }
    }
    // Report a model with a short wait if there is one, since trying again soon can work.
    throw busy.find((error) => !isDailyLimit(error)) ?? busy[0];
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

// `model` without reasoning, whatever effort the caller asks for. For Qwen: its thinking could
// end up in the answer, and it answers sooner without. (gpt-oss can't turn it off.)
export function withoutReasoning(model: Model): Model {
  type Options = Parameters<Model["doGenerate"]>[0];
  const change = (options: Options): Options => ({
    ...options,
    providerOptions: {
      ...options.providerOptions,
      groq: { ...options.providerOptions?.groq, reasoningEffort: "none" },
    },
  });
  return {
    specificationVersion: model.specificationVersion,
    provider: model.provider,
    modelId: model.modelId,
    supportedUrls: model.supportedUrls,
    doGenerate: (options) => model.doGenerate(change(options)),
    doStream: (options) => model.doStream(change(options)),
  };
}

// The models the AI features use, through the Vercel AI SDK. The Groq provider reads
// GROQ_API_KEY from the environment.
const large = groq("openai/gpt-oss-120b");
const small = groq("openai/gpt-oss-20b");

// For the background jobs (classify, auto-resolve).
export const replyModel = withFallback(large, small);

// For Summarize and Polish, where an agent waits for the answer and reads it: one more model.
// Not for auto-resolve, whose answers nobody checks. Groq lists Qwen as a preview model, so it
// may disappear: it is then skipped.
export const assistModel = withFallback(large, small, withoutReasoning(groq("qwen/qwen3.8-27b")));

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
