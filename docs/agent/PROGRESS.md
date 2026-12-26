# Attendance app progress

## Current state

- ABS-01 through ABS-14 are done.
- Automatic backup runs on the last day of each month at 22:00 Asia/Jakarta. Manual backup remains. Older `harian-YYYY-MM-DD` backups stay readable.
- Remaining work is in the [task list](TASKS.md): ABS-15 field camera test, ABS-16 print check, ABS-17 backup restore, and ABS-18 the unused `students/` prefix.
- Repository documents and prompts are English. Staff UI stays Indonesian.
- Video creation is not part of a task unless the user explicitly asks for a video.
- The archived UI overhaul prompt was deleted. Older session logs are summarized below.
- ABS-19 checks: `pnpm lint`, `pnpm typecheck`, Vitest 16 files 95/95, `pnpm build`, and Impeccable detect `[]`. Browser checks at 1280x800 and 390x844 with fictional admin `uji.admin.abs10` showed the monthly backup sentence. The local backup list was empty, so trigger labels were not visible in the browser.

## History

The first interviews set one school, one arrival record per student per day, five staff roles, a free username plus an allowed Google email, and Hono on Cloudflare Workers. The official repository is `akubapakmu/kehadiran`. Decisions D-14 through D-26 fixed the stack, R2 prefixes, Excel diff import, correction rules, school calendar, homeroom history, three-year retention, and the 13 GitHub secrets.

ABS-13 moved the repo to pnpm, Biome, Vitest, Node.js 26, and GitHub Actions. ABS-05 added auth, sessions, RBAC, school settings, and the admin shell. ABS-06 added students, classes, XLSX import, and QR cards. ABS-07 added the QR scanner and manual NISN entry. The Gerbang pagi redesign shipped the light navy staff UI, catalog illustrations, the share card, and the first changelog. ABS-08 added class attendance correction and the report table. ABS-09 added Excel, PDF, and JPG downloads plus R2 export archives. ABS-10 tested roles, tables, import, print files, and a fake camera. ABS-14 added manual and scheduled backups with a 1,095-day retention. The scheduled job was daily at 22:00 Asia/Jakarta until D-55 changed it to monthly.

Checks recorded in those sessions included `pnpm lint`, `pnpm typecheck`, Vitest, `pnpm build`, Impeccable detect, and browser checks at 1280x800 and 390x844 with fictional staff. Physical cameras and school printers were not available. Automatic restore was not built.
