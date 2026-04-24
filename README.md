# Agentic PM

A hands-on playground for exploring Anthropic's agent design patterns. 

The running example across every project is a Project Management assistant — it manages tasks, notes, team members, sprints, and roadmaps.

The point of this project is exploring the interface between a chatbot and the software around it. 

Think of it as a CRUD split: **C, U, and D** happen through the chat (the agent's tools write to the store), while **R** is a visual surface (the live dashboard reads the same store). 

A natural extension would be having the chat generate the visual surface itself — the agent renders UI on demand (a task board for "what's blocked this sprint?", a burndown for "how did we do?") instead of you pointing at a pre-built dashboard.

Each of the eight projects is a different agent pattern, built on top of the previous ones, using the Anthropic SDK directly. 

If you want to understand how Claude agents are actually built, tool loops, routing, memory, orchestration, async work - this repo is a worked example. The full step-by-step tutorial I wrote is in [`TUTORIAL.md`](./TUTORIAL.md).

## The patterns

Each project isolates one pattern and adds one module to `shared/`. By Project 8, `shared/` is the full assistant and each `project-N/main.ts` is a thin wiring layer.

| # | Project | Pattern |
|---|---|---|
| 1 | Task Manager | **Tool-use loop** - the foundational `while (stop_reason === "tool_use")` agent loop with CRUD tools |
| 2 | Request Router | **Intent classification + routing** - cheap Haiku classifier hands off to specialist Sonnet agents |
| 3 | Whiteboard Scanner | **Vision + structured extraction** - multimodal input, JSON-shaped output via tool schemas |
| 4 | PM Memory Bot | **Cross-session persistence** - agent reads and writes its own long-term memory between runs |
| 5 | Sprint Planner | **Orchestrator + parallel sub-agents** - a planner fans out work to concurrent specialists and merges results |
| 6 | Roadmap Generator | **Extended thinking + evaluator loop** - generator drafts, evaluator critiques, loop until quality bar is met |
| 7 | Standup Companion | **Context compaction** - summarise old turns on the fly so conversations can run indefinitely |
| 8 | Async PM Assistant | **Fire-and-forget architecture** - queue-backed workers so heavy work doesn't block the chat |

Each pattern composes with the ones before it. Project 8 uses the tool loop (1), routing (2), memory (4), orchestration (5), and compaction (7) together.

## Current state

All eight projects are implemented and runnable end-to-end. Shared modules (`client.ts`, `store.ts`, `types.ts`, `tool-loop.ts`, `task-queue.ts`) are in place, and there's an optional live dashboard under `dashboard/` that watches the local document store and renders collections in the browser so that you can easily see agent in action.

Many features are not yet implemented, so play around and adapt as you wish for practice. `TUTORIAL.md` shows many "next steps" after each project that'll help you furthher deep dive ideas.

## Run it yourself

The tutorial is self-contained, `TUTORIAL.md` walks you through building the whole thing from an empty directory. You have two ways to use this repo:

### Option A - read the tutorial, build it yourself

Recommended. Clone this repo as a reference, then follow `TUTORIAL.md` in your own fresh directory. Every project is ~half a day to a day of work. When you get stuck, diff your file against the one here.

I used Claude Code to guide me through understanding the patterns. Write code yourself and understand it is what I would recommend.

### Option B - run the finished code

If you just want to see the patterns in action:

```sh
# 1. Clone and install
git clone <this-repo>
cd agentic-project-manager
pnpm install

# 2. Set your API key
export ANTHROPIC_API_KEY=sk-ant-...

# 3. Pick a project and run it
npx ts-node project-1/main.ts
```

Project 1 drops you into an interactive CLI. Later projects are a mix of interactive prompts and test harnesses (`main.test.ts` in each project dir).

### Optional: live dashboard

The doc store writes JSON to `./data/`. To watch it update as agents work:

```sh
cd dashboard
pnpm install
pnpm run dev
# open http://localhost:5173
```

See [`dashboard/README.md`](./dashboard/README.md) for details.

## Tech stack

- **TypeScript** (target ES2022, module Node16) on Node.js
- **`@anthropic-ai/sdk`** - the official Anthropic SDK, used directly
- Models: `claude-sonnet-4-6` for reasoning and composition, `claude-haiku-4-5` for cheap parsing and classification
- **Local persistence**: a Firestore-shaped JSON document store at `./data/` - same interface as real Firestore, so swapping to cloud Firestore later means replacing one file (`shared/store.ts`)
- **Dashboard**: Express + WebSocket + chokidar + Vite (optional)

## Layout

```
shared/             reusable modules that grow with each project
  client.ts         Anthropic SDK singleton
  store.ts          Firestore-style local doc store
  types.ts          Task, Note, Project, TeamMember, ...
  tool-loop.ts      generic Claude + tools agent loop
  task-queue.ts     fire-and-forget queue (Project 8)
project-1/ ... project-8/    one directory per pattern, each with main.ts
dashboard/          optional live viewer for ./data/
data/               auto-created on first write; gitignored
TUTORIAL.md         the tutorial itself
```

## Useful Links
https://github.com/anthropics/claude-cookbooks
