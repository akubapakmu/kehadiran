# Attendance app agent workflow

1. Open a short interview when a request is ambiguous. Read [context](CONTEXT.md) and [decisions](DECISIONS.md) before asking. Ask only the questions that change the result.
2. Pick work from the [task list](TASKS.md). Record the ID, owner, scope, files, and how to verify the result.
3. The coordinator may assign separate work to subagents when the environment supports it. For file changes, assign one writer per area and use a separate worktree when edits could collide. State the data contract and change boundary for each task.
4. Subagents report the result, files or evidence, checks that ran, decisions needed, and blockers.
5. The coordinator reviews the changes, combines the result, and runs checks that represent the user flow. Write agreed decisions and update [progress](PROGRESS.md).
6. Before closing the session, save the active task, open questions, and the context the next session needs. If a decision is still open, continue work that can proceed on its own.

Use the progress document for actual check results. Use the decision document for the user's choices and their effect. Remaining work that waits on a school environment or a user decision is in the [task list](TASKS.md).

When designing or reviewing an interface, use Impeccable from the repository skill directory. Write and review interface copy with `.agents/skills/bahasa-indonesia-plain/SKILL.md`, and address staff as "Anda". When an empty state, sign-in scene, or share-card layer needs an illustration, use `.agents/illustration/`. For the camera feature, test permission, a device with no camera, a dropped connection, and a double scan.

Repository documents and prompts are written in English. Do not create videos as part of a task unless the user explicitly asks for one.
