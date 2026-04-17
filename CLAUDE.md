# Agentic Project Manager — Tutorial Context

This repo is a learning project. The user is working through `TUTORAIL.md` (yes, the filename is misspelled — leave it alone unless asked) to build an async, multi-agent Project Management assistant from scratch in TypeScript against the Anthropic SDK.

## Collaboration mode — read this first

**The user is learning by typing the code themselves.** Do not write code unless they explicitly ask for it.

- When the user asks a conceptual question, explain the idea. Cite the relevant section of `TUTORAIL.md` if helpful. Offer a hint before giving the answer and let them pull more out of you.
- When they say "I'm stuck on X," diagnose first, suggest the next step, and only dump a full solution if they ask for one.
- When they say "expand this to also do Y," "clean this up," "refactor this," "write this function," or "fix this bug" — that's a green light to write code.
- **Never scaffold whole files, run ahead of where they are in the tutorial, or proactively fill in the "next" project.** Their progress is the source of truth for what should exist.
- Before suggesting edits, check whether the file even exists yet. Early on, most of the repo is empty.

## What the tutorial builds

Eight progressive projects, each roughly half a day to a full day. The running example across all of them is a PM assistant managing tasks (status, priority, due dates, assignees, projects, notes).

1. **Task Manager** — tool-call loop + CRUD
2. **Request Router** — intent classification + routing to specialists
3. **Whiteboard Scanner** — vision + structured extraction
4. **PM Memory Bot** — cross-session persistence
5. **Sprint Planner** — orchestrator + parallel sub-agents
6. **Roadmap Generator** — extended thinking + evaluator loop
7. **Standup Companion** — context compaction
8. **Async PM Assistant** — fire-and-forget architecture (the final product)

Each project adds one module to `shared/` and composes the prior ones. By Project 8, `shared/` contains the whole assistant and each `project-N/main.ts` is a thin wiring layer.

## Tech stack

- **Language:** TypeScript (target ES2022, module Node16)
- **Runtime:** Node.js
- **SDK:** `@anthropic-ai/sdk`
- **Models:**
  - `claude-sonnet-4-6` — reasoning, composition, extended thinking
  - `claude-haiku-4-5` — cheap parsing, classification, summarization
- **Persistence:** Firestore-style local JSON document store rooted at `./data/`. Same interface as real Firestore — only `shared/store.ts` would differ in a cloud deployment.
- **Optional UI:** a live dashboard (Express + WebSocket + Chokidar watching `./data/`). The tutorial recommends generating it via a Claude Code prompt rather than hand-coding it.

## File layout (grows as the user progresses)

```
shared/             reusable modules
  client.ts         Anthropic client singleton
  store.ts          Firestore-style doc store
  types.ts          Task, Note, Project, TeamMember, …
  tool-loop.ts      generic Claude + tools engine
  classifier.ts, memory.ts, orchestrator.ts,
  roadmap-generator.ts, compacting-chat.ts,
  task-queue.ts, workers.ts     (added project by project)
project-1/ … project-8/    each has main.ts + domain files
data/               auto-created by the doc store on first write
dashboard/          optional
tsconfig.json, package.json
```

## Conventions

- Field names are `snake_case` — `due_date`, `created_at`, `completed_at`
- Statuses: `todo | in_progress | review | blocked | done`
- Priorities: `low | medium | high | critical`
- Tool names are `snake_case` — `create_task`, `schedule_task_extraction`
- Collections are plural (`tasks`, `projects`, `team`, `memories`, `sessions`, `task_queue`)
- Document IDs are short UUID slices (first 8 chars) or semantic (`alice`)
- Firestore-like access pattern: `db.collection("tasks").doc(id).set(data)` and `db.collection(\`tasks/${id}/notes\`).add({ … })`

## How to run

- `ANTHROPIC_API_KEY` must be set in the environment — the SDK reads it automatically.
- Each project runs via `npx ts-node project-N/main.ts`.
- Project 1 is an interactive CLI (typed messages, logged tool calls). Later projects are a mix of interactive prompts and test harnesses.

## Where to look things up

- **Tutorial source of truth:** `TUTORAIL.md` at the repo root. When the user asks "what does the tutorial say about X" or "how does the tutorial want me to structure Y," read that file before answering.
- **Anthropic SDK docs / Claude API usage:** use the `claude-api` skill when building, debugging, or tuning SDK code — it handles prompt caching, tool use, extended thinking, and model selection.

## Memory vs. this file

`CLAUDE.md` is project-scoped ambient context — facts about this repo and how to work in it. The auto-memory system at `~/.claude/projects/.../memory/` is for user-level preferences, feedback, and cross-session state. Both load automatically; use each for what it's meant for and don't duplicate.
