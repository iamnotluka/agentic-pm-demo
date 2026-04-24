# Learning Claude Patterns: 8 Side Projects (Project Management / TypeScript)

Each project teaches 1-2 core patterns from the Claude Cookbooks. They're ordered so each one builds on what you learned before. Each should take half a day to a full day max.

The running example across all 8 projects is a **Project Management assistant** — tasks with notes, status, due dates, assignees, and projects. By the end, you'll have built a fully async, multi-agent, memory-aware PM assistant that handles vision, classification, planning, and long conversations.

All projects use a Firestore-style document store for persistence.

---

## What You'll Be Building

Here's a sample conversation with the final assistant (after Project 8). Notice how the agent responds **instantly** even when work is happening in the background, and how it references past context from memory.

### Example conversation

```
You: Morning! Starting the day. What's on fire?

Bot: Good morning, Alex. Two things stand out:
     • "OAuth callback handler" (Alice, critical) is due tomorrow — still in_progress
     • "OAuth UX flows" (Carol) is overdue by 1 day
     Nothing else critical.

You: Log that Carol finished the OAuth UX flows yesterday, and add a note that
     Bob found a workaround for the iOS keyboard issue on the login screen.

Bot: On it — applying those updates now.

You: While we're here, show me Alice's tasks.

Bot: Alice has 2 open:
     • OAuth callback handler — in_progress, due 2026-04-24 (critical)
     • Session middleware refactor — todo (high)
     She's at ~28h of estimated work.

You: Plan tomorrow for me.

Bot: Morning standup at 9:30 (your usual). Focus areas:
     1. Alice to ship OAuth callback before EOD
     2. Bob to move to login screen integration now that Carol's flows are done
     3. Review the accessibility audit — it's been in todo for a week
     I can draft a standup Slack post if useful.

You: Yes please.

Bot: Drafting now — I'll have it ready in a moment.
     [On your next message, the report will be available.]

You: Anything else I should know?

Bot: Just finished the standup draft. Here it is:
     ──────────────────────────────
     Standup — 2026-04-17
     Done yesterday: OAuth UX flows (Carol)
     In progress: OAuth callback (Alice, ships today)
     Blocked: none
     Overdue: 0 after yesterday's updates
     ──────────────────────────────
     Also, FYI — I moved Bob back onto the frontend work per what you told me
     last week; he's unblocked on the keyboard issue.
```

### What the document store looks like after that conversation

```
data/
├── team/
│   ├── alice.json          { name: "Alice", role: "Backend Lead", ... }
│   ├── bob.json            { name: "Bob",   role: "Frontend",     ... }
│   └── carol.json          { name: "Carol", role: "Designer",     ... }
│
├── tasks/
│   ├── a7f2c1.json         { title: "OAuth callback handler",
│   │                         status: "in_progress", priority: "critical",
│   │                         assignee: "alice", due_date: "2026-04-24" }
│   ├── b3d8e9.json         { title: "OAuth UX flows",
│   │                         status: "done", assignee: "carol",
│   │                         completed_at: "2026-04-16T..." }
│   ├── b3d8e9/
│   │   └── notes/
│   │       └── n01.json    { content: "Bob found workaround for iOS keyboard...",
│   │                         author: "agent" }
│   └── c4e7f0.json         { title: "Session middleware refactor",
│                             status: "todo", assignee: "alice" }
│
├── memories/
│   ├── team_members.json   { alice: "backend lead, auth owner",
│   │                         bob: "frontend (moved back from platform 2026-04-10)",
│   │                         carol: "designer, onboarding + OAuth UX" }
│   ├── project_conventions.json
│   │                       { sprint_length: "2 weeks",
│   │                         standup_time: "9:30",
│   │                         definition_of_done: "tests + docs" }
│   └── user_preferences.json
│                           { report_format: "short bullets, no paragraphs" }
│
├── sessions/
│   └── session-1729094400.json
│                           { summary: "Standup coverage on 2026-04-17...",
│                             compactions: 0 }
│
└── task_queue/
    ├── q9a2c8.json         { type: "extract_tasks", status: "consumed",
    │                         result: { operations_applied: 2, ... } }
    └── qf5b3e.json         { type: "progress_report", status: "consumed",
                              result: { counts: {...}, overdue_count: 0 } }
```

### Which pattern does what

Every piece of the conversation above comes from a specific project:

| Moment in conversation | Pattern | Project |
|---|---|---|
| "Good morning, **Alex**" — remembers you across sessions | Memory | 4 |
| Classifies "Log that Carol..." as bulk status update | Classification | 2 |
| Responds **instantly** while parsing happens in background | Fire-and-forget | 8 |
| "She's at ~28h of estimated work" — reads from `tasks/` | CRUD + tools | 1 |
| "Plan tomorrow" — reasons through dependencies and capacity | Orchestrator / Thinking | 5, 6 |
| Remembers Bob moved teams last week | Memory across sessions | 4, 7 |
| Drafts standup report as background work | Fire-and-forget | 8 |

By the end of Project 8, you'll have built exactly this. Projects 1-7 teach each piece in isolation so the composition in Project 8 feels obvious.

---

**Prerequisites:**
```bash
pnpm init
pnpm add @anthropic-ai/sdk
pnpm exec tsc --init  # set "target": "ES2022", "module": "Node16", "moduleResolution": "Node16"
```

> Using pnpm throughout. If you prefer npm or yarn, everything works the same — substitute `pnpm add` → `npm install` / `yarn add`, `pnpm exec` → `npx` / `yarn exec`.

```typescript
// shared/client.ts — every project imports this
import Anthropic from "@anthropic-ai/sdk";

export const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
export const MODEL = "claude-sonnet-4-6";
```

### Optional: a live dashboard for watching your data change

Highly recommended. Every project writes JSON documents to `./data/`. Running a small dashboard in a second terminal lets you *see* tasks, notes, memories, and queue items update in real time while you chat with your agent — much more satisfying than inspecting files by hand.

Don't build it yourself. Paste the prompt below into Claude Code (or claude.ai) in a new directory called `dashboard/`, and let it generate the whole thing:

```
Build me a minimal live dashboard that shows everything in a Firestore-style document
store living on disk as JSON files under `../data/` (the parent project's data folder).

Keep it as simple as possible — the goal is to see all the data, not to look fancy.

Tech:
- React + Vite for the frontend.
- Node.js + Express + chokidar for the backend, on port 3737.
- Backend watches ../data/ recursively and pushes changes to the frontend over WebSocket.
- On client connect, backend reads the whole tree and sends it.
- On any file change/add/delete, backend sends an update.
- Minimal styling — basic CSS or Tailwind via CDN is fine. No animations, no kanban, no
  color coding required. Just render the data clearly.

Frontend:
- One page. A top-level section per collection found in ../data/.
- For each collection: a heading (the collection path) and a list of its documents.
- Each document: its ID and the raw JSON rendered in a <pre> block is fine.
- Subcollections (e.g. tasks/{id}/notes/) render as nested sections under their parent.
- A tiny "live" indicator at the top that pulses when an update arrives.

Expected collections (some may be empty — render nothing for empty ones):
tasks, tasks/{id}/notes, projects, projects/{id}/notes, team, memories,
sessions, task_queue, users/{userId}/daily.

Use pnpm (pnpm init, pnpm add, pnpm run dev). Include a README.md with install + run
instructions. Assume ../data/ is populated by the parent project's runs — the dashboard
only reads.

Keep it small. Prefer fewer files and less code over anything clever.
```

Run it in a second terminal: the 8 projects write to `./data/` as you chat with them, and the dashboard picks up every change instantly. Zero coupling — the dashboard doesn't import any project code, it just reads files.

---

## Shared: The Document Store

Before starting the projects, create this Firestore-style document store. It mimics Firestore's `collection("x").doc("y").set(data)` pattern but stores everything as local JSON files. When you're ready for production, swap this for the real Firestore SDK — the interface is the same.

```typescript
// shared/store.ts
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  statSync,
} from "fs";
import { join } from "path";
import { randomUUID } from "crypto";

const DATA_DIR = "./data";

interface DocSnapshot<T = Record<string, unknown>> {
  id: string;
  exists: boolean;
  data: () => T | undefined;
}

interface QuerySnapshot<T = Record<string, unknown>> {
  docs: DocSnapshot<T>[];
  empty: boolean;
}

/**
 * Collection path semantics:
 *   "tasks"                     → data/tasks/
 *   "tasks/abc123/notes"        → data/tasks/abc123/notes/    (subcollection)
 *   "users/u1/daily"            → data/users/u1/daily/        (nested)
 *
 * A document at `{collectionPath}/{id}` lives on disk as
 *   data/{collectionPath}/{id}.json
 *
 * A document and a subcollection can coexist: docs/abc123.json (the document)
 * sits next to docs/abc123/ (the directory that holds its subcollections).
 */
function normalizeCollectionPath(path: string): string {
  // Strip leading/trailing slashes so "tasks", "/tasks/", and "tasks/" all match.
  return path.replace(/^\/+|\/+$/g, "");
}

class DocRef<T = Record<string, unknown>> {
  constructor(
    private readonly collectionPath: string,
    public readonly id: string,
  ) {}

  /** Filesystem path to this document's JSON file. */
  private get docFilePath(): string {
    return join(DATA_DIR, this.collectionPath, `${this.id}.json`);
  }

  /** Filesystem path to the directory that holds this document's collection. */
  private get collectionDir(): string {
    return join(DATA_DIR, this.collectionPath);
  }

  async get(): Promise<DocSnapshot<T>> {
    if (!existsSync(this.docFilePath)) {
      return { id: this.id, exists: false, data: () => undefined };
    }
    const raw = JSON.parse(readFileSync(this.docFilePath, "utf-8"));
    return { id: this.id, exists: true, data: () => raw as T };
  }

  async set(data: T): Promise<void> {
    mkdirSync(this.collectionDir, { recursive: true });
    writeFileSync(this.docFilePath, JSON.stringify(data, null, 2));
  }

  async update(fields: Partial<T>): Promise<void> {
    const snap = await this.get();
    const existing = snap.data() ?? ({} as T);
    await this.set({ ...existing, ...fields } as T);
  }

  async delete(): Promise<void> {
    if (existsSync(this.docFilePath)) unlinkSync(this.docFilePath);
  }
}

class CollectionRef<T = Record<string, unknown>> {
  constructor(private readonly collectionPath: string) {}

  /** Filesystem path to this collection's directory. */
  private get collectionDir(): string {
    return join(DATA_DIR, this.collectionPath);
  }

  doc(id: string): DocRef<T> {
    return new DocRef<T>(this.collectionPath, id);
  }

  async add(data: T): Promise<DocRef<T>> {
    const id = randomUUID().slice(0, 8);
    const ref = this.doc(id);
    await ref.set(data);
    return ref;
  }

  async get(): Promise<QuerySnapshot<T>> {
    if (!existsSync(this.collectionDir)) return { docs: [], empty: true };

    // Only include regular JSON files. Directories inside a collection are
    // subcollections (one per document id) and must not be returned as docs.
    const entries = readdirSync(this.collectionDir);
    const jsonFiles = entries.filter((entry) => {
      if (!entry.endsWith(".json")) return false;
      try {
        return statSync(join(this.collectionDir, entry)).isFile();
      } catch {
        return false;
      }
    });

    const docs = jsonFiles.map((f) => {
      const id = f.replace(/\.json$/, "");
      const raw = JSON.parse(readFileSync(join(this.collectionDir, f), "utf-8"));
      return { id, exists: true, data: () => raw as T } as DocSnapshot<T>;
    });

    return { docs, empty: docs.length === 0 };
  }
}

class DocumentStore {
  collection<T = Record<string, unknown>>(name: string): CollectionRef<T> {
    return new CollectionRef<T>(normalizeCollectionPath(name));
  }
}

export const db = new DocumentStore();
```

**Usage looks just like Firestore:**
```typescript
// Create a task
await db.collection("tasks").doc("task-1").set({
  title: "Fix the auth bug",
  status: "todo",
  priority: "high",
  due_date: "2026-04-24",
});

// Read a task
const snap = await db.collection("tasks").doc("task-1").get();
if (snap.exists) console.log(snap.data());

// Add with auto-ID
const ref = await db.collection("tasks").add({
  title: "Review PR #42",
  status: "todo",
  priority: "medium",
});

// Update (merge fields — doesn't overwrite other fields)
await db.collection("tasks").doc("task-1").update({ status: "in_progress" });

// List all tasks
const all = await db.collection("tasks").get();
all.docs.forEach((d) => console.log(d.id, d.data()));

// Subcollections work too — notes attached to a task
await db.collection("tasks/task-1/notes").add({
  content: "Found the root cause — race condition in the session middleware",
  author: "alex",
  created_at: new Date().toISOString(),
});

// Delete
await db.collection("tasks").doc("task-1").delete();
```

### Core shapes used across all projects

```typescript
// shared/types.ts
export interface Task {
  title: string;
  description?: string;
  status: "todo" | "in_progress" | "review" | "blocked" | "done";
  priority: "low" | "medium" | "high" | "critical";
  due_date?: string;            // ISO 8601, e.g. "2026-04-24"
  assignee?: string;            // team member ID
  project_id?: string;
  tags?: string[];
  estimated_hours?: number;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface Note {
  content: string;
  author: string;
  created_at: string;
}

export interface Project {
  name: string;
  description: string;
  owner: string;
  start_date: string;
  end_date?: string;
  status: "planning" | "active" | "on_hold" | "completed";
}

export interface TeamMember {
  name: string;
  role: string;                 // "Backend Engineer", "Designer", etc.
  email: string;
  capacity_hours_per_week?: number;
}
```

### How `shared/` grows

These three files (`client.ts`, `store.ts`, `types.ts`) exist from day one. Every project after that adds **exactly one new module to `shared/`** and reuses everything that came before. By Project 8, `shared/` IS the PM assistant — each `project-N/main.ts` is a thin demo (~40-80 lines) that wires together the newly-added module alongside earlier ones.

```
shared/
  client.ts, store.ts, types.ts         ← exist from day 1
  tool-loop.ts                          ← added in Project 1
  classifier.ts                         ← added in Project 2
  vision-extractor.ts                   ← added in Project 3
  memory.ts                             ← added in Project 4
  orchestrator.ts                       ← added in Project 5
  roadmap-generator.ts                  ← added in Project 6
  compacting-chat.ts                    ← added in Project 7
  task-queue.ts, workers.ts, notifier.ts, agent.ts   ← added in Project 8
```

Each project opens with a **"What's new and what's reused"** callout so you always know which parts of `shared/` you're building vs. leveraging. Project 8's `main.ts` is pure wiring: it imports from every previous project's shared module and composes them into the full app.

---

## Project 1: The Task Manager (Tool-Call Loop + CRUD)

**Pattern:** `tool_use/customer_service_agent.ipynb`
**What you learn:** How Claude calls your functions, the tool-call loop, tool schemas
**Time:** 3-4 hours

### What's new and what's reused

- **New in `shared/`: `tool-loop.ts`** — a generic, reusable "Claude + tools" chat engine. Every later project imports this unchanged.
- **Reuses from `shared/`:** `client.ts`, `store.ts`, `types.ts`.

### The idea

Build a CLI chatbot that manages tasks. You talk to it naturally ("Add a task to fix the login bug, high priority, due Friday") and it calls your CRUD functions to create/read/update/delete tasks in the document store. Notes live in a subcollection per task.

This is the mechanical foundation of the entire PM assistant. Once you build `shared/tool-loop.ts`, every later project gets it for free.

### Step 1: Build the reusable tool loop

`shared/tool-loop.ts` is the engine. It takes a tool schema array, a dispatcher that knows how to execute each tool name, and a system prompt — and runs the classic "Claude responds → execute tool → feed result back → repeat until done" loop.

This file is **domain-neutral**. It knows nothing about tasks, nutrition, memory, or anything else. Projects 2, 4, 5, 8 all import this same `runTurn` function without modification. That's the whole point of Option A: build once, compose forever.

```typescript
// shared/tool-loop.ts
import Anthropic from "@anthropic-ai/sdk";
import { client, MODEL } from "./client";

export type ToolDispatcher = (
  name: string,
  input: Record<string, unknown>,
) => Promise<unknown>;

export interface AgentConfig {
  tools: Anthropic.Tool[];
  dispatcher: ToolDispatcher;
  system: string;
  model?: string;
  maxTokens?: number;
  onToolCall?: (name: string, input: Record<string, unknown>) => void;
}

export async function runTurn(
  userMessage: string,
  history: Anthropic.MessageParam[],
  config: AgentConfig,
): Promise<string> {
  history.push({ role: "user", content: userMessage });

  let response = await client.messages.create({
    model: config.model ?? MODEL,
    max_tokens: config.maxTokens ?? 1024,
    system: config.system,
    tools: config.tools,
    messages: history,
  });

  // THE LOOP: keep going while Claude wants to call tools
  while (response.stop_reason === "tool_use") {
    const toolUse = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    )!;

    config.onToolCall?.(toolUse.name, toolUse.input as Record<string, unknown>);

    const result = await config.dispatcher(
      toolUse.name,
      toolUse.input as Record<string, unknown>,
    );

    history.push({ role: "assistant", content: response.content });
    history.push({
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: toolUse.id,
          content: JSON.stringify(result),
        },
      ],
    });

    response = await client.messages.create({
      model: config.model ?? MODEL,
      max_tokens: config.maxTokens ?? 1024,
      system: config.system,
      tools: config.tools,
      messages: history,
    });
  }

  const textBlock = response.content.find(
    (b): b is Anthropic.TextBlock => b.type === "text",
  );
  history.push({ role: "assistant", content: response.content });
  return textBlock?.text ?? "";
}
```

The contract:
- Caller supplies `tools` schemas, a `dispatcher` to execute tools by name, and a `system` prompt
- Caller owns the `history` array — `runTurn` mutates it in place so the caller can keep a session alive across multiple user messages
- `onToolCall` is an optional hook for logging/debugging (Project 1 uses it to print tool calls; Project 8 uses it to log background-queue events)

Do **not** put task-specific logic in here. Keep it tiny and generic.

### Step 2: Define CRUD functions against the document store

```typescript
// project-1/tasks.ts
import { db } from "../shared/store";
import type { Task, Note } from "../shared/types";

const tasks = db.collection<Task>("tasks");

function now(): string {
  return new Date().toISOString();
}

export async function createTask(input: {
  title: string;
  description?: string;
  priority?: Task["priority"];
  due_date?: string;
  assignee?: string;
  project_id?: string;
  tags?: string[];
  estimated_hours?: number;
}) {
  const task: Task = {
    title: input.title,
    description: input.description,
    status: "todo",
    priority: input.priority ?? "medium",
    due_date: input.due_date,
    assignee: input.assignee,
    project_id: input.project_id,
    tags: input.tags,
    estimated_hours: input.estimated_hours,
    created_at: now(),
    updated_at: now(),
  };
  const ref = await tasks.add(task);
  return { id: ref.id, status: "created", task };
}

export async function getTask(input: { task_id?: string; title?: string }) {
  if (input.task_id) {
    const snap = await tasks.doc(input.task_id).get();
    if (snap.exists) return { id: snap.id, ...snap.data() };
  }
  if (input.title) {
    const all = await tasks.get();
    const match = all.docs.find((d) =>
      d.data()!.title.toLowerCase().includes(input.title!.toLowerCase()),
    );
    if (match) return { id: match.id, ...match.data() };
  }
  return { error: "Task not found" };
}

export async function updateTask(input: {
  task_id: string;
  title?: string;
  description?: string;
  status?: Task["status"];
  priority?: Task["priority"];
  due_date?: string;
  assignee?: string;
  project_id?: string;
}) {
  const { task_id, ...fields } = input;
  const snap = await tasks.doc(task_id).get();
  if (!snap.exists) return { error: "Task not found" };

  const updates = Object.fromEntries(
    Object.entries(fields).filter(([_, v]) => v !== undefined),
  );

  // Auto-stamp completed_at when transitioning to done
  if (updates.status === "done") {
    (updates as Partial<Task>).completed_at = now();
  }
  (updates as Partial<Task>).updated_at = now();

  await tasks.doc(task_id).update(updates as Partial<Task>);
  const updated = await tasks.doc(task_id).get();
  return { status: "updated", task: updated.data() };
}

export async function deleteTask(input: { task_id: string }) {
  const snap = await tasks.doc(input.task_id).get();
  if (!snap.exists) return { error: "Task not found" };
  await tasks.doc(input.task_id).delete();
  return { status: "deleted", task: snap.data() };
}

export async function listTasks(input: {
  status?: Task["status"];
  assignee?: string;
  due_before?: string;
}) {
  const all = await tasks.get();
  let results = all.docs.map((d) => ({ id: d.id, ...d.data()! }));

  if (input.status) results = results.filter((t) => t.status === input.status);
  if (input.assignee) results = results.filter((t) => t.assignee === input.assignee);
  if (input.due_before) {
    results = results.filter((t) => t.due_date && t.due_date <= input.due_before!);
  }

  return results;
}

export async function addNoteToTask(input: {
  task_id: string;
  content: string;
  author?: string;
}) {
  const snap = await tasks.doc(input.task_id).get();
  if (!snap.exists) return { error: "Task not found" };

  const notes = db.collection<Note>(`tasks/${input.task_id}/notes`);
  const ref = await notes.add({
    content: input.content,
    author: input.author ?? "user",
    created_at: now(),
  });

  // Bump updated_at on parent task
  await tasks.doc(input.task_id).update({ updated_at: now() });

  return { status: "note_added", note_id: ref.id, content: input.content };
}
```

### Step 3: Define tool schemas

This is the contract between Claude and your functions. Claude reads these schemas to know what it can call and what arguments to pass. These are project-specific (they describe tasks, not arbitrary tools), so they live in `project-1/`, not `shared/`.

```typescript
// project-1/tools.ts
import Anthropic from "@anthropic-ai/sdk";

export const tools: Anthropic.Tool[] = [
  {
    name: "create_task",
    description:
      "Create a new task. Use when the user wants to add, create, or log a new task.",
    input_schema: {
      type: "object" as const,
      properties: {
        title: { type: "string", description: "Short task title" },
        description: { type: "string", description: "Longer description of the task" },
        priority: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
          description: "Task priority (defaults to medium)",
        },
        due_date: {
          type: "string",
          description:
            "ISO date (YYYY-MM-DD). Convert relative dates like 'Friday' or 'next week' to absolute dates before passing.",
        },
        assignee: { type: "string", description: "Name or ID of the assignee" },
        project_id: { type: "string", description: "ID of the parent project" },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Tags like 'bug', 'frontend', 'auth'",
        },
        estimated_hours: { type: "number", description: "Estimated hours to complete" },
      },
      required: ["title"],
    },
  },
  {
    name: "get_task",
    description: "Look up a task by ID or title (partial match).",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string", description: "The task's unique ID" },
        title: { type: "string", description: "Search by title (partial match)" },
      },
    },
  },
  {
    name: "update_task",
    description:
      "Update fields on an existing task. Use to change status, priority, due date, or assignee.",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string", description: "The task's unique ID" },
        title: { type: "string" },
        description: { type: "string" },
        status: {
          type: "string",
          enum: ["todo", "in_progress", "review", "blocked", "done"],
        },
        priority: { type: "string", enum: ["low", "medium", "high", "critical"] },
        due_date: { type: "string", description: "ISO date (YYYY-MM-DD)" },
        assignee: { type: "string" },
        project_id: { type: "string" },
      },
      required: ["task_id"],
    },
  },
  {
    name: "delete_task",
    description: "Delete a task by ID.",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string", description: "The task's unique ID" },
      },
      required: ["task_id"],
    },
  },
  {
    name: "list_tasks",
    description:
      "List tasks, optionally filtered by status, assignee, or due-before date.",
    input_schema: {
      type: "object" as const,
      properties: {
        status: {
          type: "string",
          enum: ["todo", "in_progress", "review", "blocked", "done"],
        },
        assignee: { type: "string" },
        due_before: {
          type: "string",
          description:
            "ISO date (YYYY-MM-DD). Returns tasks due on or before this date.",
        },
      },
    },
  },
  {
    name: "add_note_to_task",
    description:
      "Add a note to a task. Notes are stored in a subcollection on the task.",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string" },
        content: { type: "string", description: "The note content" },
        author: { type: "string", description: "Who wrote the note (defaults to 'user')" },
      },
      required: ["task_id", "content"],
    },
  },
];
```

### Step 4: Wire it up — the thin `main.ts`

Now `main.ts` is a small wiring file. It builds a dispatcher map, constructs the system prompt, and hands everything to `runTurn`. The tool-call loop itself lives in `shared/tool-loop.ts` — here we just compose.

```typescript
// project-1/main.ts
import { createInterface } from "readline/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools } from "./tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "./tasks";

const SYSTEM = `You are a project management assistant. Use the tools to manage tasks.

IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates (like "Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- If a task reference is ambiguous ("the auth bug"), use list_tasks or get_task by title
  to find it, then act on the correct ID.`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  console.log("Task Manager (type 'quit' to exit)\n");
  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;
    const reply = await runTurn(input, history, {
      tools,
      dispatcher,
      system: SYSTEM,
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });
    console.log(`Bot: ${reply}\n`);
  }
  rl.close();
}

main();
```

That's it — about 50 lines of wiring. The work is factored across three files:

| File | Role | Reused by |
|---|---|---|
| `shared/tool-loop.ts` | Generic Claude + tools engine | Every later project |
| `project-1/tasks.ts` | Domain logic (CRUD against Firestore-style store) | Project 8 (worker) |
| `project-1/tools.ts` | Tool schemas (Claude-facing contract) | Project 8 reuses schemas |

The beauty: when you get to Project 4, you'll write `shared/memory.ts` that exports `memoryTools` and `dispatchMemory`, then `project-4/main.ts` will look almost identical to this one — same `runTurn`, different tool/dispatcher pair.

### Try these conversations

```
You: Add a task to fix the login bug, high priority, due Friday
You: Also add "Review PR #42", assigned to Alice, medium priority
You: Show me all my high priority tasks
You: What's due this week?
You: Mark the login bug as in progress
You: Add a note to that task: root cause is a race condition in session middleware
You: Now mark it as done
```

### What to notice

1. Claude reads the tool schemas and picks the right function based on your natural language — you never name the tool yourself.
2. The `while (response.stop_reason === "tool_use")` loop fires **multiple tools in a single turn** when needed. Say "Mark the login bug as done" and watch the log: `list_tasks` runs first to find the ID, then `update_task` runs to change the status, all before you see a reply.
3. You never told Claude the task IDs — it looks them up by partial title match via `get_task` or `list_tasks`.
4. Relative dates ("Friday", "next week") come back as absolute ISO dates because the system prompt tells Claude to convert them using today's date.
5. Notes live in a subcollection at `data/tasks/{id}/notes/`. Open the file on disk — the nested directory structure matches what a real Firestore backend would hold.
6. The tool schemas (`project-1/tools.ts`) are the contract between Claude and your code. Nothing else drives tool selection — no routing rules, no regex, just the schema descriptions.
7. `main.ts` is about 50 lines. The tool-call loop — the part that's actually tricky — lives in `shared/tool-loop.ts` and is generic: it knows nothing about tasks.
8. The `ToolDispatcher` type is just `(name, input) => Promise<unknown>`. Any async function can plug in — no framework, no magic.

### What you can do now

After running Project 1, you have a working task manager driven by natural language. You can create, read, update, and delete tasks, add notes, filter by status / assignee / due date, and Claude handles ID lookups and date parsing for you.

#### Example session

```
You: Add a task to fix the login bug, critical, due Friday
  -> create_task({"title":"Fix the login bug","priority":"critical","due_date":"2026-04-24"})
Bot: Created task a7f2c1 — "Fix the login bug" (critical, due 2026-04-24).

You: Also add "Review PR #42", assigned to Alice, medium
  -> create_task({"title":"Review PR #42","priority":"medium","assignee":"alice"})
Bot: Created task b3d8e9 — "Review PR #42" (medium, assignee: alice).

You: What's due this week?
  -> list_tasks({"due_before":"2026-04-24"})
Bot: One task due this week:
     • a7f2c1: "Fix the login bug" — critical, due 2026-04-24

You: Mark the login bug as in progress
  -> list_tasks({"status":"todo"})
  -> update_task({"task_id":"a7f2c1","status":"in_progress"})
Bot: Moved "Fix the login bug" to in_progress.

You: Add a note to it: root cause is a race condition in session middleware
  -> add_note_to_task({"task_id":"a7f2c1","content":"root cause is a race condition..."})
Bot: Added note to "Fix the login bug".

You: Actually mark it as done
  -> update_task({"task_id":"a7f2c1","status":"done"})
Bot: Closed "Fix the login bug" — nice.

You: Show me Alice's open tasks
  -> list_tasks({"assignee":"alice"})
Bot: Alice has 1 open task:
     • b3d8e9: "Review PR #42" (medium)
```

Notice the "Mark the login bug as in progress" turn — Claude ran **two tools in sequence** (`list_tasks` to find the ID, then `update_task`) before replying. That's the tool-call loop in action.

#### What's on disk

After that session, `data/` looks like:

```
data/
└── tasks/
    ├── a7f2c1.json         { title: "Fix the login bug",
    │                         status: "done", priority: "critical",
    │                         due_date: "2026-04-24",
    │                         completed_at: "2026-04-17T..." }
    ├── a7f2c1/
    │   └── notes/
    │       └── n01.json    { content: "root cause is a race condition...",
    │                         author: "user" }
    └── b3d8e9.json         { title: "Review PR #42",
                              status: "todo", priority: "medium",
                              assignee: "alice" }
```

Every task is a document. Every note is a document in a subcollection on its parent task. Swap `shared/store.ts` for the Firestore SDK and this same structure lives in the cloud unchanged.

### Stretch goals

- Add a `search_tasks` tool that does fuzzy matching across title, description, and notes
- Handle multi-step operations: "Move all of Alice's tasks to Bob" (needs list + update loop)
- Add a `bulk_update_status` tool that updates many tasks at once
- Add a `list_notes` tool that reads from the `tasks/{id}/notes` subcollection

### Where this falls short — and what Project 2 fixes

Try this: ask for a quick status update ("what's due today?") and then ask for a detailed weekly report ("give me a summary for Slack"). You'll get the same tone and format for both. The single system prompt treats every message the same — a jack-of-all-trades PM assistant.

Project 2 introduces `shared/classifier.ts`: an intent classifier that labels each incoming message (task creation, progress query, reporting, planning, etc.) before it hits `runTurn`. Each intent gets its own specialist prompt tuned for that purpose — concise for status updates, structured for reports, analytical for planning. Same `runTurn`, same tools, smarter upstream steering.

---

## Project 2: The Request Router (Classification + Routing)

**Patterns:** `capabilities/classification/guide.ipynb` + `patterns/agents/basic_workflows.ipynb`
**What you learn:** Intent classification, prompt chaining, routing to specialized handlers
**Time:** 3-4 hours

### The idea

Build a system that classifies incoming PM requests and routes them to specialized handler prompts. You'll implement three levels of classification accuracy (simple, few-shot, chain-of-thought) and see the difference.

This teaches you how your main PM agent will classify user intent and route to the right sub-agent.

### Step 1: Define categories and specialist prompts

```typescript
// project-2/categories.ts
export const CATEGORIES = `
<categories>
    <category>
        <label>Task Creation</label>
        <description>User wants to add, create, or log one or more new tasks</description>
    </category>
    <category>
        <label>Status Update</label>
        <description>User wants to change the status of a task (done, in progress, blocked)</description>
    </category>
    <category>
        <label>Progress Query</label>
        <description>User asks about progress, sprint status, or what's remaining</description>
    </category>
    <category>
        <label>Planning</label>
        <description>User wants help deciding what to work on, prioritizing, or planning a sprint</description>
    </category>
    <category>
        <label>Reporting</label>
        <description>User wants a summary, weekly report, or export</description>
    </category>
    <category>
        <label>General Chat</label>
        <description>Casual conversation, clarifying questions, or general PM advice</description>
    </category>
</categories>`;

export const FEW_SHOT_EXAMPLES = `
<examples>
    <example><message>"Add a task to update the docs"</message><label>Task Creation</label></example>
    <example><message>"I finished the auth refactor"</message><label>Status Update</label></example>
    <example><message>"How's the sprint going?"</message><label>Progress Query</label></example>
    <example><message>"What should I work on next?"</message><label>Planning</label></example>
    <example><message>"Give me a weekly summary"</message><label>Reporting</label></example>
    <example><message>"Thanks!"</message><label>General Chat</label></example>
    <example><message>"Move the onboarding task to next sprint"</message><label>Status Update</label></example>
    <example><message>"Are we going to hit the deadline?"</message><label>Progress Query</label></example>
    <example><message>"Let's plan tomorrow"</message><label>Planning</label></example>
</examples>`;

export const SPECIALIST_PROMPTS: Record<string, string> = {
  "task creation": `You are a task-creation specialist. When the user describes work to do:
1. Break it into discrete tasks if necessary (one task per actionable item)
2. Infer sensible defaults: priority, estimated hours, tags
3. Convert relative dates to absolute ISO dates
4. Confirm what you've queued for creation before finishing
Be precise and concise.`,

  "status update": `You are a status-update specialist. When the user reports progress:
1. Identify the exact task being updated
2. Apply the new status (done, in_progress, blocked, review)
3. If status=blocked, ask for a brief reason and add it as a note
4. Confirm with the new state
Be warm but brief.`,

  "progress query": `You are a progress analyst. When the user asks about progress:
1. Summarize by status counts (X done, Y in progress, Z blocked)
2. Highlight anything due soon or overdue
3. Flag risks (blockers, too many in progress, stalled tasks)
4. End with a concrete observation or recommendation
Be data-driven but readable.`,

  planning: `You are a planning specialist. When the user wants to plan:
1. Ask about the time horizon if not clear (today, sprint, roadmap)
2. Consider priority, deadlines, dependencies, and current workload
3. Propose a specific ordering with reasoning
4. Keep the proposal short and scannable
Be decisive — users come here for recommendations, not more questions.`,

  reporting: `You are a reporting specialist. When the user wants a report:
1. Structure: completed, in progress, blocked, upcoming
2. Include counts and any notable patterns (e.g. "3 tasks slipped past due")
3. Keep it executive-scannable — bullet points, no paragraphs
4. End with a one-line bottom line
Be concise and professional.`,

  "general chat": `You are a friendly PM assistant. Keep it conversational.
Answer questions, offer encouragement, share PM best practices when relevant.
Be warm but brief — users come back to work quickly.`,
};
```

### Step 2: Three classifiers — simple, few-shot, chain-of-thought

```typescript
// project-2/classifiers.ts
import { client, MODEL } from "../shared/client";
import { CATEGORIES, FEW_SHOT_EXAMPLES } from "./categories";

export async function classifySimple(message: string): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 100,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `Classify this message into one of these categories:\n${CATEGORIES}\n\nMessage: "${message}"\n\nRespond with just the category label.`,
      },
      { role: "assistant", content: "<category>" },
    ],
    stop_sequences: ["</category>"],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text.trim() : "";
}

export async function classifyFewShot(message: string): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 100,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `Classify this message into one of these categories:\n${CATEGORIES}\n\nUse these examples as reference:\n${FEW_SHOT_EXAMPLES}\n\nMessage: "${message}"\n\nRespond with just the category label.`,
      },
      { role: "assistant", content: "<category>" },
    ],
    stop_sequences: ["</category>"],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text.trim() : "";
}

export async function classifyCot(message: string): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 400,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `Classify this message into one of these categories:\n${CATEGORIES}\n\nUse these examples as reference:\n${FEW_SHOT_EXAMPLES}\n\nMessage: "${message}"\n\nFirst reason step-by-step about which category fits best, then give your answer.\nUse this format:\n\n<response>\n    <reasoning>Your step-by-step analysis</reasoning>\n    <category>The category label</category>\n</response>`,
      },
      { role: "assistant", content: "<response>\n    <reasoning>" },
    ],
    stop_sequences: ["</category>"],
  });

  const block = response.content[0];
  if (block.type !== "text") return "";
  const match = block.text.match(/<category>\s*(.*)/);
  return match ? match[1].trim() : block.text.trim();
}
```

### Step 3: The classifier-comparison harness — `main.test.ts`

Same two-entry-point pattern you'll see for every integration project from here on. `main.test.ts` is the diagnostic: it runs six canned messages through all three classifiers side by side, then does a tool-less routed response for three of them. No task tools yet — the goal is to see the classifiers differ, nothing more. You won't run this after the first day, but it's the thing that tells you *which* classifier strategy to trust when you build the real agent in Step 4.

```typescript
// project-2/main.test.ts
import { client, MODEL } from "../shared/client";
import { SPECIALIST_PROMPTS } from "./categories";
import { classifySimple, classifyFewShot, classifyCot } from "./classifiers";

async function route(message: string): Promise<string> {
  const category = await classifyCot(message);
  console.log(`  [Classified as: ${category}]`);

  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ?? SPECIALIST_PROMPTS["general chat"];

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 500,
    system: specialist,
    messages: [{ role: "user", content: message }],
  });

  const block = response.content[0];
  return block.type === "text" ? block.text : "";
}

async function main() {
  const testMessages = [
    "I'm worried we won't finish the auth work in time",
    "Add a bug for the intermittent 500s on login",
    "Move the onboarding flow to next sprint and mark the API rework as done",
    "What's left for today?",
    "Plan my week",
    "Give me a summary I can paste into Slack for standup",
  ];

  console.log("=== Comparing classifiers ===\n");
  for (const msg of testMessages) {
    console.log(`Message: "${msg}"`);
    const [simple, fewShot, cot] = await Promise.all([
      classifySimple(msg),
      classifyFewShot(msg),
      classifyCot(msg),
    ]);
    console.log(`  Simple:   ${simple}`);
    console.log(`  Few-shot: ${fewShot}`);
    console.log(`  CoT:      ${cot}\n`);
  }

  console.log("\n=== Full routed responses ===\n");
  for (const msg of testMessages.slice(0, 3)) {
    console.log(`You: "${msg}"`);
    console.log(`Bot: ${await route(msg)}\n`);
  }
}

main();
```

### Step 4: Compose into an interactive REPL — `main.ts`

The harness proved classification works. Now wire it into a real REPL that actually does things: classify each turn, swap the specialist prompt in, keep Project 1's tool-use guardrails, dispatch through the shared `runTurn` loop against the Project-1 tool set. Everything in this file either comes from Project 1 or from `./classifiers` + `./categories`. No new shared modules.

```typescript
// project-2/main.ts
import { createInterface } from "readline/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "./classifiers";
import { SPECIALIST_PROMPTS } from "./categories";

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Always resolve the real ID via get_task
  (by title) or list_tasks before calling update_task, delete_task, or add_note_to_task.
- Format descriptions as one tight sentence. Format notes as short skimmable lines with
  hyphen bullets ("- ").`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

function buildSystem(category: string): string {
  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ??
    SPECIALIST_PROMPTS["general chat"];
  return `${specialist}\n\n${BASE_RULES}`;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  console.log("PM Router (type 'quit' to exit)\n");

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    const reply = await runTurn(input, history, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

Two design calls worth flagging:

1. **Compose, don't replace, the system prompt.** The specialist sets the *voice* ("You are a task-creation specialist…"). Project 1's guardrails ("never trust user-typed IDs…") are *process* rules that apply regardless of voice. Concatenating the specialist on top of `BASE_RULES` keeps both. Swapping the specialist alone would silently lose every guardrail.
2. **The classifier runs on Haiku.** `project-2/classifiers.ts` already points at the `HAIKU` export from `shared/client.ts`. Classification is a "pick one label from a short list" job — Sonnet is overkill here and makes every turn feel sluggish. Keep Sonnet for the specialist response (`runTurn` uses `MODEL`).

### What to notice

1. The simple classifier struggles with ambiguous messages ("I'm worried we won't finish..." could be Progress Query OR Planning)
2. Few-shot examples anchor Claude's understanding of category boundaries
3. Chain-of-thought forces reasoning, catching edge cases the simple version misses
4. The two-stage pattern (classify then route) separates concerns cleanly
5. Strong instructions plus `stop_sequences` on CoT keep the output clean without needing assistant-message prefill (which the current model doesn't support)
6. The three classifiers run in `Promise.all` — parallel API calls for faster comparison
7. Multi-intent messages like "Move the onboarding flow to next sprint AND mark the API rework as done" will classify as a single intent (probably Status Update). That's a real limitation of pure classification — splitting is not what this project does.

### Run this right now

Project 2 ships two entry points. Run both.

**1. Compare the classifiers** — `npx ts-node project-2/main.test.ts`

The six canned test messages run through all three classifiers side by side, then three of them run through a tool-less specialist for a response-tone demo. Watch where Simple disagrees with Few-shot, and where CoT catches what both miss. Try swapping in your own messages.

**2. Run the integrated router** — `npx ts-node project-2/main.ts`

This is Project 1's task-manager REPL with Project 2's classifier in front of it. It imports the tools and handlers directly from `project-1/` — first cross-project composition in the tutorial, and the pattern every later project follows (each one adds a module, later ones compose earlier ones).

Every turn is classified with CoT (on Haiku — cheap, fast, accurate enough), the matching specialist prompt is composed on top of a shared `BASE_RULES` block carrying Project 1's tool-use guardrails, and `runTurn` dispatches through the full Project 1 tool set against the real document store.

Ask for "a short status report I can paste into Slack" and then "add a bug for the intermittent 500s" — same bot, two completely different voices, same underlying task store. You'll see a `[routed → …]` breadcrumb per turn so you can watch the classifier pick a lane.

**New vs. Project 1:** Project 1 used one system prompt for every message, so a quick status check and a detailed report came back in the same jack-of-all-trades tone. Now the prompt changes per intent *and the same tools from Project 1 sit behind it* — reports are crisp, planning is decisive, status updates are brief, tasks still get created and notes still land in the store. Voice adapts, behavior stays correct.

### Stretch goals

- Add a confidence score: have the CoT classifier output 0-1 confidence alongside the category
- Multi-intent handling: split messages with "and" into separate classifications
- Use Haiku for classification (cheaper) and Sonnet for the specialist response (better quality)
- Measure accuracy: build a test set of 50 messages with known labels, compare classifier scores

---

## Project 3: The Whiteboard Scanner (Vision + Structured Extraction)

**Patterns:** `tool_use/vision_with_tools.ipynb` + `multimodal/best_practices_for_vision.ipynb`
**What you learn:** Passing images to Claude, using tool schemas to force structured output, writing results to Firestore docs
**Time:** 3-4 hours

### The idea

Take a photo of a whiteboard, a sticky-note wall, a handwritten TODO list, or a screenshot of meeting notes — and get back a fully structured array of tasks ready to write to the document store. Claude is forced to return guaranteed-structure JSON via a tool schema.

This is the fastest way to turn a planning-session artifact into actionable tasks.

### Step 1: The extraction tool schema

```typescript
// project-3/tools.ts
import Anthropic from "@anthropic-ai/sdk";

export const taskExtractionTool: Anthropic.Tool = {
  name: "extract_tasks_from_image",
  description:
    "Extracts actionable tasks from an image of a whiteboard, sticky notes, " +
    "meeting notes, or handwritten TODO list.",
  input_schema: {
    type: "object" as const,
    properties: {
      source_description: {
        type: "string",
        description: "What kind of artifact this is (whiteboard, sticky notes, etc.)",
      },
      tasks: {
        type: "array",
        description: "All actionable tasks identified in the image",
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short task title" },
            description: {
              type: "string",
              description: "Longer description if context is visible",
            },
            priority: {
              type: "string",
              enum: ["low", "medium", "high", "critical"],
              description: "Inferred from visual cues (stars, colors, underlines)",
            },
            due_date: {
              type: "string",
              description: "ISO date if a deadline is visible, otherwise omit",
            },
            assignee: {
              type: "string",
              description: "Name if written next to the task, otherwise omit",
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Tags inferred from visual grouping (column headers, color)",
            },
            notes: {
              type: "string",
              description: "Any supporting context visible near this task",
            },
          },
          required: ["title"],
        },
      },
      confidence: {
        type: "string",
        enum: ["high", "medium", "low"],
        description: "How confident you are in the extraction",
      },
      caveats: {
        type: "string",
        description: "Anything unreadable, ambiguous, or potentially missed",
      },
    },
    required: ["source_description", "tasks", "confidence"],
  },
};
```

### Step 2: Extraction functions

```typescript
// project-3/extract.ts
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "fs";
import { client, MODEL } from "../shared/client";
import { taskExtractionTool } from "./tools";

interface ExtractedTask {
  title: string;
  description?: string;
  priority?: "low" | "medium" | "high" | "critical";
  due_date?: string;
  assignee?: string;
  tags?: string[];
  notes?: string;
}

interface ExtractionResult {
  source_description: string;
  tasks: ExtractedTask[];
  confidence: "high" | "medium" | "low";
  caveats?: string;
}

function extractToolInput(response: Anthropic.Message): ExtractionResult | null {
  const toolBlock = response.content.find(
    (b): b is Anthropic.ToolUseBlock =>
      b.type === "tool_use" && b.name === "extract_tasks_from_image",
  );
  return toolBlock ? (toolBlock.input as ExtractionResult) : null;
}

const ROLE_PROMPT =
  "You are an expert project manager reviewing a meeting artifact. " +
  "Your job is to extract EVERY actionable task visible. For each task, look for:\n" +
  "- Assignees: names written next to or under the task\n" +
  "- Deadlines: dates, days of the week, or urgency words (urgent, ASAP)\n" +
  "- Priority signals: stars, underlines, exclamation marks, red color, ALL CAPS\n" +
  "- Tags: column headers, color groups, or categories\n" +
  "- Context: supporting text or arrows connecting tasks\n\n" +
  "Before extracting, think step by step about what you see: layout, groupings, " +
  "visual hierarchy. Then use the extract_tasks_from_image tool to record every task.\n\n" +
  `Today's date is ${new Date().toISOString().split("T")[0]} — use this to resolve ` +
  "relative dates (like 'Friday' or 'next week') to absolute ISO dates.";

export async function extractFromImage(imagePath: string): Promise<ExtractionResult | null> {
  const imageData = readFileSync(imagePath).toString("base64");
  const ext = imagePath.split(".").pop()?.toLowerCase();
  const mediaType = ext === "png" ? "image/png" : "image/jpeg";

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    tools: [taskExtractionTool],
    tool_choice: { type: "tool", name: "extract_tasks_from_image" },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: mediaType, data: imageData },
          },
          { type: "text", text: ROLE_PROMPT },
        ],
      },
    ],
  });

  return extractToolInput(response);
}

// For learning without an actual image — use a text description
export async function extractFromText(description: string): Promise<ExtractionResult | null> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    tools: [taskExtractionTool],
    tool_choice: { type: "tool", name: "extract_tasks_from_image" },
    messages: [
      {
        role: "user",
        content:
          `${ROLE_PROMPT}\n\nIn this case, you don't have an image — you have this text ` +
          `description of what's on the artifact. Extract tasks from this description: "${description}"`,
      },
    ],
  });

  return extractToolInput(response);
}
```

### Step 3: The batch harness — `main.test.ts`

Like Project 2, Project 3 ships two entry points. The batch harness is the diagnostic — it runs two canned text "artifact descriptions" through the extractor and creates the resulting tasks. It's what you use to verify extraction works without needing a phone or an image on disk.

Don't re-write the task-persistence logic here. Project 1 already has `createTask` and `addNoteToTask` — reuse them, the same way Project 2 reused Project 1's tools. If you later add validation or instrumentation to `createTask`, Project 3's batch import gets it for free.

```typescript
// project-3/main.test.ts
import { db } from "../shared/store";
import type { Task } from "../shared/types";
import { createTask, addNoteToTask } from "../project-1/tasks";
import { extractFromText, extractFromImage } from "./extract";

async function importFromArtifact(description: string) {
  const result = await extractFromText(description);
  if (!result) {
    console.log("Failed to extract tasks");
    return;
  }

  console.log(`\nSource: ${result.source_description}`);
  console.log(`Confidence: ${result.confidence}`);
  if (result.caveats) console.log(`Caveats: ${result.caveats}`);
  console.log(`\nExtracted ${result.tasks.length} tasks:\n`);

  for (const task of result.tasks) {
    const created = await createTask({
      title: task.title,
      description: task.description,
      priority: task.priority,
      due_date: task.due_date,
      assignee: task.assignee,
      tags: task.tags,
    });

    // If there are notes visible on the artifact, attach them as a task note
    if (task.notes) {
      await addNoteToTask({
        task_id: created.id,
        content: task.notes,
        author: "artifact_import",
      });
    }

    console.log(
      `  [${created.id}] ${task.title} ` +
        `${task.assignee ? `→ ${task.assignee}` : ""} ` +
        `${task.due_date ? `(due ${task.due_date})` : ""} ` +
        `[${task.priority ?? "medium"}]`,
    );
  }
}

async function main() {
  // Example 1: Handwritten TODO list on a whiteboard
  await importFromArtifact(
    `A handwritten whiteboard with three columns labeled TO DO, DOING, DONE.
    In TO DO:
    - "Fix login bug (URGENT - Alice)" with a red underline
    - "Update API docs" with "Bob" written next to it
    - "Refactor auth middleware" with "two stars (high priority) by Friday" next to it
    In DOING:
    - "Design new onboarding flow (Carol)"
    In DONE:
    - "Set up CI pipeline"`,
  );

  // Example 2: Sticky notes from a planning session
  await importFromArtifact(
    `A photograph of a corkboard covered in colored sticky notes.
    Yellow sticky notes (backlog):
    - "Search filter on dashboard"
    - "Dark mode toggle"
    Pink sticky notes (this sprint):
    - "Fix memory leak in worker - CRITICAL - Dave"
    - "Migrate to new logging library"
    Green sticky notes (nice to have):
    - "Add keyboard shortcuts"`,
  );

  // Show the resulting tasks in the database
  const all = await db.collection<Task>("tasks").get();
  console.log(`\n=== Total tasks in database: ${all.docs.length} ===`);
}

main();
```

### Step 4: Expose image import as a tool and compose into a unified REPL — `main.ts`

Same pattern Project 2 used: take everything earlier projects built and wire it into one interactive entry point. The difference here is that Project 3 adds a *new capability* (vision-based extraction) that Claude should choose to use when appropriate — so it becomes a tool alongside the Project-1 CRUD tools, and the Project-2 classifier still routes the turn.

**Add an agent-facing tool schema** — the one in Step 1 (`taskExtractionTool`) is an internal schema forced inside `extractFromImage` to guarantee structured output. The agent itself doesn't call it directly. The agent calls this wrapper:

```typescript
// project-3/tools.ts (add alongside taskExtractionTool)
export const importTasksFromImageTool: Anthropic.Tool = {
  name: "import_tasks_from_image",
  description:
    "Extract tasks from a local image file (whiteboard, sticky notes, handwritten TODO list, " +
    "or screenshot of meeting notes) and create each one as a task in the store. Use this when " +
    "the user references a local image path and asks to import, extract, or scan tasks from it.",
  input_schema: {
    type: "object" as const,
    properties: {
      image_path: { type: "string", description: "Local filesystem path to the image (PNG/JPEG, max 5MB)." },
    },
    required: ["image_path"],
  },
};
```

**Resolve the path before extracting.** The user often says "whiteboard.jpg" without a path, or misspells the filename. Rather than making them always pass the full path, treat `./images/` as the convention and fuzzy-match against what's in there:

```typescript
// project-3/extract.ts (resolver helper)
const IMAGES_DIR = "./images";
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp)$/i;
const stemOf = (n: string) => n.toLowerCase().replace(/\.[^.]+$/, "");

function resolveImagePath(raw: string) {
  if (existsSync(raw)) return { ok: true as const, path: raw };
  const basename = raw.split(/[\\/]/).pop() ?? raw;
  const direct = join(IMAGES_DIR, basename);
  if (existsSync(direct)) return { ok: true as const, path: direct };
  if (!existsSync(IMAGES_DIR)) return { ok: false as const, error: "No ./images/ folder" };
  const entries = readdirSync(IMAGES_DIR).filter((f) => IMAGE_EXT_RE.test(f));
  const target = stemOf(basename);
  const matches = entries.filter((e) => {
    const s = stemOf(e);
    return s.includes(target) || target.includes(s);
  });
  if (matches.length === 1) return { ok: true as const, path: join(IMAGES_DIR, matches[0]) };
  return { ok: false as const, error: "Not found", candidates: matches.length ? matches : entries };
}
```

Three levels of forgiveness: exact path → `./images/<basename>` → fuzzy stem match inside `./images/`. If fuzzy gets multiple hits, return `candidates` so the agent can ask the user which one.

**Add the matching handler** — wraps `resolveImagePath` + `extractFromImage` + the Project-1 persistence loop, returns a structured summary the agent can use in its reply:

```typescript
// project-3/extract.ts (add alongside extractFromImage)
export async function importTasksFromImage(input: { image_path: string }) {
  const result = await extractFromImage(input.image_path);
  if (!result) return { error: "Failed to extract tasks from image" };

  const imported: { id: string; title: string; priority: string; assignee?: string; due_date?: string }[] = [];
  for (const task of result.tasks) {
    const created = await createTask({
      title: task.title, description: task.description, priority: task.priority,
      due_date: task.due_date, assignee: task.assignee, tags: task.tags,
    });
    if (task.notes) {
      await addNoteToTask({ task_id: created.id, content: task.notes, author: "artifact_import" });
    }
    imported.push({
      id: created.id, title: task.title,
      priority: task.priority ?? "medium",
      assignee: task.assignee, due_date: task.due_date,
    });
  }

  return {
    source: result.source_description,
    confidence: result.confidence,
    caveats: result.caveats,
    count: imported.length,
    imported,
  };
}
```

**Compose the REPL** — identical shape to Project 2's integrated `main.ts`, but with the image-import tool appended and one extra rule in `BASE_RULES` telling the agent when to reach for it:

```typescript
// project-3/main.ts
import { createInterface } from "readline/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools as taskTools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "../project-2/classifiers";
import { SPECIALIST_PROMPTS } from "../project-2/categories";
import { importTasksFromImage } from "./extract";
import { importTasksFromImageTool } from "./tools";

const tools = [...taskTools, importTasksFromImageTool];

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Always resolve the real ID via get_task
  (by title) or list_tasks before calling update_task, delete_task, or add_note_to_task.
  Only pass IDs returned by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence. Format notes as short skimmable lines with
  hyphen bullets ("- "). Never use markdown headers or bold — they render as literal
  characters.
- If the user references a local image, use import_tasks_from_image with the filename —
  the handler looks in ./images/ and fuzzy-matches close spellings, so you don't need
  to guess a full path.
- If the tool returns \`candidates\` without an \`imported\` list, the name was ambiguous
  or not found — relay the candidates to the user and ask which one they meant.`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
    import_tasks_from_image: importTasksFromImage,
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

function buildSystem(category: string): string {
  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ??
    SPECIALIST_PROMPTS["general chat"];
  return `${specialist}\n\n${BASE_RULES}`;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  console.log("PM Agent — projects 1+2+3 (type 'quit' to exit)\n");

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    const reply = await runTurn(input, history, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

No changes to the tool loop, no new shared modules, no fresh dispatcher pattern — Project 3 just adds one capability to the same agent.

### What to notice

1. `tool_choice: { type: "tool", name: "extract_tasks_from_image" }` forces Claude to call the tool — you get guaranteed JSON structure every time
2. The role prompt ("expert project manager") and specific visual signals ("stars, underlines, color") measurably improve extraction
3. "Think step by step" about visual hierarchy before extracting catches grouping signals (columns, colors)
4. One API call → multiple tasks extracted → multiple documents written. Vision + tool = batch import.
5. Notes from the artifact get attached as a subcollection — the PM context is preserved
6. Two schemas live side by side: the internal `taskExtractionTool` (forces structured output inside the vision sub-call) and the agent-facing `importTasksFromImageTool` (tells the router-driven agent when to reach for this capability). Different audiences, different jobs.
7. `main.ts` composes 1+2+3 cleanly because each layer exports what the next layer needs: Project 1 exports tools + handlers, Project 2 exports the classifier + specialist prompts, Project 3 adds one tool and plugs in.

### Run this right now

Project 3 ships two entry points, just like Project 2.

**1. Batch extraction demo** — `npx ts-node project-3/main.test.ts`

Feeds two canned text descriptions of artifacts (a whiteboard with TO DO / DOING / DONE columns, and a sticky-note corkboard) through the extractor and hands each extracted task off to Project 1's `createTask`. Red-underlined items come back as `critical`, starred items as `high`. Good for verifying extraction works before you have an image.

**2. The unified PM agent** — `npx ts-node project-3/main.ts`

This is Projects 1 + 2 + 3 in one REPL. Project-1 CRUD tools, Project-2 classifier-driven routing, and the new Project-3 image-import tool, all available to the same agent. Try a sequence like:

```
You: What's on my plate for today?
  [routed -> progress query]
You: Add a task to fix the login bug, high priority, due Friday
  [routed -> task creation]
You: Import tasks from ./images/whiteboard.jpg
  [routed -> task creation]
  -> import_tasks_from_image({"image_path":"./images/whiteboard.jpg"})
```

Put any image at the path you mention — a phone photo of a to-do list works. PNG or JPEG, under 5MB.

Check `data/tasks/` after — the documents are really there. If the dashboard is running, they show up under the right project group immediately.

**New vs. Project 2:** Project 2 could route any text request to the right specialist, but everything had to arrive as text — you had to type out tasks one at a time. Now a single image creates multiple tasks at once with priorities, assignees, and due dates pulled from visual cues you never had to type. Same REPL, same router, same specialists — one extra tool.

### Stretch goals

- Try with real photos: snap your desk whiteboard, or screenshot a Trello board
- Add a `review_before_save` mode: print extracted tasks, ask user to approve before writing
- Add `confidence` to each task individually — let user triage low-confidence ones
- Use the Haiku model for this — extraction is a job where Haiku is plenty good and 5x cheaper

---

## Project 4: The PM Memory Bot (Cross-Session Persistence)

**Pattern:** `tool_use/memory_cookbook.ipynb`
**What you learn:** The memory tool, cross-session learning, the distinction between authoritative data and learned understanding
**Time:** 4-5 hours

### The idea

Build an assistant that remembers your team, your project conventions, and your personal preferences across sessions. End a conversation, start a new one — it still knows who Alice is and that your sprints are 2 weeks.

Critical distinction: the `tasks/` collection is your **source of truth** (exact status, dates, assignments). Memory docs are the **agent's learned understanding** (context, patterns, preferences).

### Step 1: Memory tools backed by the document store

```typescript
// project-4/memory.ts
import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";

const memories = db.collection("memories");

export async function memoryRead(input: { key?: string }): Promise<string> {
  if (input.key) {
    const snap = await memories.doc(input.key).get();
    if (snap.exists) return JSON.stringify(snap.data(), null, 2);
    return `No memory: ${input.key}`;
  }
  const all = await memories.get();
  if (all.empty) return "No memories stored yet.";
  return all.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return `- ${d.id}: ${(data.summary as string) ?? JSON.stringify(data).slice(0, 80)}`;
    })
    .join("\n");
}

// The schema says `content` is an object, but models occasionally send a JSON-encoded
// string or a bare array. Spreading a string into a doc produces numeric-keyed garbage
// ("0": "[", "1": "{", ...) because strings are indexable; spreading an array does
// something similar. Coerce defensively so a small model slip doesn't corrupt the doc.
function coerceToObject(
  value: unknown,
  arrayKey = "items",
): Record<string, unknown> {
  let v = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return { value: v };
    }
  }
  if (Array.isArray(v)) return { [arrayKey]: v };
  if (v && typeof v === "object") return v as Record<string, unknown>;
  return { value: v };
}

export async function memoryWrite(input: {
  key: string;
  content: Record<string, unknown> | unknown[] | string;
  summary: string;
}): Promise<string> {
  const arrayKey = input.key === "team_members" ? "members" : "items";
  const content = coerceToObject(input.content, arrayKey);
  await memories.doc(input.key).set({
    ...content,
    summary: input.summary,
    updated_at: new Date().toISOString(),
  });
  return `Saved memory: ${input.key}`;
}

export async function memoryUpdate(input: {
  key: string;
  fields: Record<string, unknown> | unknown[] | string;
}): Promise<string> {
  const snap = await memories.doc(input.key).get();
  if (!snap.exists) return `No memory: ${input.key}`;
  const arrayKey = input.key === "team_members" ? "members" : "items";
  const fields = coerceToObject(input.fields, arrayKey);
  await memories.doc(input.key).update({
    ...fields,
    updated_at: new Date().toISOString(),
  });
  return `Updated memory: ${input.key}`;
}

export async function memoryDelete(input: { key: string }): Promise<string> {
  await memories.doc(input.key).delete();
  return `Deleted memory: ${input.key}`;
}

export const memoryTools: Anthropic.Tool[] = [
  {
    name: "memory_read",
    description:
      "Read a specific memory by key, or list all memories if no key given. " +
      "ALWAYS call this at the start of a conversation to see what you know.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: {
          type: "string",
          description:
            "Memory key (e.g. 'team_members', 'project_conventions'). Omit to list all.",
        },
      },
    },
  },
  {
    name: "memory_write",
    description:
      "Save a new memory document. Use to remember team info, project conventions, " +
      "user preferences, or recurring themes. Do NOT use for task data — " +
      "tasks belong in the tasks collection, not memory.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: {
          type: "string",
          description:
            "Memory key. Conventions: 'team_members', 'project_conventions', 'user_preferences', 'recurring_themes'",
        },
        content: {
          type: "object",
          description:
            "Structured data to remember as a JSON OBJECT (not a stringified object, " +
            "not a bare array). If you need to store a list, wrap it under a field — " +
            "e.g. { members: [...] } for team_members, { themes: [...] } for " +
            "recurring_themes. Do NOT pass JSON-encoded strings; pass the actual object.",
        },
        summary: { type: "string", description: "One-line summary of this memory" },
      },
      required: ["key", "content", "summary"],
    },
  },
  {
    name: "memory_update",
    description: "Merge specific fields into an existing memory document.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: { type: "string" },
        fields: {
          type: "object",
          description:
            "Fields to merge in as a JSON OBJECT (not a stringified object, not a bare " +
            "array). Wrap lists under a field (e.g. { members: [...] }). Do NOT pass " +
            "JSON-encoded strings; pass the actual object.",
        },
      },
      required: ["key", "fields"],
    },
  },
  {
    name: "memory_delete",
    description: "Delete a memory document that's no longer relevant.",
    input_schema: {
      type: "object" as const,
      properties: { key: { type: "string" } },
      required: ["key"],
    },
  },
];
```

### Step 2: The batch demo — `main.test.ts`

Same pattern as Projects 2 and 3: this is the diagnostic harness. It plays three scripted sessions to prove that memory survives between them. `history` resets at the start of each session, but the bot still remembers your team because it reads the memory documents. It's how you verify the memory plumbing works before integrating it into the unified REPL.

```typescript
// project-4/main.test.ts
import Anthropic from "@anthropic-ai/sdk";
import { client, MODEL } from "../shared/client";
import {
  memoryTools,
  memoryRead,
  memoryWrite,
  memoryUpdate,
  memoryDelete,
} from "./memory";

const SYSTEM = `You are a project management assistant with persistent memory across sessions.

IMPORTANT BEHAVIORS:
1. At the START of every conversation, call memory_read() with no key to see what you know
   about this user's team, projects, and preferences.
2. When you learn something durable, save it. Organize memories as:
   - team_members: { name, role, skills, current_focus }[]
   - project_conventions: sprint_length, standup_time, definition_of_done, naming_patterns
   - user_preferences: communication style, report format, tone
   - recurring_themes: observations like "auth work always takes longer than estimated"
3. When the user corrects you ("Bob moved to frontend"), update the relevant memory.
4. DO NOT store task data in memory — tasks live in the tasks collection (use those tools).
   Memory is for CONTEXT and PATTERNS, not source-of-truth data.
5. Reference memories naturally — don't recite them. "Oh right, Alice is on backend" is good;
   "According to my team_members memory..." is not.

Your goal is to build a working understanding of this team so each conversation picks up
where the last one left off.`;

type ToolInput = Record<string, unknown>;

async function dispatchMemoryTool(name: string, input: ToolInput): Promise<string> {
  const handlers: Record<string, (i: ToolInput) => Promise<string>> = {
    memory_read: (i) => memoryRead(i as any),
    memory_write: (i) => memoryWrite(i as any),
    memory_update: (i) => memoryUpdate(i as any),
    memory_delete: (i) => memoryDelete(i as any),
  };
  return handlers[name](input);
}

async function chatWithMemory(
  userMessage: string,
  history: Anthropic.MessageParam[],
): Promise<string> {
  history.push({ role: "user", content: userMessage });

  let response = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: SYSTEM,
    tools: memoryTools,
    messages: history,
  });

  while (response.stop_reason === "tool_use") {
    const toolUse = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    )!;

    console.log(`  [Memory: ${toolUse.name}(${JSON.stringify(toolUse.input)})]`);
    const result = await dispatchMemoryTool(toolUse.name, toolUse.input as ToolInput);

    history.push({ role: "assistant", content: response.content });
    history.push({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: toolUse.id, content: result }],
    });

    response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: SYSTEM,
      tools: memoryTools,
      messages: history,
    });
  }

  const text = response.content.find(
    (b): b is Anthropic.TextBlock => b.type === "text",
  );
  history.push({ role: "assistant", content: response.content });
  return text?.text ?? "";
}

async function runSession(messages: string[]) {
  const history: Anthropic.MessageParam[] = [];
  for (const msg of messages) {
    console.log(`You: ${msg}`);
    const reply = await chatWithMemory(msg, history);
    console.log(`Bot: ${reply}\n`);
  }
  console.log("--- Session ended ---\n");
}

async function main() {
  // Session 1: Introduce the team and conventions
  await runSession([
    "Hey! I'm Alex, the PM for Project Phoenix. Let me introduce the team.",
    "Alice is our backend lead, she owns the auth service and the API gateway.",
    "Bob does frontend, mostly React. He's also our accessibility champion.",
    "Carol is a designer who pairs with Bob on UX. She's currently focused on the onboarding flow.",
    "We run 2-week sprints, standup is at 9:30 daily. Definition of done includes tests + docs.",
    "I prefer reports as short bullet lists, not paragraphs.",
  ]);

  // Session 2: Fresh start — the bot should recall everything
  await runSession([
    "Hi again! Can you remind me what you know about our team?",
    "Who owns the auth work?",
    "What's our sprint length?",
  ]);

  // Session 3: Corrections and updates
  await runSession([
    "Hey — small update: Bob moved to the platform team, he's no longer on frontend.",
    "Also, we're piloting 1-week sprints starting next month.",
    "What do you know about Bob now?",
  ]);
}

main();
```

### Step 3: Compose memory into the unified REPL — `main.ts`

The batch demo proves memory works. Now fold it into the same REPL shape Projects 2 and 3 already established. Project 4 just adds four more tools to the same agent.

```typescript
// project-4/main.ts
import { createInterface } from "readline/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools as taskTools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "../project-2/classifiers";
import { SPECIALIST_PROMPTS } from "../project-2/categories";
import { importTasksFromImage } from "../project-3/extract";
import { importTasksFromImageTool } from "../project-3/tools";
import {
  memoryTools,
  memoryRead,
  memoryWrite,
  memoryUpdate,
  memoryDelete,
} from "./memory";

const tools = [...taskTools, importTasksFromImageTool, ...memoryTools];

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence — what the task is about, not how to do it.
- Format notes as short skimmable lines with hyphen bullets ("- "). Never use markdown
  headers (#) or bold/italic syntax — those render as literal characters.

IMAGES:
- If the user references a local image (photo, screenshot, whiteboard artifact, anything
  ending in .png/.jpg/.jpeg/.gif/.webp), use import_tasks_from_image with that path.
- Images are expected to live in ./images/. Pass just the filename — the handler looks
  it up in ./images/ and fuzzy-matches close spellings. If the tool returns \`candidates\`
  with no \`imported\` list, relay the list to the user and ask which one they meant.

MEMORY (cross-session context):
- On the FIRST turn of each run (when history is empty), call memory_read with no key to
  see what you already know about this user's team, conventions, and preferences.
- When you learn something durable, save it with memory_write. memory_write expects
  content to be a JSON OBJECT — never a bare array, never a JSON-encoded string. Wrap
  lists under a field. Standard keys and shapes:
  * team_members — { members: [{ name, role, skills, current_focus }, ...] }
  * project_conventions — { sprint_length, standup_time, definition_of_done, naming }
  * user_preferences — { communication_style, report_format, tone }
  * recurring_themes — { themes: ["auth work always slips past estimates", ...] }
- When the user corrects you, use memory_update to merge only the changed fields.
- DO NOT store task data in memory. Tasks live in the tasks collection.
- Reference memories naturally. "Oh right, Alice is on backend" reads better than
  "According to my team_members memory, Alice is on backend."`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
    import_tasks_from_image: importTasksFromImage,
    memory_read: memoryRead,
    memory_write: memoryWrite,
    memory_update: memoryUpdate,
    memory_delete: memoryDelete,
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

function buildSystem(category: string): string {
  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ??
    SPECIALIST_PROMPTS["general chat"];
  return `${specialist}\n\n${BASE_RULES}`;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  console.log("PM Agent — projects 1+2+3+4 (type 'quit' to exit)\n");

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    const reply = await runTurn(input, history, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

The interesting design call is where the memory rule lives. Specialist prompts from Project 2 swap per turn to change *voice*; the memory rule is process guidance that applies on every turn, so it goes into `BASE_RULES` alongside the task and image rules. The "read on the first turn" part handles itself naturally — when `history` is empty, the agent follows the rule; on later turns, memory is already in context.

### What to notice

1. Session 2 of the batch demo starts with an empty `history`, but Claude reads memory documents and knows everything
2. Claude autonomously organizes memory into semantic keys (`team_members`, `project_conventions`) — without being told exactly how
3. Corrections trigger `memory_update` (field merge), not `memory_write` (full overwrite) — preserves unrelated fields
4. Check `data/memories/` on disk — the files are human-readable JSON, great for debugging
5. The system prompt explicitly tells Claude NOT to store task data in memory. This is the critical distinction: memory = learned context, tasks/projects/team collections = source of truth
6. When the user says "What do you know about Bob?", Claude reads `team_members`, not `tasks` — because memory is where durable facts about people live
7. `main.ts` now composes 1+2+3+4: Project 1 CRUD, Project 2 classifier, Project 3 image import, Project 4 memory — same REPL, four more tools

### Run this right now

Project 4 ships two entry points, like Projects 2 and 3.

**1. Memory persistence demo** — `npx ts-node project-4/main.test.ts`

Three scripted sessions prove memory crosses conversation boundaries. Watch the `[Memory: memory_read(...)]` lines at the top of sessions 2 and 3 — the bot reads memory before answering, then greets you by name and recalls details you only mentioned once.

Open `data/memories/` after — `team_members.json`, `project_conventions.json`, `user_preferences.json` are human-readable. Edit one by hand, re-run, and the bot sees the edit.

**2. The unified PM agent** — `npx ts-node project-4/main.ts`

Projects 1 + 2 + 3 + 4 in one REPL. Same classifier-driven routing, same task and image tools, plus memory. Try a sequence like:

```
You: I'm Alex, PM for Project Phoenix. Alice does backend, Bob does frontend.
  [routed -> general chat]
  -> memory_read()
  -> memory_write({"key":"team_members",...})
You: Add a high-priority task to fix the auth bug
  [routed -> task creation]
  -> create_task({"title":"Fix the auth bug","priority":"high"})
You: Who owns auth right now?
  [routed -> progress query]
Bot: Alice owns the auth work.
```

Quit, re-run, and the second session still knows Alice owns auth — because memory survived.

**New vs. Project 3:** Projects 1–3 started from zero every run. Tell the bot your team on Monday, come back Tuesday — it knew nothing. Now it has continuity: team, conventions, preferences, and your corrections persist across runs. The `tasks` collection is still the source of truth for *what* needs doing; memory is the source of truth for *context about how you work*.

### Stretch goals

- Add timestamps to every learned fact and have Claude reference them ("You told me this last week")
- Implement `memory_search` to find memories by field value ("who owns auth?")
- Create a `session_log` memory that records key decisions per session
- Pre-fetch memory summary at REPL startup and inject it into `BASE_RULES` so the bot doesn't need to burn a tool call on the first turn

---

## Project 5: The Sprint Planner (Orchestrator + Sub-agents)

**Patterns:** `patterns/agents/orchestrator_workers.ipynb` + `patterns/agents/basic_workflows.ipynb`
**What you learn:** Multi-agent delegation, parallel execution with Promise.all, result synthesis
**Time:** 5-6 hours

### The idea

Sprint planning is hard because it's three jobs at once: figuring out who has capacity, deciding what's urgent, and understanding what depends on what. Build an assistant where a main orchestrator breaks the planning question into three briefs, runs three specialists in parallel, and synthesizes a unified sprint plan.

### Step 1: Helper and specialists

```typescript
// project-5/agents.ts
import { client, MODEL } from "../shared/client";

export async function llmCall(prompt: string, system = ""): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system,
    messages: [{ role: "user", content: prompt }],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text : "";
}

export const SPECIALISTS: Record<string, { system: string }> = {
  capacity_planner: {
    system: `You are a capacity planning specialist. Given team and task data:
1. Compute current assignments per person (count + estimated hours)
2. Identify who has bandwidth and who's overloaded
3. Flag single-points-of-failure (work only one person can do)
4. Recommend capacity-based reassignments
Be numeric. Use the team's stated capacity_hours_per_week.`,
  },
  priority_analyst: {
    system: `You are a priority analyst. Given the backlog:
1. Rank tasks by urgency (deadline pressure) and importance (business impact)
2. Identify the critical path — tasks that block others or the release
3. Flag anything overdue or at risk
4. Recommend the top 5-10 tasks that MUST make this sprint
Be decisive. Don't list everything — rank and cut.`,
  },
  dependency_resolver: {
    system: `You are a dependency resolver. Given the backlog:
1. Identify explicit dependencies (task X blocks task Y)
2. Surface implicit dependencies (same area, same person)
3. Recommend an ordering that minimizes rework and waiting
4. Flag any circular or ambiguous dependencies
Be specific about which task depends on which.`,
  },
};
```

### Step 2: Expose the orchestrator as a tool — `planner.ts`

The core of Project 5 is a three-phase orchestrator: write briefs, delegate in parallel, synthesize. To fit into the same REPL as Projects 1–4, extract that flow into a standalone function with a tool schema wrapper. The batch demo calls the function directly; the REPL exposes it as `plan_sprint` and lets the agent invoke it when a user asks for a sprint plan.

```typescript
// project-5/planner.ts
import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import type { Task, TeamMember } from "../shared/types";
import { llmCall, SPECIALISTS } from "./agents";

function parseTasks(text: string): Array<{ specialist: string; brief: string }> {
  const tasks: Array<{ specialist: string; brief: string }> = [];
  const taskBlocks = text.match(/<task>[\s\S]*?<\/task>/g) ?? [];
  for (const block of taskBlocks) {
    const specialist = block.match(/<specialist>(.*?)<\/specialist>/)?.[1]?.trim();
    const brief = block.match(/<brief>([\s\S]*?)<\/brief>/)?.[1]?.trim();
    if (specialist && brief) tasks.push({ specialist, brief });
  }
  return tasks;
}

async function loadContext(): Promise<string> {
  const tasksSnap = await db.collection<Task>("tasks").get();
  const teamSnap = await db.collection<TeamMember>("team").get();

  const tasks = tasksSnap.docs.map((d) => ({ id: d.id, ...d.data()! }));
  const team = teamSnap.docs.map((d) => ({ id: d.id, ...d.data()! }));

  return `Team:\n${JSON.stringify(team, null, 2)}\n\nBacklog:\n${JSON.stringify(tasks, null, 2)}`;
}

export async function planSprint(
  input: { request: string },
  opts: { onPhase?: (phase: string, detail?: string) => void } = {},
) {
  const { onPhase } = opts;
  const context = await loadContext();

  // Phase 1: orchestrator analyzes the request and writes specialist briefs
  onPhase?.("orchestrator");
  const orchestratorResponse = await llmCall(`
You are a sprint planning orchestrator. Analyze the user's request and write specific
briefs for the specialists you'll consult.

User request: ${input.request}

Context: ${context}

Available specialists: capacity_planner, priority_analyst, dependency_resolver.

<analysis>Your understanding of what the user needs for this sprint plan</analysis>
<tasks>
<task>
<specialist>name</specialist>
<brief>Specific instructions for this specialist. Reference specific tasks/people by name.</brief>
</task>
</tasks>

Always include all three specialists unless the request is very narrow.`);

  const analysis =
    orchestratorResponse.match(/<analysis>([\s\S]*?)<\/analysis>/)?.[1]?.trim() ?? "";
  const briefs = parseTasks(orchestratorResponse);
  const specialists_consulted = briefs.map((b) => b.specialist);
  onPhase?.("delegating", specialists_consulted.join(", "));

  // Phase 2: specialists work in PARALLEL (Promise.all)
  const reports = await Promise.all(
    briefs.map(async (brief) => {
      const spec = SPECIALISTS[brief.specialist];
      if (!spec) return { specialist: brief.specialist, report: "Unknown specialist" };
      const report = await llmCall(
        `Context: ${context}\n\nYour brief: ${brief.brief}\n\nProvide your analysis.`,
        spec.system,
      );
      onPhase?.("specialist_done", `${brief.specialist} (${report.length} chars)`);
      return { specialist: brief.specialist, report };
    }),
  );

  // Phase 3: synthesize specialist reports into a final plan
  onPhase?.("synthesizing");
  const reportsText = reports
    .map((r) => `=== ${r.specialist.toUpperCase()} ===\n${r.report}`)
    .join("\n\n");

  const plan = await llmCall(`
You are synthesizing specialist reports into a final sprint plan.

Original request: ${input.request}

${reportsText}

Produce:
1. A recommended sprint backlog (specific tasks + assignees)
2. Ordering (what to start first based on dependencies)
3. Capacity notes (anyone overloaded, any slack)
4. Risks or open questions

Be specific — use actual task titles and team member names from the reports.
Format as a short, scannable plan the user can accept or push back on.`);

  return { analysis, specialists_consulted, plan };
}

export const planSprintTool: Anthropic.Tool = {
  name: "plan_sprint",
  description:
    "Produce a sprint plan by delegating to three specialists (capacity, priority, " +
    "dependencies) in parallel and synthesizing their reports. Use this when the user asks " +
    "to plan a sprint, allocate work for the next cycle, or decide what goes into a sprint. " +
    "The tool reads the team and backlog from the store itself — do NOT paste task or team " +
    "data into the request. Keep `request` concise: the user's ask plus any explicit " +
    "constraints (duration, focus area, deadlines).",
  input_schema: {
    type: "object" as const,
    properties: {
      request: {
        type: "string",
        description:
          "The user's sprint request in natural language, preserving constraints like " +
          "sprint length, focus area, and deadlines.",
      },
    },
    required: ["request"],
  },
};
```

Two design calls worth calling out:

- `planSprint` takes a structured input object (`{ request }`) instead of a bare string. That matches how every other tool handler in the project looks — the dispatcher can hand the raw `input` object straight through without unpacking.
- `onPhase` is an optional callback for progress events. The batch demo subscribes to it to reproduce the original three-phase log; the REPL leaves it off because the agent's tool-use line already makes the tool call visible.

### Step 3: The batch demo — `main.test.ts`

Same seeding and direct invocation as before, now calling into `planner.ts` and subscribing to phase events to print the phase-by-phase log.

```typescript
// project-5/main.test.ts
import { db } from "../shared/store";
import type { Task, TeamMember } from "../shared/types";
import { planSprint } from "./planner";

async function main() {
  // Seed team
  await db.collection<TeamMember>("team").doc("alice").set({
    name: "Alice",
    role: "Backend Lead",
    email: "alice@example.com",
    capacity_hours_per_week: 35,
  });
  await db.collection<TeamMember>("team").doc("bob").set({
    name: "Bob",
    role: "Frontend Engineer",
    email: "bob@example.com",
    capacity_hours_per_week: 40,
  });
  await db.collection<TeamMember>("team").doc("carol").set({
    name: "Carol",
    role: "Designer",
    email: "carol@example.com",
    capacity_hours_per_week: 30,
  });

  // Seed backlog
  const now = new Date().toISOString();
  const seedTasks: Array<Partial<Task> & { title: string }> = [
    {
      title: "Implement OAuth callback handler",
      priority: "critical",
      due_date: "2026-04-24",
      assignee: "alice",
      estimated_hours: 12,
      tags: ["auth", "backend"],
      status: "todo",
    },
    {
      title: "Login page redesign",
      priority: "high",
      due_date: "2026-04-30",
      assignee: "bob",
      estimated_hours: 8,
      tags: ["auth", "frontend"],
      status: "todo",
    },
    {
      title: "OAuth UX flows (mockups)",
      priority: "high",
      due_date: "2026-04-22",
      assignee: "carol",
      estimated_hours: 10,
      tags: ["auth", "design"],
      status: "in_progress",
    },
    {
      title: "Session middleware refactor",
      priority: "high",
      assignee: "alice",
      estimated_hours: 16,
      tags: ["auth", "backend"],
      status: "todo",
    },
    {
      title: "Accessibility audit of dashboard",
      priority: "medium",
      assignee: "bob",
      estimated_hours: 12,
      tags: ["a11y"],
      status: "todo",
    },
    {
      title: "Dark mode theme",
      priority: "low",
      estimated_hours: 14,
      tags: ["frontend"],
      status: "todo",
    },
  ];
  for (const t of seedTasks) {
    await db.collection<Task>("tasks").add({
      ...t,
      status: t.status ?? "todo",
      priority: t.priority ?? "medium",
      created_at: now,
      updated_at: now,
    } as Task);
  }

  const { analysis, plan } = await planSprint(
    {
      request:
        "Plan a 2-week sprint starting next Monday, focus on finishing the auth work so we can ship.",
    },
    {
      onPhase: (phase, detail) => {
        switch (phase) {
          case "orchestrator":
            console.log("Phase 1: Orchestrator analyzing request...\n");
            break;
          case "delegating":
            console.log(`Delegating to: ${detail}\n`);
            console.log("Phase 2: Specialists working in parallel...\n");
            break;
          case "specialist_done":
            console.log(`  [${detail}]`);
            break;
          case "synthesizing":
            console.log("\nPhase 3: Synthesizing final sprint plan...\n");
            break;
        }
      },
    },
  );

  if (analysis) console.log(`Analysis: ${analysis}\n`);
  console.log("=".repeat(60));
  console.log("FINAL SPRINT PLAN");
  console.log("=".repeat(60));
  console.log(plan);
}

main();
```

### Step 4: Compose sprint planning into the unified REPL — `main.ts`

The batch demo proves the orchestrator works. Now fold it into the same REPL shape Projects 2, 3, and 4 already established. Project 5 just adds one more tool — `plan_sprint` — to the same agent. Everything underneath (tasks, images, memory) comes along because `main.ts` imports directly from the earlier projects.

```typescript
// project-5/main.ts
import { createInterface } from "readline/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools as taskTools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "../project-2/classifiers";
import { SPECIALIST_PROMPTS } from "../project-2/categories";
import { importTasksFromImage } from "../project-3/extract";
import { importTasksFromImageTool } from "../project-3/tools";
import {
  memoryTools,
  memoryRead,
  memoryWrite,
  memoryUpdate,
  memoryDelete,
} from "../project-4/memory";
import { planSprint, planSprintTool } from "./planner";

const tools = [
  ...taskTools,
  importTasksFromImageTool,
  ...memoryTools,
  planSprintTool,
];

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence — what the task is about, not how to do it.
- Format notes as short skimmable lines with hyphen bullets ("- "). Never use markdown
  headers (#) or bold/italic syntax — those render as literal characters.

IMAGES:
- If the user references a local image (photo, screenshot, whiteboard artifact, anything
  ending in .png/.jpg/.jpeg/.gif/.webp), use import_tasks_from_image with that path.
- Images are expected to live in ./images/. Pass just the filename — the handler looks
  it up in ./images/ and fuzzy-matches close spellings. If the tool returns \`candidates\`
  with no \`imported\` list, relay the list to the user and ask which one they meant.

MEMORY (cross-session context):
- On the FIRST turn of each run (when history is empty), call memory_read with no key to
  see what you already know about this user's team, conventions, and preferences.
- When you learn something durable, save it with memory_write. memory_write expects
  content to be a JSON OBJECT — never a bare array, never a JSON-encoded string. Wrap
  lists under a field. Standard keys and shapes:
  * team_members — { members: [{ name, role, skills, current_focus }, ...] }
  * project_conventions — { sprint_length, standup_time, definition_of_done, naming }
  * user_preferences — { communication_style, report_format, tone }
  * recurring_themes — { themes: ["auth work always slips past estimates", ...] }
- When the user corrects you, use memory_update to merge only the changed fields.
- DO NOT store task data in memory. Tasks live in the tasks collection.
- Reference memories naturally.

SPRINT PLANNING:
- When the user asks to plan a sprint, allocate work for the next cycle, or decide what
  goes into a sprint, call plan_sprint with a concise natural-language request.
- plan_sprint reads the team and backlog from the store itself — do NOT paste task or
  team data into the request, and do NOT call list_tasks first just to feed it in.
- The tool delegates to three specialists in parallel (capacity, priority, dependencies)
  and returns a synthesized plan. Expect it to take longer than a normal tool call.
- Preserve the synthesized plan in your reply rather than re-summarizing — the user
  wants the specialists' ordering, capacity notes, and risks, not a paraphrase.`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
    import_tasks_from_image: importTasksFromImage,
    memory_read: memoryRead,
    memory_write: memoryWrite,
    memory_update: memoryUpdate,
    memory_delete: memoryDelete,
    plan_sprint: (i: any) =>
      planSprint(i, {
        onPhase: (phase, detail) => {
          const label = detail ? `${phase}: ${detail}` : phase;
          console.log(`     [plan_sprint] ${label}`);
        },
      }),
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

function buildSystem(category: string): string {
  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ??
    SPECIALIST_PROMPTS["general chat"];
  return `${specialist}\n\n${BASE_RULES}`;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  console.log("PM Agent — projects 1+2+3+4+5 (type 'quit' to exit)\n");

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    const reply = await runTurn(input, history, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

The interesting design call is that `plan_sprint` doesn't take team or backlog data as arguments. The orchestrator reads them directly from the same store every other tool writes to. That means sprint planning composes naturally with every earlier project: add a task with `create_task`, scan a whiteboard with `import_tasks_from_image`, remember a team member via `memory_write` — all of it feeds the next sprint plan automatically, without the REPL having to pass anything through.

### What to notice

1. The orchestrator doesn't do the work — it analyzes the request and writes targeted briefs
2. `Promise.all` runs three specialists in parallel (3x faster than sequential)
3. The synthesis step integrates insights and resolves conflicts (e.g. capacity wants to move a task, priority says no — synthesis resolves)
4. All three specialists read the same context (team + backlog as JSON), but each has a specific lens
5. Context is loaded from Firestore — swap the mock data for a real system and nothing else changes
6. Briefs are specific: "Should Alice take both the OAuth handler AND the session middleware?" — the orchestrator writes questions, not generic prompts
7. Exposing the orchestrator as a single `plan_sprint` tool keeps the agent's tool surface small: the outer REPL sees one button, and behind it four LLM calls fire (one orchestrator + three specialists + one synthesizer) across two layers of concurrency
8. `main.ts` now composes 1+2+3+4+5: Project 1 CRUD, Project 2 classifier, Project 3 image import, Project 4 memory, Project 5 sprint planning — same REPL, one more tool

### Run this right now

Project 5 ships two entry points, like Projects 2, 3, and 4.

**1. Batch sprint-planning demo** — `npx ts-node project-5/main.test.ts`

Seeds a team (Alice, Bob, Carol) and six tasks, then asks "Plan a 2-week sprint focused on finishing the auth work." Watch the phase-by-phase log:

```
Phase 1: Orchestrator analyzing request...
Delegating to: capacity_planner, priority_analyst, dependency_resolver

Phase 2: Specialists working in parallel...
  [capacity_planner (842 chars)]
  [priority_analyst (756 chars)]
  [dependency_resolver (891 chars)]

Phase 3: Synthesizing final sprint plan...
```

Specialists finish at roughly the same time (parallel, not sequential). The final plan names specific tasks, specific assignees, and explains the ordering.

**2. The unified PM agent** — `npx ts-node project-5/main.ts`

Projects 1 + 2 + 3 + 4 + 5 in one REPL. Everything you had in Project 4, plus the sprint planner behind a tool. Try a sequence like:

```
You: I'm Alex, PM for Project Phoenix. Alice does backend, Bob does frontend.
  [routed -> general chat]
  -> memory_write({"key":"team_members",...})
You: Add a critical-priority task to implement the OAuth callback
  [routed -> task creation]
  -> create_task({"title":"Implement OAuth callback","priority":"critical"})
You: Plan a 2-week sprint focused on auth
  [routed -> planning]
  -> plan_sprint({"request":"Plan a 2-week sprint focused on auth"})
     [plan_sprint] orchestrator
     [plan_sprint] delegating: capacity_planner, priority_analyst, dependency_resolver
     [plan_sprint] specialist_done: priority_analyst (612 chars)
     [plan_sprint] specialist_done: capacity_planner (847 chars)
     [plan_sprint] specialist_done: dependency_resolver (893 chars)
     [plan_sprint] synthesizing
Bot: Here's the plan...
```

Turn 1 persists team context via memory. Turn 2 adds work to the backlog. Turn 3 delegates to three specialists in parallel against exactly that team and backlog — no extra prompting needed. Quit, re-run tomorrow, and the sprint plan still draws on the same team because memory carried it across.

The `[plan_sprint] …` lines come from the `onPhase` callback the dispatcher passes through. Without them the REPL would look frozen for ~30–60s — `plan_sprint` fires five Sonnet calls (orchestrator → 3 parallel specialists → synthesizer) and none of them surface through the outer tool-use line. Surfacing phases is the easy fix, and it's why `planSprint` took `onPhase` as an option in the first place: the batch demo uses it to reproduce the three-phase log, the REPL uses it for a live heartbeat.

**New vs. Project 4:** Projects 1–4 were one-Claude-call-at-a-time. Even the router in Project 2 was a single call deciding which specialist to invoke. Now a single user request fans out to multiple Claude calls running concurrently, each with a different system prompt and focus, then gets synthesized. That's real delegation — not one agent picking a tool, but one agent coordinating several agents — and it slots cleanly behind a single tool so the outer REPL doesn't know or care that the tool expanded into four parallel LLM calls under the hood.

### Stretch goals

- Save the output as a `sprints/{id}` document with the proposed allocation
- Combine with Project 4's memory: read sprint length and team conventions from memory
- Add a 4th specialist: risk analyst (looks for anything that could derail the sprint)
- Have the orchestrator ask a follow-up if the request is ambiguous before delegating

---

## Project 6: The Roadmap Generator (Extended Thinking + Evaluator)

**Patterns:** `extended_thinking/extended_thinking.ipynb` + `patterns/agents/evaluator_optimizer.ipynb`
**What you learn:** Extended thinking for complex reasoning, evaluator-optimizer loop, quality gates
**Time:** 4-5 hours

### The idea

Building a good multi-week project plan requires careful reasoning: phases, milestones, dependencies, buffer time, testing coverage. Use extended thinking to give Claude space to reason, then pass the plan through an evaluator. If the evaluator finds issues, the generator revises. Loop until it passes.

### Step 1: The generator with extended thinking

```typescript
// project-6/generator.ts
import { client, MODEL } from "../shared/client";

interface GenerationResult {
  thinking: string;
  plan: string;
}

export async function generateRoadmap(
  brief: string,
  feedback = "",
): Promise<GenerationResult> {
  let prompt = `Project brief:\n${brief}`;
  if (feedback) {
    prompt += `\n\nPrevious attempt feedback:\n${feedback}\n\nPlease address every point in your revised plan.`;
  }

  prompt += `

Design a multi-week project plan. Output in this format:

<plan>
<overview>
Summary of approach: why this phasing, what the critical path is, key risks.
</overview>

<phase number="1" name="Foundation" weeks="1-2">
  <goal>What this phase accomplishes</goal>
  <milestones>
    <milestone week="2">Acceptance criteria for this milestone</milestone>
  </milestones>
  <tasks>
    <task title="..." assignee="..." estimated_hours="..." depends_on="..."/>
  </tasks>
</phase>

<phase number="2" name="..." weeks="3-4">
  ...
</phase>

<critical_path>
The sequence of tasks that determines total project duration.
</critical_path>

<risks>
Specific risks with proposed mitigations.
</risks>
</plan>`;

  // Streaming is required for requests whose worst-case runtime could exceed 10 minutes.
  // With max_tokens: 32000 and extended thinking enabled, non-streaming calls fail fast
  // at the SDK layer. finalMessage() collects the stream and returns the same Message
  // shape we'd get from a non-streaming call, so downstream code doesn't change.
  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    thinking: {
      type: "enabled",
      budget_tokens: 8000,
    },
    messages: [{ role: "user", content: prompt }],
  });
  const response = await stream.finalMessage();

  let thinking = "";
  let plan = "";
  for (const block of response.content) {
    if (block.type === "thinking") thinking = block.thinking;
    else if (block.type === "text") plan = block.text;
  }

  return { thinking, plan };
}
```

### Step 2: The evaluator

```typescript
// project-6/evaluator.ts
import { client, MODEL } from "../shared/client";

export interface EvalResult {
  passed: boolean;
  feedback: string;
  criteria: Record<string, { score: "PASS" | "FAIL"; detail: string }>;
}

// Local structural check — the LLM is unreliable at noticing the plan was truncated
// mid-output, but a regex over the raw text catches that instantly. If the plan isn't
// closed or sections are missing, we fail fast and feed the generator a specific repair
// instruction instead of letting a good-looking-but-incomplete plan slip through.
function checkCompleteness(plan: string): { score: "PASS" | "FAIL"; detail: string } {
  const issues: string[] = [];
  if (!/<plan\b/i.test(plan)) issues.push("missing opening <plan>");
  if (!/<\/plan>\s*$/i.test(plan.trim())) issues.push("missing closing </plan> (plan may be truncated mid-output)");
  if (!/<overview>[\s\S]*?<\/overview>/i.test(plan)) issues.push("missing <overview>");
  const phaseOpens = (plan.match(/<phase\b/gi) ?? []).length;
  const phaseCloses = (plan.match(/<\/phase>/gi) ?? []).length;
  if (phaseOpens === 0) issues.push("no <phase> elements found");
  if (phaseOpens !== phaseCloses) issues.push(`phase tags unbalanced: ${phaseOpens} opens vs ${phaseCloses} closes`);
  if (!/<critical_path>[\s\S]*?<\/critical_path>/i.test(plan)) issues.push("missing <critical_path>");
  if (!/<risks>[\s\S]*?<\/risks>/i.test(plan)) issues.push("missing <risks>");
  if (issues.length === 0) {
    return { score: "PASS", detail: `${phaseOpens} phases, all required sections present and closed` };
  }
  return { score: "FAIL", detail: issues.join("; ") };
}

export async function evaluateRoadmap(plan: string, brief: string): Promise<EvalResult> {
  const completeness = checkCompleteness(plan);

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `You are a senior PM reviewing a project plan. Be rigorous.

Brief: ${brief}

Plan: ${plan}

Evaluate each criterion:

1. DEPENDENCY_VALIDITY: No task starts before its prerequisites; no circular deps
2. TIME_REALISM: No person has >40h/week of work; estimates are plausible
3. BUFFER: At least 15% slack overall for unknowns (extra time in a later phase counts)
4. TESTING_COVERAGE: QA/testing time appears before every release milestone
5. BALANCE: No single person owns too many critical-path tasks
6. ACCEPTANCE_CRITERIA: Each milestone has concrete, testable acceptance criteria

<evaluation>
<criterion name="dependency_validity" score="PASS|FAIL">Explanation</criterion>
<criterion name="time_realism" score="PASS|FAIL">Explanation</criterion>
<criterion name="buffer" score="PASS|FAIL">Explanation</criterion>
<criterion name="testing_coverage" score="PASS|FAIL">Explanation</criterion>
<criterion name="balance" score="PASS|FAIL">Explanation</criterion>
<criterion name="acceptance_criteria" score="PASS|FAIL">Explanation</criterion>
<overall score="PASS|FAIL">Summary + specific improvement suggestions if FAIL</overall>
</evaluation>`,
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";
  const overallMatch = text.match(/<overall score="(PASS|FAIL)">([\s\S]*?)<\/overall>/);
  const llmPassed = overallMatch?.[1] === "PASS";
  const llmFeedback = overallMatch?.[2]?.trim() ?? text;

  const criteria: EvalResult["criteria"] = {
    completeness,
  };
  const matches = [
    ...text.matchAll(
      /<criterion name="(\w+)" score="(PASS|FAIL)">([\s\S]*?)<\/criterion>/g,
    ),
  ];
  for (const m of matches) {
    criteria[m[1]] = { score: m[2] as "PASS" | "FAIL", detail: m[3].trim() };
  }

  const passed = llmPassed && completeness.score === "PASS";
  const feedback =
    completeness.score === "FAIL"
      ? `STRUCTURAL COMPLETENESS FAILED: ${completeness.detail}. Re-emit the entire plan with every required section closed. ${llmFeedback}`
      : llmFeedback;

  return { passed, feedback, criteria };
}
```

### Step 3: Expose the optimization loop as a tool — `roadmap.ts`

The core of Project 6 is the generator-evaluator loop: generate, evaluate, revise, stop when it passes or max iterations hits. To fit into the same REPL as Projects 1–5, extract that loop into a standalone function with a tool schema wrapper. The batch demo calls the function directly; the REPL exposes it as `generate_roadmap` and lets the agent invoke it when a user asks for a multi-week project plan.

```typescript
// project-6/roadmap.ts
import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import type { Project } from "../shared/types";
import { generateRoadmap } from "./generator";
import { evaluateRoadmap, type EvalResult } from "./evaluator";

export async function createRoadmap(
  input: { brief: string; max_iterations?: number },
  opts: { onPhase?: (phase: string, detail?: string) => void } = {},
) {
  const maxIterations = input.max_iterations ?? 3;
  const { onPhase } = opts;

  let feedback = "";
  let plan = "";
  let thinking = "";
  let evaluation: EvalResult | undefined;
  let attempts = 0;

  for (let attempt = 1; attempt <= maxIterations; attempt++) {
    attempts = attempt;
    onPhase?.("attempt_start", `${attempt}/${maxIterations}`);

    const result = await generateRoadmap(input.brief, feedback);
    thinking = result.thinking;
    plan = result.plan;
    onPhase?.(
      "generated",
      `${thinking.length} chars thinking, ${plan.length} chars plan`,
    );

    evaluation = await evaluateRoadmap(plan, input.brief);
    const pass = Object.values(evaluation.criteria).filter(
      (c) => c.score === "PASS",
    ).length;
    const total = Object.keys(evaluation.criteria).length;
    onPhase?.(
      "evaluated",
      `${pass}/${total} criteria passed, overall ${evaluation.passed ? "PASS" : "FAIL"}`,
    );

    if (evaluation.passed) break;
    feedback = evaluation.feedback;
  }

  onPhase?.("saving");
  const projectRef = await db.collection<Project>("projects").add({
    name: input.brief.split("\n")[0].slice(0, 50),
    description: input.brief,
    owner: "user",
    start_date: new Date().toISOString().split("T")[0],
    status: "planning",
  });
  await db.collection(`projects/${projectRef.id}/notes`).add({
    content: plan,
    author: "roadmap_generator",
    created_at: new Date().toISOString(),
  });
  onPhase?.("saved", projectRef.id);

  return {
    project_id: projectRef.id,
    plan,
    thinking_preview:
      thinking.slice(0, 2000) + (thinking.length > 2000 ? "..." : ""),
    attempts,
    passed: evaluation?.passed ?? false,
    evaluation_summary: evaluation
      ? Object.fromEntries(
          Object.entries(evaluation.criteria).map(([k, v]) => [k, v.score]),
        )
      : {},
  };
}

export const generateRoadmapTool: Anthropic.Tool = {
  name: "generate_roadmap",
  description:
    "Produce a multi-week project roadmap for a new initiative. Uses extended thinking " +
    "to reason through phasing, dependencies, and risks, then runs the draft through a " +
    "rigorous evaluator and revises until it passes quality checks (or hits " +
    "max_iterations). Saves the roadmap as a projects/{id} document with the full plan " +
    "attached as a note. Use this when the user asks for a project plan, multi-week " +
    "roadmap, launch plan, or MVP schedule — NOT for a 1–2 week sprint (use plan_sprint " +
    "for that). Takes a natural-language brief as input; does not read the existing " +
    "backlog.",
  input_schema: {
    type: "object" as const,
    properties: {
      brief: {
        type: "string",
        description:
          "The project brief: scope, team, constraints, launch target. Keep it dense — " +
          "every fact informs a planning decision. Multi-line is fine.",
      },
      max_iterations: {
        type: "number",
        description:
          "Maximum revision attempts before returning (default 3). The loop stops early " +
          "if a revision passes all criteria.",
      },
    },
    required: ["brief"],
  },
};
```

Three design calls worth naming:

- `createRoadmap` takes a structured input (`{ brief, max_iterations? }`) so the dispatcher can forward the agent's tool input unchanged — same shape as every other tool handler.
- `onPhase` fires at every interesting boundary: `attempt_start`, `generated`, `evaluated`, `saving`, `saved`. The batch demo prints all of them; the REPL prints them as a live heartbeat so the user doesn't stare at a dead prompt while 3+ extended-thinking calls run.
- The tool returns `thinking_preview` (first 2000 chars) rather than the full thinking. Full thinking can be 5–10k chars and goes back into the model's next turn as tool-result content — the preview keeps context usage sane while still letting the agent reference Claude's reasoning if the user asks.

### Step 4: The batch demo — `main.test.ts`

Same brief and direct invocation as before, now calling into `roadmap.ts` and subscribing to phase events to reproduce the attempt-by-attempt log.

```typescript
// project-6/main.test.ts
import { createRoadmap } from "./roadmap";

async function main() {
  const brief = `
Build a mobile app MVP in 8 weeks.
Team: 3 engineers (1 backend, 1 iOS, 1 Android), 1 designer, 1 QA.
Scope:
- User auth (email/password + Google SSO)
- Profile CRUD
- One flagship feature: real-time group chat
Constraints:
- Launch target: 2026-06-15
- Engineers available 35h/week, designer 30h/week, QA 40h/week
- Must ship to App Store and Play Store simultaneously
  `.trim();

  console.log("=".repeat(50));
  console.log("GENERATING ROADMAP");
  console.log("=".repeat(50));

  const result = await createRoadmap(
    { brief },
    {
      onPhase: (phase, detail) => {
        switch (phase) {
          case "attempt_start":
            console.log(`\n--- Attempt ${detail} ---`);
            break;
          case "generated":
            console.log(detail);
            break;
          case "evaluated":
            console.log(`Evaluation: ${detail}`);
            break;
          case "saving":
            console.log("\nSaving roadmap...");
            break;
          case "saved":
            console.log(`Saved project: ${detail}`);
            break;
        }
      },
    },
  );

  console.log(
    `\nPlan ${result.passed ? "PASSED" : "FAILED"} after ${result.attempts} attempt(s).`,
  );
  console.log("\n" + "=".repeat(50));
  console.log("FINAL ROADMAP");
  console.log("=".repeat(50));
  console.log(result.plan);

  console.log("\n" + "=".repeat(50));
  console.log("CLAUDE'S REASONING (preview)");
  console.log("=".repeat(50));
  console.log(result.thinking_preview);
}

main();
```

### Step 5: Compose roadmap generation into the unified REPL — `main.ts`

The batch demo proves the evaluator-optimizer loop works. Now fold it into the same REPL shape Projects 2–5 already established. Project 6 just adds one more tool — `generate_roadmap` — to the same agent, alongside everything composed so far.

```typescript
// project-6/main.ts
import { createInterface } from "readline/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools as taskTools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "../project-2/classifiers";
import { SPECIALIST_PROMPTS } from "../project-2/categories";
import { importTasksFromImage } from "../project-3/extract";
import { importTasksFromImageTool } from "../project-3/tools";
import {
  memoryTools,
  memoryRead,
  memoryWrite,
  memoryUpdate,
  memoryDelete,
} from "../project-4/memory";
import { planSprint, planSprintTool } from "../project-5/planner";
import { createRoadmap, generateRoadmapTool } from "./roadmap";

const tools = [
  ...taskTools,
  importTasksFromImageTool,
  ...memoryTools,
  planSprintTool,
  generateRoadmapTool,
];

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence — what the task is about, not how to do it.
- Format notes as short skimmable lines with hyphen bullets ("- "). Never use markdown
  headers (#) or bold/italic syntax — those render as literal characters.

IMAGES:
- If the user references a local image (photo, screenshot, whiteboard artifact, anything
  ending in .png/.jpg/.jpeg/.gif/.webp), use import_tasks_from_image with that path.
- Images are expected to live in ./images/. Pass just the filename — the handler looks
  it up in ./images/ and fuzzy-matches close spellings. If the tool returns \`candidates\`
  with no \`imported\` list, relay the list to the user and ask which one they meant.

MEMORY (cross-session context):
- On the FIRST turn of each run (when history is empty), call memory_read with no key to
  see what you already know about this user's team, conventions, and preferences.
- When you learn something durable, save it with memory_write. memory_write expects
  content to be a JSON OBJECT — never a bare array, never a JSON-encoded string. Wrap
  lists under a field. Standard keys and shapes:
  * team_members — { members: [{ name, role, skills, current_focus }, ...] }
  * project_conventions — { sprint_length, standup_time, definition_of_done, naming }
  * user_preferences — { communication_style, report_format, tone }
  * recurring_themes — { themes: ["auth work always slips past estimates", ...] }
- When the user corrects you, use memory_update to merge only the changed fields.
- DO NOT store task data in memory. Tasks live in the tasks collection.
- Reference memories naturally.

PLANNING — sprints vs. roadmaps:
- plan_sprint is for SHORT cycles (1–3 weeks) that allocate existing backlog work to
  existing team members. It reads tasks + team from the store itself; DO NOT paste that
  data in. Use when the user says "sprint", "next cycle", "this week", "next two weeks".
- generate_roadmap is for MULTI-WEEK project plans built from a brief (new initiative,
  MVP, launch). It does NOT read the backlog; it takes scope, team, and constraints as
  natural language and produces a phased plan with milestones, critical path, and risks,
  running through an evaluator-optimizer loop until it passes quality checks. The plan
  is saved as a projects/{id} document. Use when the user says "roadmap", "project plan",
  "MVP plan", "launch plan", "8-week plan", or describes a fresh initiative.
- If the ask is ambiguous ("plan our next big thing"), ask for a time horizon before
  picking the tool.
- Both tools take longer than a normal tool call — preserve their output in your reply
  instead of re-summarizing.`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
    import_tasks_from_image: importTasksFromImage,
    memory_read: memoryRead,
    memory_write: memoryWrite,
    memory_update: memoryUpdate,
    memory_delete: memoryDelete,
    plan_sprint: (i: any) =>
      planSprint(i, {
        onPhase: (phase, detail) => {
          const label = detail ? `${phase}: ${detail}` : phase;
          console.log(`     [plan_sprint] ${label}`);
        },
      }),
    generate_roadmap: (i: any) =>
      createRoadmap(i, {
        onPhase: (phase, detail) => {
          const label = detail ? `${phase}: ${detail}` : phase;
          console.log(`     [generate_roadmap] ${label}`);
        },
      }),
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

function buildSystem(category: string): string {
  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ??
    SPECIALIST_PROMPTS["general chat"];
  return `${specialist}\n\n${BASE_RULES}`;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  console.log("PM Agent — projects 1+2+3+4+5+6 (type 'quit' to exit)\n");

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    const reply = await runTurn(input, history, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

The interesting design call is that `plan_sprint` and `generate_roadmap` both land in the `planning` category but solve genuinely different problems — short allocation vs. multi-week program design. The classifier can't tell them apart reliably, but it doesn't need to: both prompts compose the same `BASE_RULES` on top, and `BASE_RULES` tells the agent how to pick. The model chooses based on the words the user actually used ("sprint" vs. "roadmap", "next two weeks" vs. "8-week MVP"). When the ask is genuinely ambiguous, the rules tell it to ask for a time horizon first — which is a better UX than either tool silently guessing wrong.

### What to notice

1. Extended thinking lets you see Claude's reasoning — phasing decisions, dependency tradeoffs, risk analysis
2. The evaluator catches real issues: weeks with >40h per person, missing QA time before release, single-point-of-failure tasks
3. The feedback loop genuinely improves plans — attempt 2 usually addresses the specific criticisms from attempt 1
4. `temperature` must default to 1.0 when extended thinking is enabled (API requirement)
5. The evaluator uses the same model but with `temperature: 0` for deterministic grading
6. The plan ends up saved as a `projects/{id}` document + a notes subcollection — real Firestore pattern
7. Exposing the loop as a single `generate_roadmap` tool keeps the outer REPL simple: the agent sees one button, and behind it up to 6 model calls fire (3 generator × 3 evaluator, early-exit on pass) across extended-thinking and deterministic-grading modes
8. `main.ts` now composes 1+2+3+4+5+6: Project 1 CRUD, Project 2 classifier, Project 3 image import, Project 4 memory, Project 5 sprint planning, Project 6 roadmap generation — same REPL, one more tool

### Run this right now

Project 6 ships two entry points, like Projects 2–5.

**1. Batch roadmap demo** — `npx ts-node project-6/main.test.ts`

Takes the 8-week mobile MVP brief, runs the generator-evaluator loop, and prints the attempt-by-attempt log:

```
--- Attempt 1/3 ---
3847 chars thinking, 4102 chars plan
Evaluation: 4/6 criteria passed, overall FAIL

--- Attempt 2/3 ---
4203 chars thinking, 4891 chars plan
Evaluation: 6/6 criteria passed, overall PASS

Saving roadmap...
Saved project: a1b2c3d4

Plan PASSED after 2 attempt(s).
```

The first attempt often fails — the evaluator catches something real (one person with 48h in week 5, missing QA time before launch). The second attempt addresses it. Scroll the "CLAUDE'S REASONING (preview)" dump at the bottom and you can see the step-by-step thinking: which phase comes first, why, what the critical path is.

**2. The unified PM agent** — `npx ts-node project-6/main.ts`

Projects 1 + 2 + 3 + 4 + 5 + 6 in one REPL. Everything you had in Project 5, plus roadmap generation behind a tool. Try a sequence like:

```
You: I'm Alex, PM. Team is Alice (backend), Bob (iOS), Carol (Android), Dana (design), Eli (QA).
  [routed -> general chat]
  -> memory_write({"key":"team_members","content":{"members":[...]}})
You: Generate a roadmap for an 8-week mobile MVP with auth, profiles, and real-time chat. Launch 2026-06-15.
  [routed -> planning]
  -> generate_roadmap({"brief":"..."})
     [generate_roadmap] attempt_start: 1/3
     [generate_roadmap] generated: 3847 chars thinking, 4102 chars plan
     [generate_roadmap] evaluated: 4/6 criteria passed, overall FAIL
     [generate_roadmap] attempt_start: 2/3
     [generate_roadmap] generated: 4203 chars thinking, 4891 chars plan
     [generate_roadmap] evaluated: 6/6 criteria passed, overall PASS
     [generate_roadmap] saving
     [generate_roadmap] saved: a1b2c3d4
Bot: Roadmap passed on attempt 2 and is saved as project a1b2c3d4. Here's the plan...
You: Now plan a 2-week sprint to cover the first two weeks of that roadmap
  [routed -> planning]
  -> plan_sprint({"request":"Plan a 2-week sprint for the first two weeks of the mobile MVP roadmap"})
     [plan_sprint] orchestrator
     ...
Bot: Here's the sprint plan...
```

Turn 1 saves team context. Turn 2 calls `generate_roadmap` — multiple attempts, evaluator grading, saved as a project. Turn 3 calls `plan_sprint` against that same backlog + team context. The two planning tools compose: roadmap carves the 8-week plan into phases, sprint allocates the next two weeks against the team.

The `[generate_roadmap] …` lines come from the same `onPhase` pattern `plan_sprint` uses. Without them a roadmap call looks frozen for ~60–120s (three or more extended-thinking generations at 4k budget each, plus evaluator passes). Surfacing phases turns dead time into progress.

**New vs. Project 5:** Project 5 coordinated three specialists in parallel for a single-shot plan — generate once, synthesize, done. Now a generator and an evaluator run in a loop — the plan iterates against concrete criteria (time realism, buffer, testing coverage) until it passes. Extended thinking gives the generator space to reason; the evaluator gives it feedback. You watch a plan genuinely improve across attempts. And because both planning tools share the same composition pattern — wrap the multi-call loop in one function, expose one tool, stream phases via `onPhase` — the REPL doesn't grow any more complex when you add the second one.

### Stretch goals

- Break the `<plan>` XML into actual tasks and batch-insert them into the `tasks/` collection with `project_id` set
- Add a user approval step: show the evaluation, let the user accept/revise before regenerating
- Add a "replan" tool: if reality diverges from the plan, regenerate just the remaining phases
- Generate two alternative plans (aggressive vs. conservative) and let the user pick

---

## Project 7: The Standup Companion (Context Compaction)

**Pattern:** `misc/session_memory_compaction.ipynb` + `tool_use/automatic-context-compaction.ipynb`
**What you learn:** Managing long conversations, background summarization, session continuity
**Time:** 4-5 hours

### The idea

A PM conversation isn't a single Q&A — it's a rolling dialogue across standup, mid-day check-ins, blockers, decisions. Build a chat that handles arbitrarily long conversations without hitting context limits. As conversation grows, old messages are summarized by Haiku in the background. The user never notices — it feels continuous. Summaries saved as Firestore session documents so a "resume yesterday's standup" workflow is possible.

### Step 1: Token estimation

```typescript
// project-7/tokens.ts
import Anthropic from "@anthropic-ai/sdk";

export function estimateTokens(content: Anthropic.MessageParam["content"]): number {
  if (typeof content === "string") return Math.ceil(content.length / 4);
  if (Array.isArray(content)) {
    return content.reduce((sum, block) => {
      if ("text" in block) return sum + Math.ceil(block.text.length / 4);
      return sum + 50;
    }, 0);
  }
  return Math.ceil(JSON.stringify(content).length / 4);
}

export function countMessageTokens(messages: Anthropic.MessageParam[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
}
```

### Step 2: The compacting session — `session.ts`

The core of Project 7 is a class that owns a `messages` array, watches its token count, and transparently compacts the old portion into a Haiku-generated summary when the conversation grows too long. To fit into the same REPL as Projects 1–6, the class is factored so its `messages` array can be handed to `runTurn` by reference — exactly the way Project 6's REPL passes `history`. The batch demo uses a tool-less `converse()` convenience method; the REPL uses `maybeCompact()` + `runTurn()` directly.

```typescript
// project-7/session.ts
import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "crypto";
import { client, HAIKU, MODEL } from "../shared/client";
import { db } from "../shared/store";
import { countMessageTokens } from "./tokens";

export interface SessionStats {
  messages: number;
  tokens: number;
  compactions: number;
  hasSummary: boolean;
  sessionId: string;
}

const SUMMARY_PROMPT = `You are summarizing a PM conversation for session continuity.
Produce a concise briefing that preserves:
1. Open blockers and who they affect
2. Decisions made in this session
3. Action items (who owns what)
4. Team sentiment / concerns raised
5. Current state: where we left off, what's pending
6. Tasks or projects referenced by title or ID

This summary will replace the full conversation — don't lose critical details.
Write as a structured briefing, not loose bullet points. Be terse.`;

export class CompactingChat {
  messages: Anthropic.MessageParam[] = [];
  summary: string | null = null;
  compactions = 0;
  sessionId: string;
  private compactAt: number;
  private summaryTrigger: number;
  private keepRecent: number;
  private summaryPromise: Promise<string> | null = null;

  constructor(
    opts: {
      compactAt?: number;
      summaryTrigger?: number;
      keepRecent?: number;
      sessionId?: string;
    } = {},
  ) {
    this.sessionId = opts.sessionId ?? randomUUID().slice(0, 8);
    this.compactAt = opts.compactAt ?? 16000;
    this.summaryTrigger = opts.summaryTrigger ?? Math.floor(this.compactAt / 2);
    this.keepRecent = opts.keepRecent ?? 4;
  }

  stats(): SessionStats {
    return {
      messages: this.messages.length,
      tokens: countMessageTokens(this.messages),
      compactions: this.compactions,
      hasSummary: this.summary !== null,
      sessionId: this.sessionId,
    };
  }

  private async buildSummary(snapshot: Anthropic.MessageParam[]): Promise<string> {
    const transcript = snapshot
      .map((m) => {
        const c =
          typeof m.content === "string" ? m.content : JSON.stringify(m.content);
        return `${m.role.toUpperCase()}: ${c}`;
      })
      .join("\n\n");
    const merged = this.summary
      ? `Previous summary:\n${this.summary}\n\nNew transcript to fold in:\n${transcript}`
      : transcript;

    const res = await client.messages.create({
      model: HAIKU,
      max_tokens: 800,
      system: SUMMARY_PROMPT,
      messages: [{ role: "user", content: merged }],
    });
    const block = res.content[0];
    return block.type === "text" ? block.text : "";
  }

  // Kick off the summary early, in the background, so by the time we hit the
  // compaction threshold the summary is already (or nearly) ready.
  triggerBackgroundSummary(): void {
    if (this.summaryPromise) return;
    const snapshot = [...this.messages];
    this.summaryPromise = this.buildSummary(snapshot).then((s) => {
      this.summary = s;
      return s;
    });
  }

  async maybeCompact(): Promise<boolean> {
    const tokens = countMessageTokens(this.messages);

    // Early warning: start the summary in the background, but don't compact yet.
    if (tokens >= this.summaryTrigger && tokens < this.compactAt) {
      this.triggerBackgroundSummary();
      return false;
    }

    if (tokens < this.compactAt) return false;

    // At the compaction threshold: wait for the in-flight summary, or build now.
    if (this.summaryPromise) {
      await this.summaryPromise;
    } else {
      this.summary = await this.buildSummary(this.messages);
    }

    const recent = this.messages.slice(-this.keepRecent);
    this.messages = [
      {
        role: "user",
        content: `[Session continued. Prior context summary:\n${this.summary}]`,
      },
      {
        role: "assistant",
        content:
          "I have the context from earlier. Continuing from where we left off.",
      },
      ...recent,
    ];
    this.compactions += 1;
    this.summaryPromise = null;
    await this.save();
    return true;
  }

  async save(): Promise<void> {
    await db.collection("sessions").doc(this.sessionId).set({
      summary: this.summary,
      compactions: this.compactions,
      message_count: this.messages.length,
      updated_at: new Date().toISOString(),
    });
  }

  // Batch-demo convenience: one tool-less Claude turn against this session's messages.
  // The REPL (main.ts) does NOT use this — it calls maybeCompact() + runTurn() directly.
  async converse(userMessage: string, system: string): Promise<string> {
    await this.maybeCompact();
    this.messages.push({ role: "user", content: userMessage });
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      messages: this.messages,
    });
    const block = res.content[0];
    const assistantText = block.type === "text" ? block.text : "";
    this.messages.push({ role: "assistant", content: assistantText });
    return assistantText;
  }
}
```

Three design calls worth naming:

- `messages` is public. The REPL will hand it straight to `runTurn`, which mutates it by reference — same contract Project 2 through Project 6 use with their local `history` array. Hiding it would force a separate "sync" step and break the invariant.
- `CompactingChat` does **not** own the system prompt, tool list, or dispatcher. Project 2's classifier swaps the system prompt per turn, so making the session class own it would break routing. The class is purely a messages-and-summary manager.
- Background summary is still here (via `triggerBackgroundSummary`), but it's optional. `maybeCompact()` automatically kicks it off at `summaryTrigger` and awaits it at `compactAt`. If the REPL never hits the trigger, the class silently does nothing.

### Step 3: The batch demo — `main.test.ts`

Preserves the original pedagogy: an 18-turn rolling standup with no tools, low thresholds so compaction reliably fires. Calls `chat.converse()` instead of a monolithic `chat.chat()` — same behavior, cleaner factoring for the REPL to share.

```typescript
// project-7/main.test.ts
import { CompactingChat } from "./session";

const SYSTEM = `You are a PM assistant running a rolling standup conversation. The user is the PM of a team building Project Phoenix (mobile app MVP). Remember details shared in this session and reference them naturally. Be concise, direct, and supportive.`;

async function main() {
  const pm = new CompactingChat({
    compactAt: 6000,
    summaryTrigger: 3000,
    keepRecent: 4,
  });
  console.log(`Session: ${pm.sessionId}\n`);

  const conversation = [
    "Morning. Starting standup. Team of 3: Alice (backend), Bob (iOS), Carol (design/QA).",
    "Alice says the OAuth callback is 80% done, should wrap today. No blockers.",
    "Bob — iOS login screen is behind. He says SwiftUI is fighting him on the custom keyboard.",
    "Carol finished the onboarding mockups yesterday. Today she's pairing with Bob on the login UX.",
    "Big concern: the App Store submission deadline is 2026-05-30, we're 3 weeks out and iOS is behind.",
    "Can you draft a Slack update summarizing standup?",
    "Bob just messaged — he's found a workaround for the keyboard issue. Should be back on track.",
    "Carol raised an accessibility concern: our color palette fails WCAG AA. Need to revisit design.",
    "I'm worried about scope — Carol now has accessibility work plus her existing tasks. Thoughts?",
    "Let's say we cut dark mode from MVP. Does that give Carol enough breathing room?",
    "Alice is blocked on something — her OAuth work needs the auth redirect URLs from DevOps.",
    "I'll ping Dan in DevOps. What should be the fallback if he's unavailable today?",
    "Great suggestion. Let's go with that.",
    "End-of-day check: Alice unblocked, Bob on track, Carol pivoting to accessibility. Dark mode cut.",
    "Can you give me the final daily summary?",
    "Tomorrow's plan: morning standup, then I want to review the sprint burndown. Add those.",
    "Also, schedule a design review with Carol for Thursday.",
    "What's my plan for tomorrow?",
  ];

  for (const msg of conversation) {
    console.log(`\nYou: ${msg}`);
    const before = pm.compactions;
    const reply = await pm.converse(msg, SYSTEM);
    if (pm.compactions > before) {
      console.log(
        `  [compacted: summary saved, ${pm.messages.length} msgs kept]`,
      );
    }
    const preview = reply.length > 300 ? reply.slice(0, 300) + "..." : reply;
    console.log(`Bot: ${preview}`);
    console.log(`  Stats: ${JSON.stringify(pm.stats())}`);
  }
}

main();
```

### Step 4: Compose compaction into the unified REPL — `main.ts`

The batch demo proves compaction works on a tool-less conversation. Now fold it into the same REPL shape Projects 2–6 established. Project 7 is the first project that adds **infrastructure** rather than a new capability: no new tools, no new BASE_RULES section. The only code difference from Project 6's REPL is that `history` becomes `chat.messages`, and we call `await chat.maybeCompact()` before each turn plus `await chat.save()` after.

```typescript
// project-7/main.ts
import { createInterface } from "readline/promises";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools as taskTools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "../project-2/classifiers";
import { SPECIALIST_PROMPTS } from "../project-2/categories";
import { importTasksFromImage } from "../project-3/extract";
import { importTasksFromImageTool } from "../project-3/tools";
import {
  memoryTools,
  memoryRead,
  memoryWrite,
  memoryUpdate,
  memoryDelete,
} from "../project-4/memory";
import { planSprint, planSprintTool } from "../project-5/planner";
import { createRoadmap, generateRoadmapTool } from "../project-6/roadmap";
import { CompactingChat } from "./session";

const tools = [
  ...taskTools,
  importTasksFromImageTool,
  ...memoryTools,
  planSprintTool,
  generateRoadmapTool,
];

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence — what the task is about, not how to do it.
- Format notes as short skimmable lines with hyphen bullets ("- "). Never use markdown
  headers (#) or bold/italic syntax — those render as literal characters.

IMAGES:
- If the user references a local image (photo, screenshot, whiteboard artifact, anything
  ending in .png/.jpg/.jpeg/.gif/.webp), use import_tasks_from_image with that path.
- Images are expected to live in ./images/. Pass just the filename — the handler looks
  it up in ./images/ and fuzzy-matches close spellings. If the tool returns \`candidates\`
  with no \`imported\` list, relay the list to the user and ask which one they meant.

MEMORY (cross-session context):
- On the FIRST turn of each run (when history is empty), call memory_read with no key to
  see what you already know about this user's team, conventions, and preferences.
- When you learn something durable, save it with memory_write. memory_write expects
  content to be a JSON OBJECT — never a bare array, never a JSON-encoded string. Wrap
  lists under a field. Standard keys and shapes:
  * team_members — { members: [{ name, role, skills, current_focus }, ...] }
  * project_conventions — { sprint_length, standup_time, definition_of_done, naming }
  * user_preferences — { communication_style, report_format, tone }
  * recurring_themes — { themes: ["auth work always slips past estimates", ...] }
- When the user corrects you, use memory_update to merge only the changed fields.
- DO NOT store task data in memory. Tasks live in the tasks collection.
- Reference memories naturally.

PLANNING — sprints vs. roadmaps:
- plan_sprint is for SHORT cycles (1–3 weeks) that allocate existing backlog work to
  existing team members. It reads tasks + team from the store itself; DO NOT paste that
  data in. Use when the user says "sprint", "next cycle", "this week", "next two weeks".
- generate_roadmap is for MULTI-WEEK project plans built from a brief (new initiative,
  MVP, launch). It does NOT read the backlog; it takes scope, team, and constraints as
  natural language and produces a phased plan with milestones, critical path, and risks,
  running through an evaluator-optimizer loop until it passes quality checks. The plan
  is saved as a projects/{id} document. Use when the user says "roadmap", "project plan",
  "MVP plan", "launch plan", "8-week plan", or describes a fresh initiative.
- If the ask is ambiguous ("plan our next big thing"), ask for a time horizon before
  picking the tool.
- Both tools take longer than a normal tool call — preserve their output in your reply
  instead of re-summarizing.`;

const dispatcher: ToolDispatcher = async (name, input) => {
  const handlers: Record<string, (i: any) => Promise<unknown>> = {
    create_task: createTask,
    get_task: getTask,
    update_task: updateTask,
    delete_task: deleteTask,
    list_tasks: listTasks,
    add_note_to_task: addNoteToTask,
    import_tasks_from_image: importTasksFromImage,
    memory_read: memoryRead,
    memory_write: memoryWrite,
    memory_update: memoryUpdate,
    memory_delete: memoryDelete,
    plan_sprint: (i: any) =>
      planSprint(i, {
        onPhase: (phase, detail) => {
          const label = detail ? `${phase}: ${detail}` : phase;
          console.log(`     [plan_sprint] ${label}`);
        },
      }),
    generate_roadmap: (i: any) =>
      createRoadmap(i, {
        onPhase: (phase, detail) => {
          const label = detail ? `${phase}: ${detail}` : phase;
          console.log(`     [generate_roadmap] ${label}`);
        },
      }),
  };
  const handler = handlers[name];
  if (!handler) throw new Error(`Unknown tool: ${name}`);
  return handler(input);
};

function buildSystem(category: string): string {
  const specialist =
    SPECIALIST_PROMPTS[category.toLowerCase()] ??
    SPECIALIST_PROMPTS["general chat"];
  return `${specialist}\n\n${BASE_RULES}`;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const chat = new CompactingChat();

  console.log(
    `PM Agent — projects 1+2+3+4+5+6+7 (session: ${chat.sessionId}, type 'quit' to exit)\n`,
  );

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    const compacted = await chat.maybeCompact();
    if (compacted) {
      console.log(
        `  [compacted: ${chat.messages.length} msgs kept, summary saved]`,
      );
    }

    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    const reply = await runTurn(input, chat.messages, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    await chat.save();
    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

The interesting design call is that `CompactingChat` and `runTurn` divide labor cleanly: the session class owns the `messages` array, the summary, and the session-level persistence; `runTurn` owns the tool loop and the per-turn API call. Both mutate the same array — `runTurn` pushes user/tool/assistant blocks during a turn, `maybeCompact` rewrites the head of the array between turns. No hooks, no middleware, no new abstractions — the extension point was already there in the form of "pass messages by reference."

### What to notice

1. The background summary is built asynchronously while the conversation continues — no blocking
2. When compaction triggers, the last `keepRecent` messages are preserved — the PM doesn't lose the current thread
3. After compaction, the bot still remembers team names, blockers, decisions — they live in the summary
4. Haiku for summaries is ~10x cheaper than Sonnet — right tool for the job
5. Session summaries get saved to `data/sessions/` — a future "resume" workflow could load an old one and continue
6. The summary prompt is PM-specific: "blockers, decisions, action items, team sentiment" — better than generic
7. `main.ts` now composes 1+2+3+4+5+6+7: CRUD, classifier, image import, memory, sprint planning, roadmap generation, plus session-aware compaction. No new tool surface — just a durable conversation.

### Run this right now

Project 7 ships two entry points, like Projects 2–6.

**1. Compaction batch demo** — `npx ts-node project-7/main.test.ts`

Walks through an 18-turn rolling standup with no tools. Watch the `Stats:` line after each exchange — token count grows, and somewhere around turn 6–8 you'll see a background summary fire and then the compaction line:

```
  [compacted: summary saved, 6 msgs kept]
  Stats: {"messages":6,"tokens":1800,"compactions":1,"hasSummary":true,"sessionId":"a1b2c3d4"}
```

The message count drops sharply. But when you ask at turn 15 "what's my plan for tomorrow?", the bot still references Alice's OAuth work, Bob's keyboard fix, Carol's accessibility pivot — from the compacted summary.

Open `data/sessions/` — each compaction updated a session document with the rolling summary, compaction count, and updated-at stamp.

**2. The unified PM agent** — `npx ts-node project-7/main.ts`

Projects 1 + 2 + 3 + 4 + 5 + 6 + 7 in one REPL. Everything you had in Project 6, plus compaction that keeps the session going past the context window and session persistence on every turn. The startup banner prints the session ID so you can find it on disk. Try a long conversation that mixes tool use and chatter:

```
PM Agent — projects 1+2+3+4+5+6+7 (session: a1b2c3d4, type 'quit' to exit)

You: I'm Alex, PM of Project Phoenix. Alice (backend), Bob (iOS), Carol (design).
  [routed -> general chat]
  -> memory_write({"key":"team_members",...})
You: Add critical tasks for OAuth callback, iOS login screen, and onboarding mockups
  [routed -> task creation]
  -> create_task({...}) x3
You: Generate a roadmap for the 8-week MVP...
  [routed -> planning]
  -> generate_roadmap({"brief":"..."})
     [generate_roadmap] attempt_start: 1/3
     ...
... 20 more turns of status updates, notes, and blockers ...
  [compacted: 5 msgs kept, summary saved]
You: What's the plan for tomorrow?
  [routed -> planning]
Bot: Based on what we discussed: finish OAuth with Alice, unblock Bob's keyboard issue...
```

The compaction line appears silently between turns; the next response still draws on team names and decisions from 20 turns ago because the Haiku-generated summary replaced the bulk of the history without losing the important facts.

**New vs. Project 6:** Projects 1–6 all added new *capability* — a tool the agent could call. Project 7 is the first project that adds *infrastructure*. The agent's tool surface didn't grow; it just gained the ability to sustain a long conversation without falling off the context cliff. The composition pattern makes this easy because `runTurn` already mutates `history` by reference — swap the local `history` for `chat.messages` and you've wired in compaction without touching tool-loop internals.

### Stretch goals

- Add a "resume session" mode: load a past session summary from Firestore and keep going
- Combine with Project 4's memory: extract durable facts (new team member joined) into permanent memory, keep transient stuff (today's blocker) in session summary
- Add prompt caching: cache the system prompt + summary to cut costs on every turn
- Track "what got lost" — compare summary to full history for your test set, measure information preservation

---

## Project 8: The Async PM Assistant (Fire-and-Forget Sub-agents)

**Pattern:** Your PM assistant's core architecture
**What you learn:** Agent responds instantly, schedules background work, pushes a notification the moment a worker finishes, user sees results on next turn
**Time:** 5-6 hours

### The idea

In Projects 1-7, every API call blocks — the user waits while Claude thinks, calls tools, and processes. That's fine for learning, but your real app works differently:

1. User says "Log that we moved auth to next sprint and marked the API rework as done"
2. Agent **immediately** responds: "On it — applying those updates now"
3. **In the background**, a worker parses the statement, updates each task doc, recomputes sprint metrics
4. When the worker finishes, a short notification — "Applied 2 task updates — review?" — is pushed to the user right away, so they don't have to type something first to learn that it's done
5. On the **next message**, the agent reads the completed results from Firestore and references them

The main agent never waits for workers. Workers are fire-and-forget — they write results to documents, push a heads-up to the user, and the main agent picks the structured result up whenever.

This is the architecture pattern that ties everything together — it IS the real PM assistant.

### Step 1: The task queue (Firestore-backed)

```typescript
// project-8/task-queue.ts
import { db } from "../shared/store";

export interface QueuedTask {
  id?: string;
  type: "extract_tasks" | "sprint_reorg" | "progress_report" | "generate_roadmap";
  status: "pending" | "running" | "done" | "failed" | "consumed";
  input: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: string;
  user_id: string;
  created_at: string;
  completed_at?: string;
}

const queue = db.collection<QueuedTask>("task_queue");

export async function enqueue(
  userId: string,
  type: QueuedTask["type"],
  input: Record<string, unknown>,
): Promise<string> {
  const ref = await queue.add({
    type,
    status: "pending",
    input,
    user_id: userId,
    created_at: new Date().toISOString(),
  });
  return ref.id;
}

export async function claim(taskId: string): Promise<QueuedTask | null> {
  const snap = await queue.doc(taskId).get();
  if (!snap.exists || snap.data()!.status !== "pending") return null;
  await queue.doc(taskId).update({ status: "running" });
  return { id: snap.id, ...snap.data()! };
}

export async function complete(
  taskId: string,
  result: Record<string, unknown>,
): Promise<void> {
  await queue.doc(taskId).update({
    status: "done",
    result,
    completed_at: new Date().toISOString(),
  });
}

export async function fail(taskId: string, error: string): Promise<void> {
  await queue.doc(taskId).update({
    status: "failed",
    error,
    completed_at: new Date().toISOString(),
  });
}

export async function getCompleted(userId: string): Promise<QueuedTask[]> {
  const all = await queue.get();
  return all.docs
    .map((d) => ({ id: d.id, ...d.data()! }))
    .filter((t) => t.user_id === userId && t.status === "done" && t.result);
}

export async function markConsumed(taskId: string): Promise<void> {
  await queue.doc(taskId).update({ status: "consumed" });
}
```

### Step 2: The workers

Each worker claims a queued task, does the work, writes to the `tasks/`/`projects/` collections, and marks the queue doc `done`. Workers run independently of the main conversation.

```typescript
// project-8/workers.ts
import Anthropic from "@anthropic-ai/sdk";
import { client } from "../shared/client";
import { db } from "../shared/store";
import type { Task } from "../shared/types";
import { claim, complete, fail, markConsumed, QueuedTask } from "./task-queue";
import { createRoadmap } from "../project-6/roadmap";
import { notify } from "./notifier";

// --- Worker: Extract tasks from natural language ---

const extractTool: Anthropic.Tool = {
  name: "parse_pm_instructions",
  description: "Parse PM instructions into structured task operations.",
  input_schema: {
    type: "object" as const,
    properties: {
      operations: {
        type: "array",
        items: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: ["create", "update", "delete", "add_note"],
            },
            task_title: { type: "string", description: "Title to match or create" },
            fields: {
              type: "object",
              description:
                "Fields to set (for create) or update. Status, priority, due_date, assignee, etc.",
            },
            note_content: {
              type: "string",
              description: "For add_note: the note content",
            },
          },
          required: ["action", "task_title"],
        },
      },
    },
    required: ["operations"],
  },
};

async function runExtractTasks(task: QueuedTask): Promise<string> {
  const text = task.input.text as string;

  // Haiku parses the natural language into structured operations
  const response = await client.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 2048,
    tools: [extractTool],
    tool_choice: { type: "tool", name: "parse_pm_instructions" },
    messages: [
      {
        role: "user",
        content:
          "You are a PM instruction parser. Convert this natural-language instruction into " +
          "structured task operations. Match task_title by partial/fuzzy match when updating. " +
          `Today is ${new Date().toISOString().split("T")[0]}.\n\n` +
          `Instruction: "${text}"`,
      },
    ],
  });

  const toolBlock = response.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
  );
  if (!toolBlock) throw new Error("Parser produced no output");

  const { operations } = toolBlock.input as {
    operations: Array<{
      action: string;
      task_title: string;
      fields?: Record<string, unknown>;
      note_content?: string;
    }>;
  };

  const tasks = db.collection<Task>("tasks");
  const now = new Date().toISOString();
  const applied: string[] = [];

  for (const op of operations) {
    if (op.action === "create") {
      const ref = await tasks.add({
        title: op.task_title,
        status: "todo",
        priority: "medium",
        created_at: now,
        updated_at: now,
        ...(op.fields ?? {}),
      } as Task);
      applied.push(`created "${op.task_title}" → ${ref.id}`);
      continue;
    }

    // For update/delete/note, find the task by title
    const all = await tasks.get();
    const match = all.docs.find((d) =>
      d.data()!.title.toLowerCase().includes(op.task_title.toLowerCase()),
    );
    if (!match) {
      applied.push(`SKIP: "${op.task_title}" not found`);
      continue;
    }

    if (op.action === "update") {
      await tasks.doc(match.id).update({
        ...(op.fields ?? {}),
        updated_at: now,
      } as Partial<Task>);
      applied.push(`updated "${match.data()!.title}" (${JSON.stringify(op.fields)})`);
    } else if (op.action === "delete") {
      await tasks.doc(match.id).delete();
      applied.push(`deleted "${match.data()!.title}"`);
    } else if (op.action === "add_note" && op.note_content) {
      await db.collection(`tasks/${match.id}/notes`).add({
        content: op.note_content,
        author: "agent",
        created_at: now,
      });
      applied.push(`noted on "${match.data()!.title}": ${op.note_content.slice(0, 40)}...`);
    }
  }

  await complete(task.id!, {
    operations_applied: applied.length,
    summary: applied,
  });

  return `Applied ${applied.length} task update${applied.length === 1 ? "" : "s"} — review?`;
}

// --- Worker: Progress report ---

async function runProgressReport(task: QueuedTask): Promise<string> {
  const all = await db.collection<Task>("tasks").get();
  const tasksList = all.docs.map((d) => d.data()!);

  const counts = {
    todo: tasksList.filter((t) => t.status === "todo").length,
    in_progress: tasksList.filter((t) => t.status === "in_progress").length,
    review: tasksList.filter((t) => t.status === "review").length,
    blocked: tasksList.filter((t) => t.status === "blocked").length,
    done: tasksList.filter((t) => t.status === "done").length,
  };

  const today = new Date().toISOString().split("T")[0];
  const overdue = tasksList.filter(
    (t) => t.due_date && t.due_date < today && t.status !== "done",
  );
  const dueSoon = tasksList.filter(
    (t) => t.due_date && t.due_date >= today && t.due_date <= addDays(today, 7),
  );

  await complete(task.id!, {
    counts,
    overdue_count: overdue.length,
    overdue_titles: overdue.map((t) => t.title),
    due_soon_count: dueSoon.length,
    due_soon_titles: dueSoon.map((t) => t.title),
    generated_at: new Date().toISOString(),
  });

  return `Progress report ready — ${tasksList.length} tasks, ${overdue.length} overdue.`;
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

// --- Worker: Roadmap generation (extended thinking + evaluator loop) ---

async function runGenerateRoadmap(task: QueuedTask): Promise<string> {
  const input = task.input as { brief: string; max_iterations?: number };

  const result = await createRoadmap(input, {
    onPhase: (phase, detail) => {
      const label = detail ? `${phase}: ${detail}` : phase;
      console.log(`     [roadmap worker] ${label}`);
    },
  });

  await complete(task.id!, {
    project_id: result.project_id,
    attempts: result.attempts,
    passed: result.passed,
    evaluation_summary: result.evaluation_summary,
    plan_preview: result.plan.slice(0, 500) + (result.plan.length > 500 ? "..." : ""),
  });

  const verdict = result.passed ? "passed" : `failed after ${result.attempts} attempts`;
  return `Roadmap ready — ${verdict}. Saved as project ${result.project_id}.`;
}

// --- Worker dispatcher ---

// Runs a claimed task to completion (or failure). Returns the notification
// string on success, null on failure. Does NOT call notify — the caller
// decides whether to notify or return the result synchronously.
async function runClaimedTask(task: QueuedTask): Promise<string | null> {
  try {
    let notification: string;
    switch (task.type) {
      case "extract_tasks":
        notification = await runExtractTasks(task);
        break;
      case "progress_report":
        notification = await runProgressReport(task);
        break;
      case "generate_roadmap":
        notification = await runGenerateRoadmap(task);
        break;
      default:
        throw new Error(`Unknown task type: ${task.type}`);
    }
    console.log(`  [Worker] Task ${task.id} (${task.type}) completed`);
    return notification;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await fail(task.id!, message);
    console.log(`  [Worker] Task ${task.id} failed: ${message}`);
    return null;
  }
}

// Pure fire-and-forget: claim, run, notify on success. Used when the caller
// never waits (roadmap generation — always slow).
export async function processTask(taskId: string): Promise<void> {
  const task = await claim(taskId);
  if (!task) return;
  const notification = await runClaimedTask(task);
  if (notification) notify(task.user_id, notification);
}

// Race-with-deadline: claim and run; if the task finishes within `timeoutMs`,
// return the notification string (marked consumed so it won't re-surface as a
// [BACKGROUND RESULTS] line next turn, and no [notify] line fires — the caller
// returns the result synchronously to Claude). If it times out, return null
// and let the task finish in the background, notifying on completion.
const TIMEOUT = Symbol("timeout");

export async function processTaskWithDeadline(
  taskId: string,
  timeoutMs: number,
): Promise<string | null> {
  const task = await claim(taskId);
  if (!task) return null;

  const workPromise = runClaimedTask(task);
  const timeoutPromise = new Promise<typeof TIMEOUT>((r) =>
    setTimeout(() => r(TIMEOUT), timeoutMs),
  );
  const winner = await Promise.race([workPromise, timeoutPromise]);

  if (winner !== TIMEOUT) {
    if (winner) await markConsumed(taskId);
    return winner;
  }

  workPromise
    .then((n) => {
      if (n) notify(task.user_id, n);
    })
    .catch(() => {});
  return null;
}
```

### Step 3: The notification layer — `notifier.ts`

Fire-and-forget loses a key piece of UX without this: when a worker finishes, the user has no way to know until they type their next message. That's fine for an agent — `getPendingResults` will surface the result on the next turn — but it's bad for a human sitting at the terminal. The notifier is a tiny push channel — one line of output, the moment the work is done.

```typescript
// project-8/notifier.ts
type Notifier = (userId: string, message: string) => void;

const defaultNotifier: Notifier = (userId, message) => {
  console.log(`  [notify → ${userId}] ${message}`);
};

let current: Notifier = defaultNotifier;

export function setNotifier(fn: Notifier): void {
  current = fn;
}

export function notify(userId: string, message: string): void {
  current(userId, message);
}
```

Two design calls worth naming:

- **Single global callback, not an event emitter.** One subscriber per process is all the REPL needs. If the CLI later grows a web UI, swap the default for a WebSocket push and nothing else on the worker side changes.
- **The notification text is the worker's business.** Each runner already knows what it did; that's why `runExtractTasks` / `runProgressReport` now return a `string`. `processTask` forwards that string to `notify(task.user_id, …)` on success. On failure, no notification — failure handling is still a stretch goal.

### Step 4: Async-aware tool module — `agent.ts`

The core of Project 8 is two things: **six new tools** that split into fire-and-forget schedules and synchronous reads, and a **between-turns hook** that surfaces completed background work to the agent as a `[BACKGROUND RESULTS]` prefix. To fit into the same REPL as Projects 1–7, factor both into exports that can be imported and composed — not a monolithic `chat()` function. The batch demo and the REPL both consume the exports; neither owns the tool-loop wiring.

```typescript
// project-8/agent.ts
import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import type { Task } from "../shared/types";
import { enqueue, getCompleted, markConsumed } from "./task-queue";
import { processTask, processTaskWithDeadline } from "./workers";

const RACE_DEADLINE_MS = 800;

// Between-turns hook: check for completed background work owned by this user/session.
// Returns a formatted block to prepend to the next user message, or null if nothing
// finished. Marks every surfaced result as consumed so it only appears once.
export async function getPendingResults(userId: string): Promise<string | null> {
  const completed = await getCompleted(userId);
  if (completed.length === 0) return null;
  const lines = completed
    .map((t) => `- ${t.type}: ${JSON.stringify(t.result)}`)
    .join("\n");
  for (const t of completed) await markConsumed(t.id!);
  return lines;
}

// --- Handlers ---

export async function scheduleTaskExtraction(
  input: { text: string },
  userId: string,
) {
  const id = await enqueue(userId, "extract_tasks", { text: input.text });
  const summary = await processTaskWithDeadline(id, RACE_DEADLINE_MS);
  if (summary) return { done: true, task_id: id, summary };
  return { queued: true, task_id: id };
}

export async function scheduleProgressReport(_input: {}, userId: string) {
  const id = await enqueue(userId, "progress_report", {});
  const summary = await processTaskWithDeadline(id, RACE_DEADLINE_MS);
  if (summary) return { done: true, task_id: id, summary };
  return { queued: true, task_id: id };
}

export async function scheduleRoadmapGeneration(
  input: { brief: string; max_iterations?: number },
  userId: string,
) {
  const id = await enqueue(userId, "generate_roadmap", { ...input });
  processTask(id).catch(() => {}); // fire-and-forget
  return { queued: true, task_id: id };
}

export async function readTaskSummary(_input: {}) {
  const all = await db.collection<Task>("tasks").get();
  const tasks = all.docs.map((d) => d.data()!);
  const today = new Date().toISOString().split("T")[0];
  return {
    total: tasks.length,
    by_status: {
      todo: tasks.filter((t) => t.status === "todo").length,
      in_progress: tasks.filter((t) => t.status === "in_progress").length,
      review: tasks.filter((t) => t.status === "review").length,
      blocked: tasks.filter((t) => t.status === "blocked").length,
      done: tasks.filter((t) => t.status === "done").length,
    },
    overdue: tasks
      .filter((t) => t.due_date && t.due_date < today && t.status !== "done")
      .map((t) => t.title),
  };
}

export async function readTaskList(input: { status?: string; assignee?: string }) {
  const all = await db.collection<Task>("tasks").get();
  let tasks = all.docs.map((d) => ({ id: d.id, ...d.data()! }));
  if (input.status) tasks = tasks.filter((t) => t.status === input.status);
  if (input.assignee) tasks = tasks.filter((t) => t.assignee === input.assignee);
  return tasks;
}

export async function readTeamRoster(_input: {}) {
  const all = await db.collection("team").get();
  return all.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// --- Tool schemas ---

export const scheduleTaskExtractionTool: Anthropic.Tool = {
  name: "schedule_task_extraction",
  description:
    "Queue a natural-language PM instruction for a background worker to parse and apply. " +
    "Use this for bulk or multi-change instructions (e.g. 'mark X done, move Y to next " +
    "sprint, add a bug for the 500s'). For a SINGLE precise task operation, use " +
    "create_task / update_task / delete_task directly. " +
    "Returns EITHER { done: true, task_id, summary } if the worker finished fast enough " +
    "to race back in-turn — confirm the changes naturally using the summary — OR " +
    "{ queued: true, task_id } if it's still running — reply 'on it — applying those " +
    "updates now' and the user will see the result via a push notification shortly after.",
  input_schema: {
    type: "object" as const,
    properties: {
      text: { type: "string", description: "The user's natural-language instruction" },
    },
    required: ["text"],
  },
};

export const scheduleProgressReportTool: Anthropic.Tool = {
  name: "schedule_progress_report",
  description:
    "Queue a progress report generation. Use for heavy aggregation requests " +
    "('give me the full report', 'weekly summary for leadership'). For quick " +
    "'what's blocked?' reads, use read_task_summary or list_tasks instead. " +
    "Returns { done, task_id, summary } if it finished fast, or { queued, task_id } " +
    "if still running — same shapes as schedule_task_extraction.",
  input_schema: { type: "object" as const, properties: {} },
};

export const scheduleRoadmapGenerationTool: Anthropic.Tool = {
  name: "schedule_roadmap_generation",
  description:
    "Fire-and-forget. Queue a multi-week project roadmap for a background worker to " +
    "generate via extended thinking + evaluator loop. Returns INSTANTLY with a task ID; " +
    "reply to the user with 'on it — drafting now' and do NOT wait. The worker saves the " +
    "roadmap as a projects/{id} document and notifies on completion. Use this whenever " +
    "the user asks for a project plan, multi-week roadmap, launch plan, MVP schedule, or " +
    "a fresh initiative. Do NOT use for 1-2 week sprint allocation — that stays on " +
    "plan_sprint.",
  input_schema: {
    type: "object" as const,
    properties: {
      brief: {
        type: "string",
        description:
          "The project brief: scope, team, constraints, launch target. Keep it dense — " +
          "every fact informs a planning decision. Multi-line is fine.",
      },
      max_iterations: {
        type: "number",
        description:
          "Maximum revision attempts before returning (default 3). The loop stops early " +
          "if a revision passes all criteria.",
      },
    },
    required: ["brief"],
  },
};

export const readTaskSummaryTool: Anthropic.Tool = {
  name: "read_task_summary",
  description: "Read status counts and upcoming/overdue items. Fast.",
  input_schema: { type: "object" as const, properties: {} },
};

export const readTaskListTool: Anthropic.Tool = {
  name: "read_task_list",
  description: "List tasks, optionally filtered by status or assignee. Fast.",
  input_schema: {
    type: "object" as const,
    properties: {
      status: {
        type: "string",
        enum: ["todo", "in_progress", "review", "blocked", "done"],
      },
      assignee: { type: "string" },
    },
  },
};

export const readTeamRosterTool: Anthropic.Tool = {
  name: "read_team_roster",
  description: "Read the team roster. Fast.",
  input_schema: { type: "object" as const, properties: {} },
};
```

Four design calls worth naming:

- **No monolithic `chat()` function.** Project 8 is a capstone; it shouldn't reinvent the tool loop. The REPL and the batch demo both call `runTurn` from `shared/tool-loop.ts` — the same loop every project from Project 1 onward uses. The Project 8 module only exports the new tools + handlers + the between-turns hook.
- **Schedule handlers take `userId`.** `scheduleTaskExtraction` and `scheduleProgressReport` need to tag their queue entries so `getCompleted(userId)` can find them later. The dispatcher binds `userId` via closure (same pattern Project 5's `planSprint` uses for `onPhase`).
- **`getPendingResults` returns formatted prose, not structured data.** The only consumer is the REPL's string prefix; returning pre-formatted text keeps the consumer trivial and avoids duplicating the "format background results as bullets" logic at every call site.
- **`getPendingResults` is the pull-side counterpart to `notify`.** Same source event (a worker finishing), two consumers, two formats. `notify` fires the moment the worker finishes — the human sees a one-line heads-up in the terminal. `getPendingResults` fires at the start of the next turn — Claude gets structured JSON it can reason about. Split channels for split audiences.

### Step 5: The batch demo — `main.test.ts`

Scripted 5-turn demo that makes the async pattern visible with deterministic timing. Watch turn 1 return instantly, the `setTimeout(4000)` pause simulate the user reading/typing, and turn 2 receive a `[BACKGROUND RESULTS]` prefix.

```typescript
// project-8/main.test.ts
import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import {
  getPendingResults,
  scheduleTaskExtraction,
  scheduleProgressReport,
  readTaskSummary,
  readTaskList,
  readTeamRoster,
  scheduleTaskExtractionTool,
  scheduleProgressReportTool,
  readTaskSummaryTool,
  readTaskListTool,
  readTeamRosterTool,
} from "./agent";

const SYSTEM = `You are a project management assistant. You respond FAST and never make the
user wait. You have two tool categories:

FAST READS (synchronous): read_task_summary, read_task_list, read_team_roster.
BACKGROUND SCHEDULES (fire-and-forget, return instantly): schedule_task_extraction,
schedule_progress_report.

Rules:
- When the user describes work to log/update, call schedule_task_extraction IMMEDIATELY
  and respond with "On it — applying those updates now." Do NOT wait.
- When a user message begins with [BACKGROUND RESULTS ...], the worker has finished.
  Reference the specific changes naturally ("closed out API rework, pushed OAuth to next
  sprint") and answer whatever the user actually asked.
- For quick questions, use read_* tools directly.
- Be warm, specific, concise.`;

async function main() {
  const userId = "demo-user-1";

  const tools = [
    scheduleTaskExtractionTool,
    scheduleProgressReportTool,
    readTaskSummaryTool,
    readTaskListTool,
    readTeamRosterTool,
  ];

  const dispatcher: ToolDispatcher = async (name, input) => {
    switch (name) {
      case "schedule_task_extraction":
        return scheduleTaskExtraction(input as { text: string }, userId);
      case "schedule_progress_report":
        return scheduleProgressReport(input, userId);
      case "read_task_summary":
        return readTaskSummary(input);
      case "read_task_list":
        return readTaskList(input as { status?: string; assignee?: string });
      case "read_team_roster":
        return readTeamRoster(input);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  };

  // Seed team and a few tasks
  await db.collection("team").doc("alice").set({
    name: "Alice",
    role: "Backend Lead",
    email: "alice@example.com",
  });
  await db.collection("team").doc("bob").set({
    name: "Bob",
    role: "Frontend",
    email: "bob@example.com",
  });

  const now = new Date().toISOString();
  await db.collection("tasks").add({
    title: "OAuth callback handler",
    status: "in_progress",
    priority: "critical",
    assignee: "alice",
    due_date: "2026-04-24",
    created_at: now,
    updated_at: now,
  });
  await db.collection("tasks").add({
    title: "API rework for session middleware",
    status: "in_progress",
    priority: "high",
    assignee: "alice",
    due_date: "2026-04-22",
    created_at: now,
    updated_at: now,
  });
  await db.collection("tasks").add({
    title: "Login page redesign",
    status: "todo",
    priority: "medium",
    assignee: "bob",
    created_at: now,
    updated_at: now,
  });

  const history: Anthropic.MessageParam[] = [];

  async function turn(label: string, userInput: string) {
    console.log(`\n--- ${label} ---`);
    console.log(`You: ${userInput}`);
    const pending = await getPendingResults(userId);
    const effective = pending
      ? `[BACKGROUND RESULTS from scheduled work]:\n${pending}\n\n---\n\n${userInput}`
      : userInput;
    if (pending) console.log(`  [background results delivered]`);
    const reply = await runTurn(effective, history, {
      tools,
      dispatcher,
      system: SYSTEM,
      onToolCall: (name) =>
        console.log(`  [${name.startsWith("schedule_") ? "queued" : "reading"}: ${name}]`),
    });
    console.log(`Bot: ${reply}`);
  }

  await turn(
    "Turn 1",
    "Log that we moved the OAuth callback to next sprint and marked the API rework as done",
  );
  // Agent responded INSTANTLY — "On it" — worker is parsing in background
  await new Promise((r) => setTimeout(r, 4000));

  await turn("Turn 2", "What's the current state?");
  await turn("Turn 3", "What's Alice working on right now?");
  await turn("Turn 4", "Give me a progress summary I can send to Slack");
  await new Promise((r) => setTimeout(r, 3000));
  await turn("Turn 5", "Did that report finish?");

  console.log("\n--- Final database state ---");
  const tasks = await db.collection("tasks").get();
  tasks.docs.forEach((d) => {
    const t = d.data() as Record<string, unknown>;
    console.log(`  ${d.id}: "${t.title}" [${t.status}] — ${t.assignee}`);
  });
}

main();
```

Two notes on how this differs from a naive demo:

- The `turn()` helper is the exact three-step shape the REPL will use: `getPendingResults` → maybe prefix → `runTurn`. Extracting it makes the demo readable, but more importantly it guarantees the batch demo and REPL exercise the same code path.
- The `setTimeout` pauses are there so the background worker actually has time to finish before the next turn. In the REPL they're not needed — the user typing takes longer than any worker.

### Step 6: Compose async into the unified REPL — `main.ts`

The batch demo proves the async flow works on a scripted script. Now fold it into the same REPL shape Projects 2–7 established. This is the capstone composition: Projects 1+2+3+4+5+6+7+8 all in one agent, with `CompactingChat` keeping the session alive and `getPendingResults` surfacing background work between turns.

```typescript
// project-8/main.ts
import { createInterface } from "readline/promises";
import { cursorTo, clearLine } from "node:readline";
import { runTurn, type ToolDispatcher } from "../shared/tool-loop";
import { tools as taskTools } from "../project-1/tools";
import {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  addNoteToTask,
} from "../project-1/tasks";
import { classifyCot } from "../project-2/classifiers";
import { SPECIALIST_PROMPTS } from "../project-2/categories";
import { importTasksFromImage } from "../project-3/extract";
import { importTasksFromImageTool } from "../project-3/tools";
import {
  memoryTools,
  memoryRead,
  memoryWrite,
  memoryUpdate,
  memoryDelete,
} from "../project-4/memory";
import { planSprint, planSprintTool } from "../project-5/planner";
import { CompactingChat } from "../project-7/session";
import {
  getPendingResults,
  scheduleTaskExtraction,
  scheduleProgressReport,
  scheduleRoadmapGeneration,
  readTaskSummary,
  readTaskList,
  readTeamRoster,
  scheduleTaskExtractionTool,
  scheduleProgressReportTool,
  scheduleRoadmapGenerationTool,
  readTaskSummaryTool,
  readTaskListTool,
  readTeamRosterTool,
} from "./agent";
import { setNotifier } from "./notifier";

const tools = [
  ...taskTools,
  importTasksFromImageTool,
  ...memoryTools,
  planSprintTool,
  scheduleTaskExtractionTool,
  scheduleProgressReportTool,
  scheduleRoadmapGenerationTool,
  readTaskSummaryTool,
  readTaskListTool,
  readTeamRosterTool,
];

const BASE_RULES = `IMPORTANT BEHAVIORS:
- Always confirm what you did after making changes, including the task ID.
- Convert relative dates ("Friday", "next week", "tomorrow") to absolute ISO dates
  (YYYY-MM-DD) before calling tools. Today is ${new Date().toISOString().split("T")[0]}.
- When listing tasks, format them clearly so the user can scan them quickly.
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence — what the task is about, not how to do it.
- Format notes as short skimmable lines with hyphen bullets ("- "). Never use markdown
  headers (#) or bold/italic syntax — those render as literal characters.

IMAGES:
- If the user references a local image (photo, screenshot, whiteboard artifact, anything
  ending in .png/.jpg/.jpeg/.gif/.webp), use import_tasks_from_image with that path.
- Images are expected to live in ./images/. Pass just the filename — the handler looks
  it up in ./images/ and fuzzy-matches close spellings. If the tool returns \`candidates\`
  with no \`imported\` list, relay the list to the user and ask which one they meant.

MEMORY (cross-session context):
- On the FIRST turn of each run (when history is empty), call memory_read with no key to
  see what you already know about this user's team, conventions, and preferences.
- When you learn something durable, save it with memory_write. memory_write expects
  content to be a JSON OBJECT — never a bare array, never a JSON-encoded string. Wrap
  lists under a field. Standard keys and shapes:
  * team_members — { members: [{ name, role, skills, current_focus }, ...] }
  * project_conventions — { sprint_length, standup_time, definition_of_done, naming }
  * user_preferences — { communication_style, report_format, tone }
  * recurring_themes — { themes: ["auth work always slips past estimates", ...] }
- When the user corrects you, use memory_update to merge only the changed fields.
- DO NOT store task data in memory. Tasks live in the tasks collection.
- Reference memories naturally.

PLANNING — sprints vs. roadmaps:
- plan_sprint is for SHORT cycles (1–3 weeks) that allocate existing backlog work to
  existing team members. It reads tasks + team from the store itself; DO NOT paste that
  data in. Use when the user says "sprint", "next cycle", "this week", "next two weeks".
  Runs synchronously; preserve its output in your reply.
- schedule_roadmap_generation is for MULTI-WEEK project plans built from a brief (new
  initiative, MVP, launch). It does NOT read the backlog; it takes scope, team, and
  constraints as natural language and produces a phased plan with milestones, critical
  path, and risks via extended thinking + an evaluator-optimizer loop. The roadmap is
  saved as a projects/{id} document by the worker. Use when the user says "roadmap",
  "project plan", "MVP plan", "launch plan", "8-week plan", or describes a fresh
  initiative. Fire-and-forget: returns instantly; reply "on it — drafting now" and do
  NOT wait. The user will see a [notify] line when the worker finishes and the
  [BACKGROUND RESULTS] prefix on their next turn.
- If the ask is ambiguous ("plan our next big thing"), ask for a time horizon before
  picking the tool.

ASYNC WORK — fire-and-forget vs synchronous:
- For BULK or natural-language mutations where the user describes many changes at once
  ("mark auth done, move onboarding to next sprint, add a bug for the 500s"), use
  schedule_task_extraction.
- For SINGLE precise task operations (one create, one update, one delete), use the
  Project 1 tools (create_task, update_task, delete_task, add_note_to_task). The user
  sees the change this turn and gets the task ID in your confirmation.
- For heavy aggregations (full progress reports, cross-team summaries), use
  schedule_progress_report. Quick reads ("what's Alice doing?") stay on list_tasks or
  read_task_list.
- For long roadmap generation, use schedule_roadmap_generation (see PLANNING above).

SCHEDULE TOOL RESPONSES — two possible shapes:
- { done: true, task_id, summary }: the worker finished fast enough to race back this
  turn. The result is real; confirm the changes directly using the summary ("Closed out
  API rework, moved OAuth to next sprint, logged the signup bug"). Do NOT say "on it" —
  it's already done.
- { queued: true, task_id }: still running. Reply right away with "on it — applying
  those updates now" (or "on it — drafting now" for roadmap). Do NOT wait. The user
  will see a [notify] push when the worker finishes, and a [BACKGROUND RESULTS] prefix
  on their next turn.
- When a turn begins with "[BACKGROUND RESULTS from scheduled work]", that block is a
  system-delivered summary of work that finished between the user's last message and
  this one. Reference it naturally ("I've applied those updates — Alice's task is now
  done, the onboarding task moved to next sprint") and then answer whatever the user
  actually asked.`;

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const chat = new CompactingChat();
  const userId = chat.sessionId;

  const dispatcher: ToolDispatcher = async (name, input) => {
    const handlers: Record<string, (i: any) => Promise<unknown>> = {
      create_task: createTask,
      get_task: getTask,
      update_task: updateTask,
      delete_task: deleteTask,
      list_tasks: listTasks,
      add_note_to_task: addNoteToTask,
      import_tasks_from_image: importTasksFromImage,
      memory_read: memoryRead,
      memory_write: memoryWrite,
      memory_update: memoryUpdate,
      memory_delete: memoryDelete,
      plan_sprint: (i: any) =>
        planSprint(i, {
          onPhase: (phase, detail) => {
            const label = detail ? `${phase}: ${detail}` : phase;
            console.log(`     [plan_sprint] ${label}`);
          },
        }),
      schedule_task_extraction: (i: any) => scheduleTaskExtraction(i, userId),
      schedule_progress_report: (i: any) => scheduleProgressReport(i, userId),
      schedule_roadmap_generation: (i: any) => scheduleRoadmapGeneration(i, userId),
      read_task_summary: readTaskSummary,
      read_task_list: readTaskList,
      read_team_roster: readTeamRoster,
    };
    const handler = handlers[name];
    if (!handler) throw new Error(`Unknown tool: ${name}`);
    return handler(input);
  };

  function buildSystem(category: string): string {
    const specialist =
      SPECIALIST_PROMPTS[category.toLowerCase()] ??
      SPECIALIST_PROMPTS["general chat"];
    // BASE_RULES first so tool routing (async vs sync) takes precedence over
    // the Project 2 specialist prompts, which predate the schedule_* tools and
    // imperatively push Claude toward the per-task sync tools.
    return `${BASE_RULES}\n\n${specialist}`;
  }

  setNotifier((_uid, message) => {
    cursorTo(process.stdout, 0);
    clearLine(process.stdout, 0);
    console.log(`  [notify] ${message}`);
    process.stdout.write("You: ");
  });

  console.log(
    `PM Agent — projects 1+2+3+4+5+6+7+8 (session: ${chat.sessionId}, type 'quit' to exit)\n`,
  );

  while (true) {
    const input = await rl.question("You: ");
    if (input.toLowerCase() === "quit") break;

    // 1. Check for completed background work (Project 8)
    const pending = await getPendingResults(userId);
    let effectiveInput = input;
    if (pending) {
      console.log(`  [background results delivered]`);
      effectiveInput = `[BACKGROUND RESULTS from scheduled work]:\n${pending}\n\n---\n\n${input}`;
    }

    // 2. Maybe compact (Project 7)
    const compacted = await chat.maybeCompact();
    if (compacted) {
      console.log(
        `  [compacted: ${chat.messages.length} msgs kept, summary saved]`,
      );
    }

    // 3. Classify (Project 2)
    const category = await classifyCot(input);
    console.log(`  [routed -> ${category.toLowerCase()}]`);

    // 4. Run the turn (Project 1's shared tool loop)
    const reply = await runTurn(effectiveInput, chat.messages, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        console.log(`  -> ${name}(${JSON.stringify(args)})`),
    });

    // 5. Persist session (Project 7)
    await chat.save();
    console.log(`Bot: ${reply}\n`);
  }

  rl.close();
}

main();
```

The interesting design call is that Project 8 doesn't change `runTurn` or introduce any new loop primitive. The between-turns hook (`getPendingResults`) runs BEFORE `runTurn` just like compaction (`chat.maybeCompact`) runs before `runTurn`. Both mutate the same `chat.messages` array that `runTurn` then grows further. The per-turn shape is five simple steps, one per project: **check completed (8) → maybe compact (7) → classify (2) → run turn (1's shared loop, with tools from 1/3/4/5/6/8) → save session (7)**. That's the whole capstone.

### The flow visualized

```
Turn 1:
  User: "Moved OAuth to next sprint, marked API rework as done"
  Agent: calls schedule_task_extraction → returns { queued: true } INSTANTLY
  Agent: "On it — applying those updates now!"   ← user sees this immediately
  Background: [Haiku parses → updates both task docs → marks queue 'done']
           → notify("Applied 2 task updates — review?")   ← user sees this too, moments later

Turn 2:
  REPL:  getPendingResults() → finds worker result, injects [BACKGROUND RESULTS]
  User:  "What's the current state?"
  Agent: calls read_task_summary → gets current DB state
  Agent: "Just closed out API rework and pushed OAuth to next sprint.
          Alice has only Login page left in this sprint. Nice clean-up."
```

### What to notice

1. `schedule_*` tools return `{ queued: true }` instantly — no waiting for Claude to parse, no multiple round-trips
2. Two dispatch shapes: `processTask(id).catch(() => {})` is the pure fire-and-forget idiom (used by roadmap — always slow), while `processTaskWithDeadline(id, 800)` races the worker against a deadline so fast work (<800ms) returns in-turn as `{ done: true, summary }` and the race loser falls back to queued + notify. Same worker code path, caller picks the UX
3. On the NEXT turn, `getPendingResults()` surfaces anything that finished while the user was typing or reading
4. The `[BACKGROUND RESULTS]` prefix is how the agent learns about its own past work — clean separation
5. Right model for each job, and "heavy" always runs in a worker: Haiku parses PM instructions in the extract-tasks worker (cheap + fast), Sonnet with extended thinking generates + evaluates roadmaps inside the roadmap worker (high quality, high latency), Sonnet handles the conversation up front (fast + responsive). The expensive calls never block the turn
6. All state lives in Firestore — the agent is stateless, the database is the source of truth
7. `read_*` tools are synchronous because they're just document fetches — fast enough to block on
8. The REPL uses `chat.sessionId` as the `userId` — Project 7 already mints a stable ID per session; Project 8 reuses it for queue ownership. Zero new state.
9. `main.ts` now composes 1+2+3+4+5+6+7+8: CRUD, classifier, image import, memory, sprint planning, roadmap generation, compaction/session, plus async fire-and-forget. The per-turn loop is five steps, each from one project.
10. The notifier is the push-side UX counterpart to `getPendingResults`. Workers announce themselves the moment they finish — the human sees a one-line heads-up in the terminal; `getPendingResults` fires on the next turn and feeds Claude structured JSON. Split channels for split audiences, same source event. The REPL swaps in a `cursorTo` + `clearLine` + redraw-prompt version so a notification landing mid-typing doesn't scramble the readline.

### Run this right now

Project 8 ships two entry points, like Projects 2–7.

**1. Async batch demo** — `npx ts-node project-8/main.test.ts`

Seeds a team (Alice, Bob) and three tasks, then runs a scripted 5-turn flow with deterministic timing. Watch the response on turn 1 appear under a second:

```
--- Turn 1 ---
You: Log that we moved the OAuth callback to next sprint and marked the API rework as done
  [queued: schedule_task_extraction]
Bot: On it — applying those updates now.
  [notify → demo-user-1] Applied 2 task updates — review?
```

Then a `setTimeout(4000)` pause — the background worker uses that time to parse and, on completion, `notify` pushes the one-line heads-up you see above. Turn 2 sees:

```
--- Turn 2 ---
You: What's the current state?
  [background results delivered]
  [reading: read_task_summary]
Bot: Just closed out API rework and pushed OAuth to next sprint. Alice has only Login page left...
```

Two signals, two audiences: the `[notify → …]` line is `notify` telling the human the worker just finished; the `[background results delivered]` line is `getPendingResults` handing Claude the structured result on the next turn. The specific changes in the reply come from the worker's parsing, not from the conversation history.

**2. The unified PM agent** — `npx ts-node project-8/main.ts`

Projects 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 in one REPL. Everything you had in Project 7, plus the async tools from Project 8. The startup banner prints the session ID, which is also the `userId` the queue uses. Try a sequence that mixes sync and async work:

```
PM Agent — projects 1+2+3+4+5+6+7+8 (session: a1b2c3d4, type 'quit' to exit)

You: I'm Alex, PM of Project Phoenix. Alice (backend), Bob (frontend).
  [routed -> general chat]
  -> memory_write({"key":"team_members",...})

You: Add a critical task: implement the OAuth callback handler for Alice
  [routed -> task creation]
  -> create_task({"title":"Implement OAuth callback handler","assignee":"alice","priority":"critical"})

You: Log that Alice finished the API rework, Bob pushed login page to review, and add a bug for intermittent 500s on signup
  [routed -> status update]
  -> schedule_task_extraction({"text":"Alice finished API rework..."})
Bot: On it — applying those updates now.
  [notify] Applied 3 task updates — review?

You: What's Alice's current workload?
  [background results delivered]
  [routed -> progress query]
  -> read_task_list({"assignee":"alice"})
Bot: I've applied those updates — API rework is done, signup bug logged. Alice currently has
     the OAuth callback (critical) and the signup bug (medium) ...
```

Turn 3 schedules bulk work and returns instantly. Turn 4 sees the completed work via the `[background results delivered]` line AND answers the user's actual question ("what's Alice's workload?") using `read_task_list`. That's the composition: async work happens in the background, sync work happens in the turn, compaction keeps the whole session coherent, and every tool from Projects 1–8 is available.

**New vs. Project 7:** Project 7 added infrastructure so conversations don't fall off the context cliff — you could talk forever without hitting a token wall. Project 8 adds concurrency so conversations don't have to wait for heavy work — you can ask for bulk updates or full reports and the agent responds instantly. Together they make the assistant feel genuinely continuous *and* responsive. That's the capstone: a PM assistant you could actually use across a whole workday without the medium ever getting in the way.

### Stretch goals

- Persist notifications as a queue so you can reconnect to a session and replay the pushes the user missed
- Handle task failures gracefully: if extraction fails, queue a clarification question (and include a failure-flavored notification)
- Priority queue: critical schedule items jump ahead of background reports
- Retry with exponential backoff on failure

---

## What's Next

After these 8 projects, you have hands-on experience with every pattern:

| Project | Pattern | Maps to PM App |
|---|---|---|
| 1. Task Manager | Tool-call loop + CRUD | Every sub-agent's tool execution |
| 2. Request Router | Classification + routing | Main agent intent detection |
| 3. Whiteboard Scanner | Vision + structured extraction | Meeting artifact → tasks |
| 4. PM Memory Bot | Cross-session persistence | Team & convention learning |
| 5. Sprint Planner | Orchestrator + sub-agents | Planning specialists |
| 6. Roadmap Generator | Extended thinking + evaluator | Multi-week project planning |
| 7. Standup Companion | Context compaction | Rolling team conversations |
| 8. Async PM Assistant | Fire-and-forget sub-agents | **The actual app architecture** |

Project 8 is the architecture. The composition:
- Project 8's fire-and-forget loop is the main conversation engine
- Project 2's router classifies intent inside the main agent's system prompt
- Project 3's extraction runs inside a background worker for whiteboard imports
- Project 4's memory persists team/convention/preference facts as Firestore docs
- Project 5's sprint planner runs inside a background worker triggered by planning requests
- Project 6's roadmap generator runs inside a background worker triggered by new-project requests
- Project 7's compaction keeps the main conversation within context limits
- The document store is your Firestore — same interface, ready to swap in production
