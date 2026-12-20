import { Hono } from "hono";

const app = new Hono<{ Bindings: Cloudflare.Env }>();

app.get("/api/health", (context) => {
  return context.json({
    status: "ok",
    firebaseProjectConfigured: Boolean(context.env.FIREBASE_PROJECT_ID?.trim()),
    firebaseServiceAccountConfigured: Boolean(context.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()),
  });
});

app.notFound((context) => {
  return context.json({ message: "Rute API tidak tersedia." }, 404);
});

export default app;
