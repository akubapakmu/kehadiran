# PRIMA Absensi, SMP 1 Dawe Kudus

A student arrival app based on a QR code that contains only the NISN. The duty teacher scans the QR with a laptop or phone camera, or enters the NISN manually with a reason when the camera or card is unavailable. The system stores one attendance record per student per school day.

Staff sign in with a username and password, or with a Google account that an admin allowed. Students do not use this app. After sign-in, Home shows the task for the current role. A duty teacher is sent to Scan QR.

A homeroom teacher views and corrects their class records. TU and the headmaster read the recap. Staff download Excel, PDF, or a JPG flyer according to their permission. Admin manages the school and data backups.

## Tech stack

- **Backend and hosting:** Hono 5 and TypeScript on Cloudflare Workers (`cf` and `@cloudflare/vite-plugin`, single origin), Zod validation, Hono RPC, sessions through `jose`, and time zones through `date-fns` plus `@date-fns/tz`.
- **Database and auth:** Cloud Firestore through the REST API and a service account, plus Firebase Authentication.
- **Object storage:** one private Cloudflare R2 bucket bound as `STORAGE`. The Worker serves `school-assets/`, `exports/`, `imports/`, and `backups/`. The `students/` prefix is reserved and unused.
- **Frontend and UI:** React 19, Vite 8, TanStack Router, TanStack Query, TanStack Table, Tailwind CSS v4, shadcn/ui, Radix UI, Hugeicons, React Hook Form, and Sonner.
- **QR and export:** `barcode-detector` (`zxing-wasm`), `qrcode`, lazy `exceljs`, `jspdf` plus `jspdf-autotable`, and canvas JPEG.
- **Repository tooling:** `pnpm`, Biome, Vitest, and GitHub Actions. Node.js `>=26.0.0`.

Automatic backup runs on the last day of each month at 22:00 Asia/Jakarta. Admin can also create a backup immediately. Backups are kept for 1,095 days. Automatic restore is not available.

## Run locally

Use Node.js `>=26.0.0` and `pnpm >=10`.

1. Copy the local configuration examples. Git ignores both copies.

   ```sh
   cp .dev.vars.example .dev.vars
   cp .env.example .env.local
   ```

2. Fill the secrets in `.dev.vars` and the Firebase variables in `.env.local`.
3. Install dependencies and start the development server:

   ```sh
   pnpm install
   pnpm dev
   ```

## Main commands

| Command                                          | Purpose                                                 |
| ------------------------------------------------ | ------------------------------------------------------- |
| `pnpm dev`                                       | Run Vite and the local Cloudflare Worker                |
| `pnpm lint`                                      | Run Biome lint and format checks                        |
| `pnpm lint:fix`                                  | Fix Biome lint and format issues                        |
| `pnpm typecheck`                                 | Regenerate Cloudflare types and check TypeScript        |
| `pnpm test`                                      | Run the Vitest suite                                    |
| `pnpm build`                                     | Build the React and Worker bundles and check TypeScript |
| `pnpm secrets:sync -- --from-dev-vars --dry-run` | Dry-run secret sync to Cloudflare Workers               |
| `pnpm run cf:deploy`                             | Build and deploy the Worker and secrets to Cloudflare   |

## GitHub and Cloudflare secrets

These 13 secrets are stored in GitHub repository secrets for `akubapakmu/kehadiran` and are wired in `.github/workflows/deploy.yml`:

| Secret                                                                                                   | Location                        | Purpose                                                                                                                |
| -------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`                                                                                   | GitHub secret                   | Authenticate `cf deploy` and secret sync in CI                                                                         |
| `R2_ACCOUNT_ID`                                                                                          | GitHub secret                   | Used as `CLOUDFLARE_ACCOUNT_ID` for Worker and R2 deploy                                                               |
| `R2_BUCKET_NAME`                                                                                         | GitHub secret                   | Production R2 bucket name read by `cloudflare.config.ts`                                                               |
| `FIREBASE_SERVICE_ACCOUNT_JSON`                                                                          | GitHub secret and Worker secret | Firestore REST service-account credentials                                                                             |
| `FIREBASE_WEB_API_KEY`                                                                                   | GitHub secret and Worker secret | Username and password sign-in through Firebase Identity Toolkit                                                        |
| `SESSION_SECRET`                                                                                         | GitHub secret and Worker secret | Random secret of at least 32 characters for session and CSRF signing                                                   |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | GitHub secret, Vite build       | Firebase Web SDK config for Sign in with Google. `VITE_FIREBASE_PROJECT_ID` is also the `FIREBASE_PROJECT_ID` fallback |
| `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                                                | GitHub secret                   | S3-compatible R2 credentials for external tooling                                                                      |

## Documents

- [Attendance design](docs/absensi/rancangan.md)
- [Session context](docs/agent/CONTEXT.md)
- [Decisions](docs/agent/DECISIONS.md)
- [Task list and remaining work](docs/agent/TASKS.md)
- [Progress](docs/agent/PROGRESS.md)
- [Agent workflow](docs/agent/README.md)
- [Product](PRODUCT.md)
- [Design](DESIGN.md)
- [Impeccable skill](.agents/skills/impeccable/SKILL.md)
- [Plain Indonesian UI copy](.agents/skills/bahasa-indonesia-plain/SKILL.md)
- [Illustration agent](.agents/illustration/SKILL.md)
- [Gerbang pagi release note](changelog/gerbang-pagi.mdx)
- [Attendance, recap, and download release note](changelog/absensi-rekap-ekspor.mdx)
- [Changelog images](docs/changelog_images.md)
