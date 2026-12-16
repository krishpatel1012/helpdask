import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aiConfigured } from "./ai";

// The support knowledge base the AI answers from: server/Knowledge-Base.md, read once at start.
// Edit that file and restart the server to change what the AI knows.
const KNOWLEDGE_BASE_PATH = join(import.meta.dir, "..", "..", "Knowledge-Base.md");

function loadKnowledgeBase() {
  try {
    const text = readFileSync(KNOWLEDGE_BASE_PATH, "utf8").trim();
    return text || null;
  } catch {
    console.warn(`No knowledge base at ${KNOWLEDGE_BASE_PATH}: auto-resolve is off.`);
    return null;
  }
}

export const knowledgeBase = loadKnowledgeBase();

// True when new tickets should be auto-resolved: turned on with AUTO_RESOLVE=on, and both an
// API key and the knowledge base are there.
export function autoResolveEnabled() {
  return process.env.AUTO_RESOLVE === "on" && aiConfigured() && knowledgeBase !== null;
}
