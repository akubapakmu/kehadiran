# Illustration and visual agent

This folder is the home of the illustration and visual agent for PRIMA Absensi. The skill the agent reads is in [SKILL.md](SKILL.md).

Use this folder when a session needs an image that code cannot draw honestly: an empty state, a sign-in scene, a share card, or a changelog cover. Do not use this folder to replace the school emblem, draw the interface, or create a student photo.

## Folder contents

| File | Function |
| --- | --- |
| [SKILL.md](SKILL.md) | Agent workflow, image tools, and usage limits |
| [prompt.md](prompt.md) | Image prompt template |
| [references/catalog.md](references/catalog.md) | Visuals this app needs, and the ones that are forbidden |
| [references/constraints.md](references/constraints.md) | Brand, privacy, and rejection rules |

## File locations

| Location | Contents |
| --- | --- |
| `out/illustration/` | Drafts and comparison sheets. Ignored by Git. |
| `public/illustrations/` | Assets that passed review and are used by the app |
| `public/brand/` | Official school marks. The illustration agent only reads these and does not overwrite them. |

Every file sent to `public/illustrations/` must have a provenance record: the prompt that was actually sent, the tool, the date, and the surface that uses it.
