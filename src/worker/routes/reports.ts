import { Hono } from "hono";
import { requireAuth, type WorkerAppEnv } from "../lib/auth.ts";

export const reportsRoutes = new Hono<WorkerAppEnv>().use("*", requireAuth);
