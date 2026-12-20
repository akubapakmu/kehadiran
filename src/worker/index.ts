import { Hono } from "hono";
import { R2_PREFIXES } from "../shared/domain.ts";
import { inspectWorkerEnv } from "./lib/env.ts";

const app = new Hono<{ Bindings: Cloudflare.Env }>()
  .basePath("/api")
  .get("/health", (context) => {
    const { checks } = inspectWorkerEnv(context.env);

    return context.json({
      status: "ok" as const,
      runtime: "cloudflare-workers" as const,
      timestamp: new Date().toISOString(),
      storagePrefixes: Object.values(R2_PREFIXES),
      checks,
    });
  })
  .notFound((context) => {
    return context.json({ message: "Rute API tidak tersedia." }, 404);
  })
  .onError((error, context) => {
    console.error("Unhandled API error:", error.message);
    return context.json({ message: "Terjadi kesalahan internal pada server." }, 500);
  });

export type AppType = typeof app;
export default app;
