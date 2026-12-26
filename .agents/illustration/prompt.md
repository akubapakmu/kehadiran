# Image prompt template

Fill every slot. Remove a slot that does not apply. Send the resulting text unchanged to the image tool, then save the same text as the provenance record.

```text
Create 1 illustration for the school attendance app PRIMA Absensi, SMP Negeri 1 Dawe Kudus.

NEED
{{catalog id and the staff job this image helps}}

SUBJECT
{{object or place, not a person's face. Example: a QR card in a hand, a school gate in the morning, a TU desk with a class folder}}

STYLE
{{follow DESIGN.md. Calm flat illustration, clear line, little shadow, suitable for a daytime work screen}}

COLOR
Light background. Main accent is school navy around #14496b, unless DESIGN.md sets another palette. One accent only. No purple gradient, no neon, no background grid.

COMPOSITION
{{ratio}}. Subject centered or slightly to one side. Leave empty space. Do not fill the frame.

TEXT
Do not write words, letters, numbers, NISN, or labels inside the image.

PROHIBITIONS
Do not draw the school emblem, the PRIMA logo, a readable QR code, a student or teacher face, a uniform that copies a real child, an app screenshot, or a scene that looks like a documentary photo.

OUTPUT
One complete image, ready to crop to {{use size}}.
```

For a transparent plate, add: `Transparent background. Subject cropped cleanly, with no halo.`

For a share card, this image is only a background or object. The title and interface crop are composed separately from app components.
