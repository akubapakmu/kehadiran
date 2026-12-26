# Attendance app agent guide

Start a session with a short interview when a request is ambiguous. Read [session context](docs/agent/CONTEXT.md) and continue any open questions. Record the user's answers in [decisions](docs/agent/DECISIONS.md).

Follow the [agent workflow](docs/agent/README.md) to start work, coordinate subagents, record progress, and hand off context. Use the [attendance design](docs/absensi/rancangan.md) as the feature reference. Remaining work is in the [task list](docs/agent/TASKS.md).

Write repository documents, pull request titles and bodies, and agent prompts in English. Keep staff-facing interface copy in Indonesian. For UI design, use the Impeccable skill at `.agents/skills/impeccable/SKILL.md`. For interface copy, use the plain Indonesian skill at `.agents/skills/bahasa-indonesia-plain/SKILL.md`. Address staff as "Anda". For supporting illustrations, use the agent at `.agents/illustration/SKILL.md`. Changelog images are described in [docs/changelog_images.md](docs/changelog_images.md). Use fictional student data in development logs, screenshots, and tests.

Do not create videos as part of a task. Video skills stay in the repository and are used only when the user explicitly asks for a video.
