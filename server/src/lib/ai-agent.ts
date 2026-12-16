// The "AI" agent: a user row (created by src/seed.ts) that auto-resolve assigns tickets to while
// it works on them, and keeps on the tickets it resolved. It has no password (no account row),
// so nobody can sign in as it. It is hidden from user management and can't be assigned by hand.
export const AI_AGENT_ID = "ai-agent";
export const AI_AGENT_NAME = "AI";
export const AI_AGENT_EMAIL = "ai@ticketman.local";
