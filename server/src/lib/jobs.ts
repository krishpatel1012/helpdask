import { PgBoss } from "pg-boss";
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

type ClassifyTicketJob = { ticketId: number };

let started = false;

// Starts the job queue and its workers. Called once by src/index.ts before the server listens.
export async function startJobs() {
  await boss.start();
  // A failed model call is retried 3 times, 30 s, 60 s and 120 s later.
  await boss.createQueue(CLASSIFY_TICKET, { retryLimit: 3, retryDelay: 30, retryBackoff: true });
  await boss.work<ClassifyTicketJob>(CLASSIFY_TICKET, async ([job]) => {
    await classifyTicket(job!.data.ticketId);
  });
  started = true;
}

export async function stopJobs() {
  if (started) await boss.stop();
}

// Queues the AI classification of a new ticket. Returns as soon as the job is saved.
export async function queueTicketClassification(ticketId: number) {
  await boss.send(CLASSIFY_TICKET, { ticketId } satisfies ClassifyTicketJob);
}
