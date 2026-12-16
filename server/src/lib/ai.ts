import { groq } from "@ai-sdk/groq";

// The model the AI features use, through the Vercel AI SDK. The Groq provider reads
// GROQ_API_KEY from the environment.
export const replyModel = groq("openai/gpt-oss-120b");

// True when the AI features can run. Without a key they answer 503 instead of failing at start.
export function aiConfigured() {
  return Boolean(process.env.GROQ_API_KEY);
}

// Keep the messages in sync with the AI errors in client/src/components/TicketReplies.tsx
// (polish) and client/src/components/TicketSummary.tsx (summary).
export const AI_BUSY_POLISH =
  "The AI is busy right now. Try again in a minute, or send your reply as it is.";
export const AI_BUSY_SUMMARY = "The AI is busy right now. Try again in a minute.";

export class AiUnavailableError extends Error {
  constructor(message = AI_BUSY_POLISH) {
    super(message);
  }
}
