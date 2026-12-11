import { Router } from "express";
import { prisma } from "../lib/db";

export const healthRouter = Router();

// GET /api/health: checks that the server is running and can reach the database.
healthRouter.get("/", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "ok" });
  } catch {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});
