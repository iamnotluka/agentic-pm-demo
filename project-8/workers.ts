import Anthropic from "@anthropic-ai/sdk";
import { client } from "../shared/client";
import { db } from "../shared/store";
import type { Task } from "../shared/types";
import { claim, complete, fail, markConsumed, QueuedTask } from "../shared/task-queue";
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
// never waits (e.g. roadmap generation — always slow).
export async function processTask(taskId: string): Promise<void> {
  const task = await claim(taskId);
  if (!task) return;
  const notification = await runClaimedTask(task);
  if (notification) notify(task.user_id, notification);
}

// Race-with-deadline: claim and run; if the task finishes within `timeoutMs`,
// return the notification string (marked consumed so it won't re-surface as a
// [BACKGROUND RESULTS] line on the next turn, and no [notify] line fires —
// the caller returns the result synchronously to Claude). If it times out,
// return null and let the task finish in the background, notifying on done.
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