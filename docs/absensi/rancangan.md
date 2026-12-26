# School attendance design

The first version serves one school. The duty teacher scans a student QR code on arrival. The system stores one record per student per day. Admin sets the school time zone and the late threshold during initial setup.

Students carry a QR code that contains only the NISN. Students have no accounts and do not open the app. Five staff roles use the same sign-in page with a username and password, or a Google account allowed by admin.

Binding decisions are in [Decisions](../agent/DECISIONS.md). Remaining work is in the [task list](../agent/TASKS.md).

## App logos

The PRIMA landscape logo and SMP 1 Dawe Kudus are in `public/brand/logo-prima-landscape.png`. Use it on the Sign-in page and on flyer and PDF headers. The square SMP 1 Dawe emblem is in `public/brand/logo-smp-1-dawe-square.jpg`. Use it in compact navigation, the favicon, and QR cards. Keep each logo's proportions. Admin may replace logos by uploading them to file storage.

## Staff access

| Role             | Task                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin            | Manages staff accounts, access, homeroom assignment, the school calendar, time zone, late threshold, and data backups.                                                              |
| Headmaster       | Views school and class recap. Downloads Excel, recap PDF, and JPG flyer for the scope they can see.                                                                                 |
| TU               | Manages student and class data, imports Excel, views attendance and recap, and downloads reports and operational data according to permission. TU does not correct records.         |
| Duty teacher     | Scans the QR and checks the student identity from the result. When the camera fails or a student forgot the QR, the duty teacher may enter the NISN and a reason to record arrival. |
| Homeroom teacher | Views and corrects records for assigned classes. Includes a reason when correcting. Downloads the class report PDF and JPG flyer for assigned classes.                              |
| Student          | Carries the QR card. Student data is managed by TU.                                                                                                                                 |

The Worker checks permission on every operation, including reads and export. Homeroom access uses class assignment and the assignment period. Menu visibility follows the permission granted by the Worker.

A new homeroom teacher sees the full history of their class in the active school year. A former homeroom teacher sees history only during the assignment period, and cannot correct after the assignment ends (D-24, D-48).

Scan and manual entry: duty teacher and admin. View attendance: homeroom teacher, TU, headmaster, admin. Recap: headmaster, TU, homeroom teacher, admin (D-47).

## Main screens

| Screen           | Function                                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign in          | Username and password form, Sign in with Google, and staff account access status. This page also explains that students do not sign in. First-admin setup appears only when no staff account exists.                                                          |
| Scan QR          | Start camera, laptop webcam or phone camera preview, and the student, class, time, and status result. On a phone, the result appears first. Choose a camera when several devices exist. Stop closes the camera. Manual NISN entry asks for NISN and a reason. |
| Class attendance | Record table with sort and filter. The active homeroom teacher and admin can open a correction form with a reason. Download the class report PDF according to permission.                                                                                     |
| Student data     | Student search, class management, XLSX template, import preview, QR output, and student-list and class-list PDFs for TU and admin.                                                                                                                            |
| Recap            | Summary table by date, class, and status. Staff download Excel, PDF, or a daily JPG flyer according to permission.                                                                                                                                            |
| Administration   | School settings, holidays, logo upload, staff accounts, homeroom assignment, and data backups. Admin only.                                                                                                                                                    |

The scan screen can be used with one hand on a phone and can hold a wider preview on a laptop. On a phone, the name, class, and status result appears first so the duty teacher can read it while preparing the next student. Use text and icons to distinguish results. Announce result changes through a status area that a screen reader can read.

## Scanning and correction

1. The duty teacher signs in and opens Scan QR. After the teacher presses Start camera, the browser asks for camera permission. Use the built-in or USB webcam on a laptop. On a phone, prefer the rear camera when available. Show a camera choice after permission if the device has more than one camera.
2. `barcode-detector` (native `BarcodeDetector` with the `zxing-wasm` polyfill) reads the QR in the browser through `getUserMedia`. The app sends the read NISN to the Worker. The app releases the camera when the user closes the scanner, changes camera, leaves the page, or the tab becomes hidden.
3. The Worker checks permission, NISN format, student active status, and school-day configuration. Accept NISN as a 10-digit string so a leading zero stays intact.
4. Use Worker time and the school time zone to determine the local date. Arrival exactly at the threshold stays Present. Late applies after the threshold. Scanning on a holiday or outside an effective school day is rejected (D-23).
5. Firestore stores the record with the local date key and student ID. A transaction handles two concurrent scans and a repeated request. If a record already exists, return the stored time and status.
6. The app shows Present, Late, or Already recorded according to the Worker response. If the NISN is not registered or the camera fails, show the matching guidance.
7. The active homeroom teacher or admin submits a correction on an existing record. The reason is required and is 3 to 300 characters. The Worker stores the change and the audit record in one transaction. The audit includes actor, time, reason, and the previous and next values. A student with no record is shown as no record, not Absent (D-49).

Distinguish denied permission, no camera found, and camera in use by another app. When the connection drops, the scanner shows that the save result is not confirmed. The duty teacher can retry after reconnecting. A static QR can be copied, so the duty teacher matches the name and class on screen with the student who arrived.

### Manual entry

The duty teacher opens Manual entry when the camera fails or a student forgot the QR. The teacher enters the NISN and a reason of 3 to 300 characters. The Worker checks duty-teacher permission, NISN, active student, school day, and the required reason. Use the same local date, server time, and transaction as QR scanning. Store source Manual, the reason, the duty teacher UID, and the recording time on the created record. If a scan and a manual entry arrive together, keep one record and show the stored result.

## Tables and filters

Use TanStack Table (`@tanstack/react-table`) for React tables and shadcn/ui components with Radix UI for appearance. TanStack Table manages order, column filters, and pages. TanStack Query fetches data and caches results.

| Table      | Main filter and sort                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| Students   | Search name or NISN according to permission. Filter class and active status. Sort by name, NISN, or class. |
| Attendance | Filter date, class, and status. Sort by arrival time or student name.                                      |
| Recap      | Filter date or date range and class. Sort by class, date, or an available count column.                    |

Place active filters above the table and provide a Clear filters action. Show sort direction in the column header. On a phone, prefer the columns needed for the task and provide access to row detail.

For lists that span several pages, send filter and sort columns to the API before fetching a page. The Worker decides which columns are supported and checks permission. Use a cursor, a marker to continue from the previous page. Set a stable tie-breaker so rows with the same sort value stay readable. Export reads every result that matches the filter and permission, including rows on other pages. The `limit=all` parameter fetches every filtered row.

## Architecture

```mermaid
flowchart LR
    Browser["React + TanStack Router/Query/Table"] -->|"HTTPS + Hono RPC on one domain"| Worker["Hono.js + TypeScript API on Cloudflare Workers"]
    Browser -->|"Sign in with Google"| Auth["Firebase Authentication"]
    Worker -->|"Username login and session check (jose)"| Auth
    Worker -->|"Firestore REST with a service account"| DB["Cloud Firestore"]
    Worker -->|"Private R2 binding (STORAGE)"| R2["Cloudflare R2"]
```

| Part                  | Decision                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structure and tooling | Single package (`src/web`, `src/worker`, `src/shared`), `pnpm`, Biome (lint and format), Vitest (unit and Workers tests), GitHub Actions, Node.js 26.                                                                                                                                                                                                                                          |
| Frontend              | React 19, TypeScript, Vite 8, TanStack Router, TanStack Query, TanStack Table, React Hook Form + Zod, and Sonner.                                                                                                                                                                                                                                                                              |
| Interface             | Tailwind CSS v4, shadcn/ui with Radix UI primitives, and Hugeicons. Gerbang pagi visual world: light UI, school navy rail.                                                                                                                                                                                                                                                                     |
| API                   | Hono.js 5 with TypeScript on Cloudflare Workers. Input validation with Zod + `@hono/zod-validator` and an end-to-end contract with Hono RPC (`hc<AppType>`). Serve React assets and the API on the same origin.                                                                                                                                                                                |
| Database and time     | Cloud Firestore through REST (the Worker is the only path for student and attendance data). Time and time zone use `date-fns` + `@date-fns/tz`.                                                                                                                                                                                                                                                |
| Auth and session      | Firebase Authentication + `jose` (Web Crypto). Encrypted session cookies `prima_session` and `prima_csrf` (`HttpOnly`, `Secure` on HTTPS, `SameSite=Lax`). The Worker applies access from the active staff profile on every request.                                                                                                                                                           |
| Object storage        | Cloudflare R2 (1 private bucket, `STORAGE` binding). Access goes through the Hono Worker: `school-assets/` (logos, publicly cached), `exports/` (PDF, XLSX, and JPG flyer archives), `imports/` (TU Excel import staging), and `backups/` (JSON/CSV backups). The `students/` prefix is reserved in code and unused. QR cards are created in the browser. Student profile photos are not used. |
| QR                    | `barcode-detector` (`zxing-wasm` polyfill) to read the camera and `qrcode` to create a QR from the NISN string.                                                                                                                                                                                                                                                                                |
| Files                 | `exceljs` (lazy) for XLSX, `jspdf` and `jspdf-autotable` for PDF, and Canvas `toBlob` with type `image/jpeg` for the JPG flyer in the browser. After download, the file can be archived to R2 `exports/`. A failed archive does not cancel the download.                                                                                                                                       |
| Backup                | Admin creates a manual backup. The Worker creates a backup on the last day of each month at 22:00 Asia/Jakarta. JSON/CSV files can be downloaded. Backups older than 1,095 days are deleted. Automatic restore is not available.                                                                                                                                                               |

Load the scanner and output libraries when the feature is opened. The camera requires HTTPS in the environment the school uses. Limit import and download size using tests with a student count that represents the school.

### Configuration and secrets

- **Worker secrets** (`.dev.vars` locally, Cloudflare Workers Secrets in production, example in `.dev.vars.example`): `FIREBASE_SERVICE_ACCOUNT_JSON` (contains `project_id`, `client_email`, `private_key`, optional `FIREBASE_PROJECT_ID` fallback), `FIREBASE_WEB_API_KEY`, and `SESSION_SECRET`.
- **R2 and CI/CD configuration** (GitHub repository secrets): `CLOUDFLARE_API_TOKEN`, `R2_ACCOUNT_ID` (also `CLOUDFLARE_ACCOUNT_ID`), `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. `cloudflare.config.ts` reads `R2_BUCKET_NAME` at build/deploy, with a local fallback for development.
- **Public frontend variables** (`.env.local` / build time, example in `.env.example`): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID`.
- Validate every environment variable with a Zod schema at startup or request so a configuration error is detected immediately. Provide a helper script to sync secrets to Cloudflare Workers without storing real values in Git.

### Sign in with username and Google

Admin sets a unique username and the allowed Google email for staff. The username may differ from the email address. One staff profile and one Firebase UID are used for both paths. Admin grants and revokes roles on that profile.

- Username. The Worker normalizes the username and looks up the login account through a private index. The Worker forwards the password check to Firebase Authentication. Rate limiting applies. Failed sign-in messages are the same. Passwords and tokens are not logged.
- Google. The browser uses Firebase Auth to sign in with Google. The Worker checks the token, verified email, and the email allowed by admin before granting access. Linking to an existing account keeps the same UID.
- First-admin setup runs only while the staff collection is empty, then locks.

Sessions use the `prima_session` cookie and a CSRF token on operations that change data.

### Data model

| Firestore path                                                          | Contents                                                                                                                            |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `settings/school` and `settings/bootstrap`                              | School configuration and the first-admin setup lock.                                                                                |
| `schoolDays/{date}`                                                     | Calendar exceptions per date, including holidays.                                                                                   |
| `staff/{uid}`, `staffUsernames/{username}`, `staffGoogleEmails/{email}` | Active status, permissions, allowed Google email, and private username and email indexes.                                           |
| `classes/{id}` and `classAssignments/{id}`                              | Classes per school year, plus the homeroom teacher UID and assignment period.                                                       |
| `students/{id}` and `studentNisns/{nisn}`                               | Student data and a unique NISN index. Registration and index changes happen in a transaction.                                       |
| `attendanceDays/{date}/entries/{studentId}`                             | One arrival record per day. Store time, status, source, actor, and class at recording time. A manual record also stores the reason. |
| `attendanceDays/{date}/entries/{studentId}/changes/{id}`                | Correction history with actor, reason, and change.                                                                                  |

Store a class change without changing the class on older records. If the threshold time changes, earlier records keep their original status. Store Firebase credentials for the Worker as secrets. Firestore Security Rules close direct browser data paths. The Worker service account receives only the permissions each operation needs.

A student who transfers or graduates is deactivated. Attendance history stays intact. Permanent delete is allowed only when the student has never had an attendance record (D-32).

### API routes

| Route                                                                                 | Function                                                               |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `GET /api/health`                                                                     | Worker status and configuration readiness.                             |
| `GET /api/auth/setup-status`, `POST /api/auth/setup`                                  | Status and creation of the first admin.                                |
| `POST /api/auth/username`, `POST /api/auth/google`, `POST /api/auth/logout`           | Start or end a staff session.                                          |
| `GET /api/me`                                                                         | Fetch the active staff profile, capabilities, and homeroom assignment. |
| `GET /api/admin/settings`, `PUT /api/admin/settings`                                  | Read and save school settings.                                         |
| `GET/POST /api/admin/holidays`, `DELETE /api/admin/holidays/:date`                    | Manage holidays.                                                       |
| `GET/POST /api/admin/staff`, `PATCH /api/admin/staff/:uid`                            | Manage staff accounts.                                                 |
| `PUT /api/admin/assets/school/:filename`                                              | Admin uploads a school logo.                                           |
| `GET /api/assets/school/:filename`                                                    | Read a cached school logo.                                             |
| `GET/POST /api/admin/backups`, `GET /api/admin/backups/:backupId/:filename`           | Admin lists, creates, and downloads backups.                           |
| `GET/POST /api/classes`, `PATCH/DELETE /api/classes/:id`                              | Manage classes for the active school year.                             |
| `GET/POST /api/students`, `PATCH/DELETE /api/students/:id`, `POST /api/students/move` | Manage student data and bulk class moves.                              |
| `POST /api/students/imports/preview`, `POST /api/students/imports/:id/commit`         | Check the file, show per-row results, and save the import.             |
| `GET /api/attendance/today`                                                           | School-day context and scan summary.                                   |
| `POST /api/attendance/scans`                                                          | Record attendance from an NISN or return the previous result.          |
| `POST /api/attendance/manual`                                                         | Record attendance from an NISN and a reason.                           |
| `GET /api/attendance`, `PATCH /api/attendance/:date/:studentId`                       | View and correct records according to access scope.                    |
| `GET /api/reports/attendance`                                                         | Fetch recap by date or date range and class filter.                    |
| `POST /api/exports`                                                                   | Archive a downloaded file to `exports/` after staff download.          |

## Import, export, and backup

- Excel. TU downloads a template with the NISN column as text. The app shows a preview of valid rows, duplicate NISN, unknown class, and data that needs correction. If the NISN is already registered, TU sees the difference and chooses update or skip before save (D-21). The Worker checks again before saving. Recap export uses the date range and class filter, then downloads every filtered result.
- PDF is available for daily recap, date-range recap, class report, and student and class lists. Show the landscape logo, report title, scope, and creation time. For long tables, repeat the column titles on every page. TU exports operational data and reports, the headmaster exports recap, and the homeroom teacher exports the assigned class report.
- JPG is a one-date recap flyer. **Per class** shows the selected class recap. **All classes** includes the school total and a summary of each class for the same date. The flyer includes the landscape logo, school date, and counts per status. The flyer does not include student names or NISN. TU, the headmaster, and admin can create an all-classes flyer. The homeroom teacher can create a flyer for an assigned class.
- Use the same recap data for the table, PDF, and flyer so the counts match. Present and Late are two non-overlapping counts. Total arrivals add them. The no-record count is distinct from Absent.
- Backup. Admin opens Administration, Data backup tab. The system creates a backup on the last day of each month. Admin can create a backup now and download files. Automatic restore is not available.

## First-version acceptance criteria

- The duty teacher can scan a card in the browser from a laptop webcam and a phone camera. The result includes name, class, time, and status. Test camera permission, device selection, and camera release when closing the scanner.
- The duty teacher can enter an NISN manually with a stored reason. The API rejects an empty reason and a request from staff without duty-teacher permission.
- A concurrent scan and manual entry for the same NISN produce one record on the same school day.
- School time and time zone produce the correct date and status, including around a day change.
- Allowed username and Google sign-in open the same staff profile. Google without permission and an inactive staff account cannot open data.
- A homeroom teacher can open and correct records only according to assignment. Correction stores the reason and actor.
- The Excel template keeps a leading zero on NISN. Per-row errors are visible before TU saves.
- Filter and sort apply to the full accessible list. The same row can be found after the user changes pages.
- A daily recap JPG flyer can be created for one class or all classes according to permission. Totals and class details match the recap for the selected date. Test that every class is visible and that names and NISN do not appear on the flyer.
- Each report and operational PDF includes every result according to filter and access. Tables stay readable when the PDF is opened and printed.
- Admin can create a backup, see the backup list, and download files. The monthly backup runs. Backups older than 3 years are deleted.

Laptop and phone camera field tests, and a print check at school, still wait for the school environment. See the [task list](../agent/TASKS.md).

References: [Hono.js on Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers), [Workers and static assets](https://developers.cloudflare.com/workers/static-assets/), [Firestore REST](https://firebase.google.com/docs/firestore/use-rest-api), [Firebase Auth and Google](https://firebase.google.com/docs/auth/web/google-signin), [TanStack Table](https://tanstack.com/table), and [browser camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
