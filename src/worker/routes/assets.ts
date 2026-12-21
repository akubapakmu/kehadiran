import { Hono } from "hono";
import type { WorkerAppEnv } from "../lib/auth.ts";
import { buildR2Key, getCacheControlForPrefix } from "../lib/r2.ts";

export const assetsRoutes = new Hono<WorkerAppEnv>().get("/school/:filename", async (context) => {
  const storage = context.env.STORAGE;
  if (!storage) {
    return context.json({ message: "Penyimpanan Cloudflare R2 belum terikat." }, 503);
  }

  const filename = context.req.param("filename");
  let key: string;
  try {
    key = buildR2Key("schoolAssets", filename);
  } catch {
    return context.json({ message: "Nama berkas aset sekolah tidak valid." }, 400);
  }

  const object = await storage.get(key);
  if (!object) {
    return context.json({ message: "Aset sekolah tidak ditemukan." }, 404);
  }

  const headers = new Headers();
  headers.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  headers.set("Cache-Control", getCacheControlForPrefix("schoolAssets"));
  headers.set("X-Content-Type-Options", "nosniff");
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }

  return new Response(object.body, {
    status: 200,
    headers,
  });
});
