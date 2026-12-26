# Next session context

- Start from the [attendance design](../absensi/rancangan.md), [decisions](DECISIONS.md), and the [task list](TASKS.md).
- Decisions through **D-57** are final. D-42 to D-45 record the UI overhaul. D-46 records the PRIMA landscape logo. D-47 to D-50 record list, correction, reason, and report access. D-51 records export. D-52 records the remaining fake-camera tests, the attendance release note, and the `PRODUCT.md` cleanup. D-53 records the original daily backup. D-54 removes required video creation. D-55 changes automatic backup to the last day of the month. D-56 removes the archived UI prompt and compresses old progress notes. D-57 requires English repository documents and prompts. Staff UI stays Indonesian.
- **ABS-01 through ABS-14** are done. The app records arrival, correction, reports, downloads, and backups. Automatic backup now runs once on the last day of each month at 22:00 Asia/Jakarta. Manual backup stays available.
- Remaining work is Waiting:
  - **ABS-15** field test of laptop and phone cameras at school.
  - **ABS-16** printed PDF, flyer, and QR card check at school.
  - **ABS-17** restore from a backup. Needs a flow decision.
  - **ABS-18** whether to use the `students/` storage prefix. Needs a decision.
- No task is Ready. Do not start ABS-17 or ABS-18 before the user decides.
- The Gerbang pagi UI overhaul is on `main`: light tokens, navy rail, plain Indonesian copy with the "Anda" address, catalog illustrations in `public/illustrations/`, an `og:image` card, and release notes in `changelog/gerbang-pagi.mdx` and `changelog/absensi-rekap-ekspor.mdx`. The old UI overhaul prompt was deleted.
- CI and deploy use Node.js 26. The square SMP 1 Dawe emblem is `public/brand/logo-smp-1-dawe-square.jpg`. The PRIMA landscape logo is `public/brand/logo-prima-landscape.png` and is used on the sign-in page.
- The illustration agent is `.agents/illustration/`. Reviewed illustrations go in `public/illustrations/` with provenance files. Image models do not replace the emblem, a QR code, or a student photo. The catalog forbids `attendance-chart` because reports use a table, PDF, and flyer, not an invented chart.
- Staff UI copy follows `.agents/skills/bahasa-indonesia-plain/SKILL.md` and addresses staff as "Anda" (D-41). Repository documents and prompts are English (D-57).
- Scan permission stays `duty_teacher` and `admin`. View attendance: homeroom teacher, TU, headmaster, admin. Correction: the active homeroom teacher for that record's class, plus admin. Reports: headmaster, TU, homeroom teacher, admin. A homeroom teacher sees only classes in `classAssignments` and D-24. A former homeroom teacher sees a class only on dates still covered by the assignment.
- Use fictional student and staff data in examples, tests, and reviews.
- Cloud environments can sign in with fictional staff accounts. Do not use or change a real admin account. Physical laptop and phone cameras are not available. A fake Chrome camera already covers QR reads, denied permission, and track release. Chrome in this VM exposes only one fake camera. A second tab does not change `document.visibilityState`; hidden-tab release was tested with a synthetic event.
- Do not create videos as part of a task unless the user explicitly asks for one.
