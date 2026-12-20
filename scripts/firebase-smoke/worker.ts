import app from "../../src/worker/index";
import { createFirestoreClient } from "../../src/worker/firestore";

export default {
  async fetch(request: Request, env: Cloudflare.Env, context: ExecutionContext) {
    const { pathname } = new URL(request.url);
    if (pathname === "/read-fixture") {
      const firestore = await createFirestoreClient(env);
      const document = await firestore.readDocument("(default)", "primaSmoke", "abs-05");
      const missing = await firestore.readDocument("(default)", "primaSmoke", "missing");
      return Response.json({ document, missing });
    }
    if (pathname === "/list-databases") {
      const firestore = await createFirestoreClient(env);
      return Response.json(await firestore.listDatabases());
    }
    return app.fetch(request, env, context);
  },
};
