---

name: PRIMA Absensi
description: Staff work tool for SMP Negeri 1 Dawe Kudus to record student arrival.
colors:
primary: "#14496b"
primary-hover: "#0f3a56"
primary-foreground: "#ffffff"
background: "#eef3f6"
surface: "#ffffff"
surface-subtle: "#e4edf2"
foreground: "#102432"
muted: "#d9e4eb"
muted-foreground: "#3d5566"
border: "#c5d4de"
border-strong: "#8aa0b0"
status-present: "#1f7a4d"
status-late: "#b45309"
status-reject: "#b42318"
ring: "#14496b"
typography:
display:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "3rem"
fontWeight: 700
lineHeight: 1.05
letterSpacing: "-0.03em"
headline:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "1.75rem"
fontWeight: 700
lineHeight: 1.2
letterSpacing: "-0.02em"
title:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "1.125rem"
fontWeight: 600
lineHeight: 1.35
body:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "0.9375rem"
fontWeight: 400
lineHeight: 1.55
label:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "0.8125rem"
fontWeight: 600
lineHeight: 1.3
rounded:
sm: "8px"
md: "12px"
lg: "16px"
spacing:
sm: "8px"
md: "16px"
lg: "24px"
xl: "32px"
components:
button-primary:
backgroundColor: "{colors.primary}"
textColor: "{colors.primary-foreground}"
rounded: "{rounded.sm}"
padding: "10px 16px"
height: "44px"
button-primary-hover:
backgroundColor: "{colors.primary-hover}"
textColor: "{colors.primary-foreground}"
button-outline:
backgroundColor: "{colors.surface}"
textColor: "{colors.foreground}"
rounded: "{rounded.sm}"
padding: "10px 16px"
height: "44px"
input:
backgroundColor: "{colors.surface}"
textColor: "{colors.foreground}"
rounded: "{rounded.sm}"
padding: "10px 12px"
height: "44px"
nav-active:
backgroundColor: "{colors.surface}"
textColor: "{colors.primary}"
rounded: "{rounded.sm}"
---

# Design System: PRIMA Absensi

<!-- Tokens follow the Gerbang pagi screens already in use. -->

## Overview

**Creative North Star: "Gerbang pagi"**

Staff use this app in a bright corridor and at the TU desk. The visual world is an arrival check: one student, a name readable from a distance, class, and status. The navigation rail uses school navy. The work surface stays light. The scan result grows; other panels recede until the name and status can be read.

Plus Jakarta Sans stays because it is self-hosted and required by the brief. The square school emblem stays the navigation brand. The PRIMA landscape logo is used on the sign-in page.

This direction rejects a marketing site, a dark console, and a dashboard stacked with metric cards.

**Key Characteristics:**

- Light UI for corridor and classroom use
- School navy rail, white work surface
- Name, class, and status larger than other controls
- Attendance status uses color and text
- Sentence case, address staff as Anda

## Colors

School palette: navy for brand and primary action, green for Present, amber for Late, red for rejected.

### Primary

- **School navy** (#14496b): navigation rail, primary button, focus.

### Neutral

- **Corridor mist** (#eef3f6): page background.
- **Work paper** (#ffffff): form, table, and result surfaces.
- **Ink** (#102432): primary text.
- **Muted ink** (#3d5566): secondary text, contrast at least 4.5:1 on white.

### Named Rules

**The Status Color Rule.** Green, amber, and red are only for attendance status or errors. Do not use them as decoration.

**The Light Corridor Rule.** Work pages stay light. Dark mode is not used.

## Typography

**Display Font:** Plus Jakarta Sans
**Body Font:** Plus Jakarta Sans
**Label Font:** Plus Jakarta Sans

**The Scale First Rule.** Hierarchy comes from size. The student name on a scan result is much larger than a label.

### Hierarchy

- **Display** (700, 3rem, 1.05): student name on a scan result.
- **Headline** (700, 1.75rem, 1.2): page title.
- **Title** (600, 1.125rem, 1.35): section title.
- **Body** (400, 0.9375rem, 1.55): body text.
- **Label** (600, 0.8125rem, 1.3): form and column labels.

## Layout

Desktop uses a 248px left rail and a work surface. Phone uses a sticky header and a drawer. Touch targets are at least 44px. Spacing follows multiples of 8px. The student list stays a table because TU compares many rows.

## Elevation & Depth

Work surfaces are flat with a border. Shadow is only for a scan result being read and for a floating dialog.

**Shadow Vocabulary**

- **Active result** (`0 10px 30px rgba(16, 36, 50, 0.08)`): scan result card.
- **Dialog** (`0 16px 40px rgba(16, 36, 50, 0.16)`): panel that covers the page.

## Shapes

Control corners are 8px. Result cards are 16px. Do not use pills for work buttons.

## Components

### Buttons

Primary buttons are navy, 44px tall, with an active verb. A delete button stands apart from a save button.

### Inputs

The label sits above the field. Height is 44px. An error says what happened and what to do next.

### Navigation

Navy rail. The active item is white with navy text. A menu the current role cannot open is hidden.

### Scan result

Signature component. Name, class, time, and status. Camera and the recent list recede while the result is showing.

## Do's and Don'ts

### Do:

- **Do** use the emblem `public/brand/logo-smp-1-dawe-square.jpg` in compact navigation and the landscape logo `public/brand/logo-prima-landscape.png` on the sign-in page, until Admin uploads a replacement.
- **Do** write dates like 4 Juni 2026 and times like 10.00.
- **Do** show attendance and recap tables from school data. Downloads use the current filter and every filtered row.

### Don't:

- **Don't** invent a PRIMA landscape logo.
- **Don't** show task IDs, Firestore, R2, or Hono to staff.
- **Don't** place an illustration on the duty teacher's scan result.
- **Don't** use a marketing-site look.
