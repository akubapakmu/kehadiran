import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type Health = {
  status: "ok";
  firebaseProjectConfigured: boolean;
};

type Connection =
  | { status: "loading" }
  | { status: "ready"; health: Health }
  | { status: "failed" };

function App() {
  const [connection, setConnection] = useState<Connection>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      try {
        const response = await fetch("/api/health", { signal: controller.signal });

        if (!response.ok) {
          throw new Error("API tidak dapat dihubungi.");
        }

        const health: Health = await response.json();
        setConnection({ status: "ready", health });
      } catch {
        if (!controller.signal.aborted) {
          setConnection({ status: "failed" });
        }
      }
    }

    void checkApi();

    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>PRIMA Absensi</h1>
      <div role="status">
        {connection.status === "loading" && <p>Memeriksa API…</p>}
        {connection.status === "failed" && <p>API belum bisa dihubungi.</p>}
        {connection.status === "ready" && (
          <dl>
            <div>
              <dt>API Hono.js</dt>
              <dd>Terhubung</dd>
            </div>
            <div>
              <dt>Project ID Firebase</dt>
              <dd>{connection.health.firebaseProjectConfigured ? "Terisi" : "Belum diisi"}</dd>
            </div>
          </dl>
        )}
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
