import * as Sentry from "@sentry/bun";
import { PgBoss } from "pg-boss";
import { autoResolveTicket, reopenStuckTickets } from "../modules/tickets/auto-resolve.service";
import { classifyTicket } from "../modules/tickets/classify.service";

// Background jobs with pg-boss: a job queue stored in PostgreSQL (its own "pgboss" schema,
// created on the first start). Uses the direct connection: pg-boss takes advisory locks,
// which a pooler (Neon's -pooler host) does not keep.
const boss = new PgBoss({
  connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
  max: 3,
});
boss.on("error", (error) => console.error("Background jobs:", error));

const CLASSIFY_TICKET = "classify-ticket";
const AUTO_RESOLVE_TICKET = "auto-resolve-ticket";

type ClassifyTicketJob = { ticketId: number };
type AutoResolveTicketJob = { ticketId: number };

let started = false;

// How often to look for tickets auto-resolve left in Processing (see reopenStuckTickets).
const STUCK_CHECK_INTERVAL_MS = 10 * 60_000;
let stuckCheck: ReturnType<typeof setInterval> | undefined;

function checkStuckTickets() {
  reopenStuckTickets().catch((error: unknown) =>
    console.error("Opening tickets left in Processing failed:", error),
  );
}

// Starts the job queue and its workers. Called once by src/index.ts before the server listens.
export async function startJobs() {
  await boss.start();
  // A failed model call is retried 3 times, 30 s, 60 s and 120 s later.
  await boss.createQueue(CLASSIFY_TICKET, { retryLimit: 3, retryDelay: 30, retryBackoff: true });
  await boss.work<ClassifyTicketJob>(CLASSIFY_TICKET, async ([job]) => {
    try {
      await classifyTicket(job!.data.ticketId);
    } catch (error) {
      // pg-boss records the failure and retries; report it too.
      Sentry.captureException(error, { tags: { job: CLASSIFY_TICKET } });
      throw error;
    }
  });
  // autoResolveTicket never throws (a failure sends the ticket to an agent), so the one retry
  // only covers a crash in the middle of a job.
  await boss.createQueue(AUTO_RESOLVE_TICKET, { retryLimit: 1, retryDelay: 30 });
  await boss.work<AutoResolveTicketJob>(AUTO_RESOLVE_TICKET, async ([job]) => {
    const { ticketId } = job!.data;
    try {
      await autoResolveTicket(ticketId);
    } catch (error) {
      Sentry.captureException(error, { tags: { job: AUTO_RESOLVE_TICKET } });
      throw error;
    }
    // Auto-resolve classifies the ticket itself. If that failed (or auto-resolve was turned off)
    // it is still uncategorized: the classify job, with its retries, picks it up. It does nothing
    // when the ticket already has a category.
    await queueTicketClassification(ticketId).catch((error: unknown) =>
      console.error(`Queuing the classification of ticket ${ticketId} failed:`, error),
    );
  });
  started = true;
  checkStuckTickets();
  stuckCheck = setInterval(checkStuckTickets, STUCK_CHECK_INTERVAL_MS);
}

export async function stopJobs() {
  clearInterval(stuckCheck);
  if (started) await boss.stop();
}

// Queues the AI classification of a new ticket. Returns as soon as the job is saved.
export async function queueTicketClassification(ticketId: number) {
  await boss.send(CLASSIFY_TICKET, { ticketId } satisfies ClassifyTicketJob);
}

// Queues the auto-resolve attempt for a New ticket. Returns as soon as the job is saved.
export async function queueTicketAutoResolve(ticketId: number) {
  await boss.send(AUTO_RESOLVE_TICKET, { ticketId } satisfies AutoResolveTicketJob);
}
