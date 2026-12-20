import { createFirestoreClient } from "../src/worker/firestore.ts";

try {
  const firestore = await createFirestoreClient(process.env);
  const databases = await firestore.listDatabases();
  if (databases.length === 0) {
    console.error("Proyek dapat diakses, tetapi tidak ada database Firestore yang ditemukan.");
    process.exitCode = 1;
  } else {
    console.table(databases.map(({ name, locationId, databaseEdition, type }) => ({
      database: name.split("/").at(-1),
      lokasi: locationId ?? "tidak dilaporkan",
      edisi: databaseEdition ?? "tidak dilaporkan",
      mode: type ?? "tidak dilaporkan",
    })));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
