# PRIMA Absensi visual catalog

Make an image only for a row with status Allowed. Other rows are handled with code, official assets, or a file from the user.

| ID | Surface | Need | Ratio | Status |
| --- | --- | --- | --- | --- |
| `empty-students` | `/students` when there are no students | Class folder and blank sheets on a TU desk | `4:3` | Allowed |
| `empty-classes` | Class dialog when there are no classes | Empty class name board, with no writing | `4:3` | Allowed |
| `empty-scans` | `/scan` when there are no arrivals | Student card and morning gate, with no face | `4:3` | Allowed, small, text stays primary |
| `camera-denied` | `/scan` when the camera is denied | Closed camera and an NISN card beside it | `1:1` | Allowed, small |
| `holiday` | Scanning on a holiday | Quiet school page, with no writing | `16:9` | Allowed |
| `login-scene` | `/login` | One calm school arrival scene | `4:3` or `3:4` | Allowed only if the visual world asks for it |
| `og-support` | Share card | Background or supporting object behind a real UI crop | `16:9` | Allowed as a layer, not a UI replacement |
| `changelog-cover` | Release-note cover | Supporting object beside a real UI crop | `16:9` | Allowed as a layer |
| `school-mark` | Navigation, favicon, QR card | SMP 1 Dawe emblem | — | Forbidden. Use `public/brand/logo-smp-1-dawe-square.jpg` |
| `prima-landscape` | Sign-in, PDF header, flyer | PRIMA landscape logo | — | Forbidden. Use `public/brand/logo-prima-landscape.png` |
| `student-photo` | Student data | Profile photo | — | Forbidden |
| `qr-code` | Student card | NISN QR code | — | Forbidden. Created by the `qrcode` library |
| `ui-screenshot` | All work screens | Table, form, scan result | — | Forbidden. Build with components |
| `attendance-chart` | Recap | Attendance numbers | — | Forbidden. Recap uses a table, PDF, and flyer. Do not invent a chart. |

Empty states that already exist in code and may receive an image: no students, no classes, no scans today, camera denied, and holiday. Class attendance and recap already work. Show school data, not an illustration that replaces the table.
