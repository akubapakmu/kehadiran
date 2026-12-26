# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Staff of SMP Negeri 1 Dawe Kudus. Students have no accounts and do not open the app. Five staff roles share one sign-in page:

- The duty teacher scans arrival QR codes in a bright school corridor, often on a phone and sometimes on a laptop.
- The homeroom teacher sees their class attendance and corrects an existing record with a required reason.
- TU finds and maintains student records on a laptop. TU also views attendance and reports, and does not correct records. TU can download Excel, PDF, a JPG flyer, and the student and class list PDFs.
- The headmaster sees the attendance recap and can download Excel, a recap PDF, and a JPG flyer.
- Admin manages the school, holidays, logos, staff accounts, and backups on a laptop. Admin can also correct records for every class.

One staff member may hold several roles at once.

Roles, tasks, and limits come from decisions D-01 through D-57. The usage scenes, a bright corridor, a duty-teacher phone, and a TU or admin laptop, come from the UI brief and are marked as inference.

## Product Purpose

PRIMA Absensi records student arrival. The duty teacher scans a QR code that contains only the NISN, or enters the NISN manually with a reason when the camera fails or the card was left behind. The system stores one record per student per school day. Arrival exactly at the threshold stays Present. After the threshold, the status is Late. A holiday rejects recording.

Success means the duty teacher can record the next student without losing the name, class, and status on screen. The homeroom teacher can view and correct their class. TU and the headmaster can read the recap and download the files their role allows. Admin can keep school settings and backups.

## Positioning

One school, five staff roles, a NISN QR code, and one arrival record per day. Students do not sign in. QR cards are printed from school data, not from a student account.

## Operating Context

- Sign-in: username and password, or a Google account allowed by admin. First-admin setup appears only when no staff account exists.
- Scan QR: laptop or phone camera, device picker, name, class, time, and status, the last 20 scans, and manual NISN entry with a reason of 3 to 300 characters.
- Student data: table, filters, classes, XLSX import with a difference preview, and ID-card PDF and PNG QR cards.
- Administration: school settings, holidays, logo upload, staff accounts, homeroom assignment, and backups. Admin can create a backup now, see the latest backup, and download files. The system also creates a backup on the last day of each month at 22:00. Backups are kept for 3 years. Automatic restore is not available.
- Class attendance: a table for one date, class and status filters, sort by name or arrival time, and a homeroom correction form.
- Recap: counts for Present, Late, Excused, Sick, Absent, and students with no record. Staff can download Excel, PDF, and a JPG flyer for the current filter.
- Class report PDF from `/attendance`. Student list and class list PDFs from `/students` for TU and admin.

## Capabilities and Constraints

Already shipped: sign-in, bootstrap, shell, home, scan, student data, administration, class attendance, correction with a required reason, attendance recap, and Excel, PDF, and JPG downloads. Class report PDF, student list PDF, and class list PDF can be downloaded by the allowed roles. Admin can create a backup, see the backup list, and download files. The system creates a monthly backup and keeps backups for 3 years.

Not built, and must not be shown as if they work: a field test of laptop and phone cameras, a print check at school, and restore from a backup. The full list is in `docs/agent/TASKS.md`.

Technical limits that stay: React and Hono, API contracts, RBAC, attendance rules, XLSX import, QR cards, and scanner behavior. The square emblem `public/brand/logo-smp-1-dawe-square.jpg` is the school mark, favicon, BrandMark fallback, and QR-card fallback. The PRIMA landscape logo is `public/brand/logo-prima-landscape.png` and is used on the sign-in page. Do not invent a copy.

Staff interface copy is plain Indonesian and addresses staff as "Anda". Dates look like "4 Juni 2026". Times look like "10.00". Repository documents are English.

Sample data in screens, logs, and screenshots must be fictional. Do not create a video unless the user explicitly asks for one.

Inference for this product: the app is used outdoors and in classrooms, so the interface is light. The school navy `#14496b` stays unless a locked visual world replaces it with a documented school palette. Plus Jakarta Sans and Hugeicons stay because they are self-hosted and were required by the brief.

## Brand Commitments

- Product name: PRIMA Absensi
- School: SMP Negeri 1 Dawe Kudus
- Official square emblem: `public/brand/logo-smp-1-dawe-square.jpg`
- Official PRIMA landscape logo: `public/brand/logo-prima-landscape.png`
- Voice: plain Indonesian, address "Anda", sentence case
- Do not invent testimonials, customer logos, or usage numbers

## Evidence on Hand

- Square emblem: `public/brand/logo-smp-1-dawe-square.jpg`, `public/favicon.png`, `public/apple-touch-icon.png`
- Fonts: `public/fonts/plus-jakarta-sans-latin.woff2` and `plus-jakarta-sans-latin-ext.woff2`
- PRIMA landscape logo: `public/brand/logo-prima-landscape.png`
- Testimonials, usage numbers, and photos of students or staff: none, and they must not be invented

## Product Principles

1. The staff task comes before decoration. The duty teacher must read the scan result while the next student steps up.
2. One record per student per day. Status and reason must be honest.
3. Students do not use the app. Student data is only for authorized staff.
4. An unfinished screen says it is not available. Do not show a fake table or fake numbers.
5. The school brand uses official files. An image model does not replace the emblem, a QR code, or a photo.

## Accessibility and Inclusion

Touch targets must work on a phone. Keyboard focus must be visible. Body text contrast is at least 4.5:1. Attendance status is distinguished by text and icon, not by color alone. Respect `prefers-reduced-motion`.
