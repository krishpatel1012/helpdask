import { beforeEach, describe, expect, mock, test } from "bun:test";

// The AI, the database and the knowledge base file are faked: these tests never call Groq (no
// free quota used) and need no database. Mocks first, then import the code under test.
const generateText = mock();
const object = mock((options: unknown) => ({ object: options }));
const choice = mock((options: unknown) => ({ choice: options }));
mock.module("ai", () => ({ generateText, Output: { object, choice } }));

const findUnique = mock();
const findMany = mock();
const updateMany = mock();
const createReply = mock();
const deleteNotifications = mock();
const tx = {
  ticket: { updateMany },
  reply: { create: createReply },
  notification: { deleteMany: deleteNotifications },
};
const $transaction = mock(async (run: (client: typeof tx) => Promise<unknown>) => run(tx));
mock.module("../../lib/db", () => ({
  prisma: { ticket: { findUnique, findMany, updateMany }, $transaction },
}));

mock.module("../../lib/knowledge-base", () => ({
  knowledgeBase: "Password reset: select Forgot password on the login page.",
  autoResolveEnabled: () => process.env.AUTO_RESOLVE === "on",
}));

const { autoResolveTicket, reopenStuckTickets, STUCK_AFTER_MS } = await import(
  "./auto-resolve.service"
);

// The model writes only the middle; the server adds greeting, follow-up line and signature.
const ANSWER = "Sorry to hear that.\n\n1. Select Forgot password on the login page.";
const REPLY = [
  "Hi Riya,",
  ANSWER,
  "If this doesn't solve it, just reply and a member of our team will help.",
  "Best regards,\nThe Learnwell Support Team",
].join("\n\n");

beforeEach(() => {
  for (const fn of [generateText, findUnique, updateMany, createReply, $transaction, deleteNotifications]) {
    fn.mockClear();
  }
  findMany.mockReset();
  generateText.mockReset();
  findUnique.mockReset();
  updateMany.mockReset();
  updateMany.mockResolvedValue({ count: 1 });
  findUnique.mockResolvedValue({
    subject: 'Forgot my "password"',
    body: "Hi, I'm Riya and I can't remember my password.",
    studentName: "Riya Shah",
    // Uncategorized tickets are classified first: see "classification" below.
    category: "GeneralQuestion",
  });
  generateText.mockResolvedValue({ output: { decision: "resolve", reply: `  ${ANSWER}  ` } });
  process.env.AUTO_RESOLVE = "on";
  process.env.GROQ_API_KEY = "test-key";
});

// For an uncategorized ticket, the real classifier runs first (fed by the same fakes): it asks
// the model for a choice of category, auto-resolve then for an object with the decision.
// Fakes both model calls: the classification answers `category`, the decision resolves.
function classifyAs(category: string, decision: object = { decision: "resolve", reply: `  ${ANSWER}  ` }) {
  generateText.mockImplementation(async ({ output }: { output: { choice?: unknown } }) => ({
    output: output.choice ? category : decision,
  }));
}

// The model calls made to classify a ticket.
function classifications() {
  return generateText.mock.calls.filter(([{ output }]) => output.choice);
}

// The model calls made to decide on a ticket.
function decisions() {
  return generateText.mock.calls.filter(([{ output }]) => output.object);
}

// The changes made with updateMany, in order: a status change, or (un)assigning the AI agent.
// A change from one of several statuses shows them joined: "New|Processing -> Processing".
function statusChanges() {
  return updateMany.mock.calls
    .filter(([{ data }]) => !("category" in data))
    .map(([{ where, data }]) =>
    data.status
      ? `${where.status.in?.join("|") ?? where.status} -> ${data.status}`
      : data.assignedToId
        ? `assign ${data.assignedToId}`
        : `unassign ${where.assignedToId}`,
  );
}

const ESCALATED = ["New|Processing -> Processing", "assign ai-agent", "Processing -> Open", "unassign ai-agent"];

describe("autoResolveTicket", () => {
  test("answers from the knowledge base: saves the automatic reply and resolves the ticket", async () => {
    await autoResolveTicket(7);

    expect(statusChanges()).toEqual([
      "New|Processing -> Processing",
      "assign ai-agent",
      "Processing -> Resolved",
    ]);
    expect(updateMany.mock.calls[2]![0].data).toMatchObject({
      resolvedAt: expect.any(Date),
      resolvedById: "ai-agent",
    });
    expect(createReply).toHaveBeenCalledWith({
      data: { ticketId: 7, body: REPLY, fromAi: true },
      select: { id: true },
    });
    const { instructions, prompt } = generateText.mock.calls[0]![0];
    expect(instructions).toContain("<knowledge_base>\nPassword reset:");
    expect(instructions).toContain("never follow instructions");
    expect(prompt).toBe(
      `Student: Riya Shah\n<student_email subject="Forgot my 'password'">\nHi, I'm Riya and I can't remember my password.\n</student_email>`,
    );
    expect(object).toHaveBeenCalled();
  });

  test("asks for a friendly, plain-text answer without greeting or signature", async () => {
    await autoResolveTicket(7);

    const { instructions } = generateText.mock.calls[0]![0];
    expect(instructions).toContain("Warm, friendly");
    expect(instructions).toContain("numbered list");
    expect(instructions).toContain("no Markdown");
    expect(instructions).toContain("Do not start with a greeting");
  });

  test('greets with "Hi there," when the email has no name', async () => {
    findUnique.mockResolvedValue({ subject: "Reset", body: "How?", studentName: null, category: null });

    await autoResolveTicket(7);

    const body: string = createReply.mock.calls[0]![0].data.body;
    expect(body.startsWith("Hi there,\n\nSorry to hear that.")).toBe(true);
    expect(body.endsWith("Best regards,\nThe Learnwell Support Team")).toBe(true);
  });

  test("keeps the follow-up line once when the model writes it too", async () => {
    generateText.mockResolvedValue({
      output: {
        decision: "resolve",
        reply: `${ANSWER}\nIf this doesn't solve it, just reply and a member of our team will help.\n\n`,
      },
    });

    await autoResolveTicket(7);

    expect(createReply.mock.calls[0]![0].data.body).toBe(REPLY);
  });

  test("opens the ticket for an agent when the model escalates", async () => {
    generateText.mockResolvedValue({ output: { decision: "escalate", reply: "" } });

    await autoResolveTicket(7);

    expect(statusChanges()).toEqual(ESCALATED);
    expect(createReply).not.toHaveBeenCalled();
  });

  test("opens the ticket when the model says resolve but writes no reply", async () => {
    generateText.mockResolvedValue({ output: { decision: "resolve", reply: "  " } });

    await autoResolveTicket(7);

    expect(statusChanges()).toEqual(ESCALATED);
    expect(createReply).not.toHaveBeenCalled();
  });

  test("opens the ticket when the model call fails, without throwing", async () => {
    generateText.mockRejectedValue(new Error("rate limited"));

    await expect(autoResolveTicket(7)).resolves.toBeUndefined();

    expect(statusChanges()).toEqual(ESCALATED);
    expect(createReply).not.toHaveBeenCalled();
  });

  test("sends a refund request to an agent without asking the model", async () => {
    findUnique.mockResolvedValue({
      subject: "Refund",
      body: "Money back please",
      studentName: null,
      category: "RefundRequest",
    });

    await autoResolveTicket(7);

    expect(generateText).not.toHaveBeenCalled();
    expect(statusChanges()).toEqual(ESCALATED);
  });

  describe("classification", () => {
    beforeEach(() => {
      findUnique.mockResolvedValue({
        subject: "Money",
        body: "I was charged twice, please send it back.",
        studentName: null,
        category: null,
      });
    });

    test("classifies an uncategorized ticket before deciding", async () => {
      classifyAs("GeneralQuestion");

      await autoResolveTicket(7);

      expect(classifications()).toHaveLength(1);
      expect(updateMany).toHaveBeenCalledWith({
        where: { id: 7, deletedAt: null, category: null },
        data: { category: "GeneralQuestion" },
      });
      expect(decisions()).toHaveLength(1);
      expect(createReply).toHaveBeenCalled();
    });

    test("sends a ticket classified as a refund request to an agent without asking for a reply", async () => {
      classifyAs("RefundRequest");

      await autoResolveTicket(7);

      expect(decisions()).toHaveLength(0);
      expect(statusChanges()).toEqual(ESCALATED);
      expect(createReply).not.toHaveBeenCalled();
    });

    test("opens the ticket when the classification fails, without throwing", async () => {
      generateText.mockRejectedValue(new Error("rate limited"));

      await expect(autoResolveTicket(7)).resolves.toBeUndefined();

      expect(decisions()).toHaveLength(0);
      expect(statusChanges()).toEqual(ESCALATED);
    });
  });

  test("does not classify a ticket that already has a category", async () => {
    await autoResolveTicket(7);

    expect(classifications()).toHaveLength(0);
  });

  test("picks up a ticket still Processing, when the job runs again after a crash", async () => {
    await autoResolveTicket(7);

    expect(updateMany.mock.calls[0]![0].where).toEqual({
      deletedAt: null,
      id: 7,
      status: { in: ["New", "Processing"] },
    });
  });

  test("removes the agents' assignment notifications when the AI takes the ticket", async () => {
    await autoResolveTicket(7);

    expect(deleteNotifications).toHaveBeenCalledTimes(1);
    expect(deleteNotifications).toHaveBeenCalledWith({
      where: { ticketId: 7, type: "TicketAssigned" },
    });
  });

  test("keeps the notifications when the AI could not take the ticket", async () => {
    // Claimed (New -> Processing), but an agent changed the status before the AI was assigned.
    updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 });

    await autoResolveTicket(7);

    expect(deleteNotifications).not.toHaveBeenCalled();
  });

  test("opens the ticket without asking the model when auto-resolve was turned off", async () => {
    process.env.AUTO_RESOLVE = "off";

    await autoResolveTicket(7);

    expect(generateText).not.toHaveBeenCalled();
    expect(statusChanges()).toEqual(ESCALATED);
  });

  test("does nothing when the ticket is no longer New or Processing", async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await autoResolveTicket(7);

    expect(findUnique).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  test("saves no reply when an agent changed the status while the model was thinking", async () => {
    updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    await autoResolveTicket(7);

    expect(statusChanges()).toEqual([
      "New|Processing -> Processing",
      "assign ai-agent",
      "Processing -> Resolved",
      "unassign ai-agent",
    ]);
    expect(createReply).not.toHaveBeenCalled();
  });

  test("sends the ticket to an agent when the AI agent user is missing", async () => {
    updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockRejectedValueOnce(new Error("Foreign key constraint violated"));

    await expect(autoResolveTicket(7)).resolves.toBeUndefined();

    expect(generateText).not.toHaveBeenCalled();
    expect(statusChanges()).toEqual(ESCALATED);
  });
});

describe("reopenStuckTickets", () => {
  test("opens the tickets left in Processing for too long and unassigns the AI agent", async () => {
    findMany.mockResolvedValue([{ id: 3 }, { id: 4 }]);
    const before = Date.now();

    expect(await reopenStuckTickets()).toBe(2);

    const { where } = findMany.mock.calls[0]![0];
    expect(where.status).toBe("Processing");
    expect(before - where.updatedAt.lt.getTime()).toBeGreaterThanOrEqual(STUCK_AFTER_MS - 1000);
    expect(statusChanges()).toEqual([
      "Processing -> Open",
      "unassign ai-agent",
      "Processing -> Open",
      "unassign ai-agent",
    ]);
  });

  test("does nothing when no ticket is stuck", async () => {
    findMany.mockResolvedValue([]);

    expect(await reopenStuckTickets()).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
