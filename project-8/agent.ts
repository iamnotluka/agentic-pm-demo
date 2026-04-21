import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import type { Task, Project, TeamMember } from "../shared/types";
import { enqueue, getCompleted, markConsumed } from "../shared/task-queue";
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
  if (summary) return { done: true, queue_id: id, summary };
  return { queued: true, queue_id: id };
}

export async function scheduleProgressReport(_input: {}, userId: string) {
  const id = await enqueue(userId, "progress_report", {});
  const summary = await processTaskWithDeadline(id, RACE_DEADLINE_MS);
  if (summary) return { done: true, queue_id: id, summary };
  return { queued: true, queue_id: id };
}

export async function scheduleRoadmapGeneration(
  input: { brief: string; max_iterations?: number },
  userId: string,
) {
  const id = await enqueue(userId, "generate_roadmap", { ...input });
  processTask(id).catch(() => {}); // fire-and-forget
  return { queued: true, queue_id: id };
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

export async function createTeamMember(input: {
  id: string;
  name: string;
  role: string;
  email: string;
  capacity_hours_per_week?: number;
}) {
  const team = db.collection<TeamMember>("team");
  const existing = await team.doc(input.id).get();
  if (existing.exists) {
    return {
      error: `Team member "${input.id}" already exists — use update_team_member to change fields`,
    };
  }
  const member: TeamMember = {
    name: input.name,
    role: input.role,
    email: input.email,
    capacity_hours_per_week: input.capacity_hours_per_week,
  };
  await team.doc(input.id).set(member);
  return { status: "created", id: input.id, member };
}

export async function updateTeamMember(input: {
  id: string;
  name?: string;
  role?: string;
  email?: string;
  capacity_hours_per_week?: number;
}) {
  const team = db.collection<TeamMember>("team");
  const { id, ...fields } = input;
  const snap = await team.doc(id).get();
  if (!snap.exists) return { error: `Team member "${id}" not found` };
  const updates = Object.fromEntries(
    Object.entries(fields).filter(([_, v]) => v !== undefined),
  ) as Partial<TeamMember>;
  await team.doc(id).update(updates);
  const updated = await team.doc(id).get();
  return { status: "updated", id, member: updated.data() };
}

export async function deleteTeamMember(input: { id: string }) {
  const team = db.collection<TeamMember>("team");
  const snap = await team.doc(input.id).get();
  if (!snap.exists) return { error: `Team member "${input.id}" not found` };
  await team.doc(input.id).delete();
  return { status: "deleted", id: input.id, member: snap.data() };
}

export async function deleteRoadmap(
  input: { name?: string; project_id?: string },
) {
  const projects = db.collection<Project>("projects");

  if (input.project_id) {
    const doc = await projects.doc(input.project_id).get();
    if (!doc.exists) {
      return { deleted: false, reason: `No roadmap with id ${input.project_id}` };
    }
    const name = doc.data()!.name;
    await projects.doc(input.project_id).delete();
    return { deleted: true, project_id: input.project_id, name };
  }

  if (!input.name) {
    return { deleted: false, reason: "Must provide project_id or name" };
  }

  const all = await projects.get();
  const query = input.name.toLowerCase();
  const matches = all.docs.filter((d) =>
    d.data()!.name.toLowerCase().includes(query),
  );

  if (matches.length === 0) {
    return { deleted: false, reason: `No roadmap matching "${input.name}"` };
  }
  if (matches.length > 1) {
    return {
      deleted: false,
      reason: `Multiple roadmaps match "${input.name}" — ask the user which one`,
      candidates: matches.map((m) => ({ project_id: m.id, name: m.data()!.name })),
    };
  }
  const match = matches[0];
  await projects.doc(match.id).delete();
  return { deleted: true, project_id: match.id, name: match.data()!.name };
}

export async function listRoadmaps(_input: {}) {
  const all = await db.collection<Project>("projects").get();
  return all.docs.map((d) => ({ project_id: d.id, ...d.data()! }));
}

export async function updateRoadmap(input: {
  project_id: string;
  name?: string;
  description?: string;
  status?: Project["status"];
  owner?: string;
}) {
  const { project_id, ...fields } = input;
  const projects = db.collection<Project>("projects");
  const snap = await projects.doc(project_id).get();
  if (!snap.exists) return { error: `No roadmap with id ${project_id}` };
  const updates = Object.fromEntries(
    Object.entries(fields).filter(([_, v]) => v !== undefined),
  );
  if (Object.keys(updates).length === 0) return { error: "No fields to update" };
  await projects.doc(project_id).update(updates as Partial<Project>);
  const updated = await projects.doc(project_id).get();
  return { status: "updated", project_id, roadmap: updated.data() };
}

// --- Tool schemas ---

export const scheduleTaskExtractionTool: Anthropic.Tool = {
  name: "schedule_task_extraction",
  description:
    "Queue a natural-language PM instruction for a background worker to parse and apply. " +
    "Use this for bulk or multi-change instructions (e.g. 'mark X done, move Y to next " +
    "sprint, add a bug for the 500s'). For a SINGLE precise task operation, use " +
    "create_task / update_task / delete_task directly. " +
    "Returns EITHER { done: true, queue_id, summary } if the worker finished fast enough " +
    "to race back in-turn — confirm the changes naturally using the summary — OR " +
    "{ queued: true, queue_id } if it's still running — reply 'on it — applying those " +
    "updates now' and the user will see the result via a push notification shortly after. " +
    "queue_id refers to the task_queue/{id} doc, NOT a task or project ID.",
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
    "Returns { done, queue_id, summary } if it finished fast, or { queued, queue_id } " +
    "if still running — same shapes as schedule_task_extraction.",
  input_schema: { type: "object" as const, properties: {} },
};

export const scheduleRoadmapGenerationTool: Anthropic.Tool = {
  name: "schedule_roadmap_generation",
  description:
    "Fire-and-forget. Queue a multi-week project roadmap for a background worker to " +
    "generate via extended thinking + evaluator loop. Returns INSTANTLY with a queue ID " +
    "({ queued: true, queue_id }); reply to the user with 'on it — drafting now' and do " +
    "NOT wait. The worker saves the roadmap as a projects/{id} document and notifies on " +
    "completion — the project_id arrives later via [BACKGROUND RESULTS] and is a " +
    "different ID namespace from queue_id. Use this whenever the user asks for a project " +
    "plan, multi-week roadmap, launch plan, MVP schedule, or a fresh initiative. Do NOT " +
    "use for 1-2 week sprint allocation — that stays on plan_sprint.",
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

export const createTeamMemberTool: Anthropic.Tool = {
  name: "create_team_member",
  description:
    "Add a new team member to the roster. The id is a short lowercase slug " +
    "(e.g. 'alice', 'bob', 'carol_m') derived from the person's name. Must be " +
    "unique — if it already exists, returns an error and you should use " +
    "update_team_member instead. capacity_hours_per_week is optional but " +
    "improves plan_sprint's capacity analysis.",
  input_schema: {
    type: "object" as const,
    properties: {
      id: {
        type: "string",
        description:
          "Short lowercase slug (e.g. 'alice'). Derive from the name; must be unique.",
      },
      name: { type: "string", description: "Display name (e.g. 'Alice Chen')" },
      role: {
        type: "string",
        description: "Role (e.g. 'Backend Engineer', 'Designer')",
      },
      email: { type: "string" },
      capacity_hours_per_week: {
        type: "number",
        description: "Optional. Weekly capacity in hours — used by plan_sprint.",
      },
    },
    required: ["id", "name", "role", "email"],
  },
};

export const updateTeamMemberTool: Anthropic.Tool = {
  name: "update_team_member",
  description:
    "Update fields on an existing team member. Only the fields you pass are " +
    "changed. If you don't know the id, call read_team_roster first.",
  input_schema: {
    type: "object" as const,
    properties: {
      id: { type: "string", description: "Team member id (e.g. 'alice')" },
      name: { type: "string" },
      role: { type: "string" },
      email: { type: "string" },
      capacity_hours_per_week: { type: "number" },
    },
    required: ["id"],
  },
};

export const deleteTeamMemberTool: Anthropic.Tool = {
  name: "delete_team_member",
  description:
    "Remove a team member from the roster. Does NOT reassign their existing " +
    "tasks — before deleting, call read_task_list with their id as assignee " +
    "and warn the user if they have active work.",
  input_schema: {
    type: "object" as const,
    properties: {
      id: { type: "string", description: "Team member id (e.g. 'alice')" },
    },
    required: ["id"],
  },
};

export const deleteRoadmapTool: Anthropic.Tool = {
  name: "delete_roadmap",
  description:
    "Delete a roadmap (projects/{id} document). Pass either the exact project_id OR a " +
    "name fragment to fuzzy-match (case-insensitive substring). If multiple roadmaps " +
    "match the name, returns { candidates: [...] } without deleting — relay the list " +
    "to the user and ask which one they meant. Use when the user says 'delete the " +
    "roadmap for X', 'remove the MVP plan', 'scrap the Q3 launch project'.",
  input_schema: {
    type: "object" as const,
    properties: {
      name: {
        type: "string",
        description:
          "Roadmap name or partial match (case-insensitive). Prefer this when the user " +
          "refers to the roadmap by name.",
      },
      project_id: {
        type: "string",
        description:
          "Exact project ID (short hex string as returned by schedule_roadmap_generation).",
      },
    },
  },
};

export const listRoadmapsTool: Anthropic.Tool = {
  name: "list_roadmaps",
  description:
    "List all roadmaps (projects/{id} documents) with their project_id, name, " +
    "description, status, owner, and dates. Use BEFORE delete_roadmap or update_roadmap " +
    "when the user wants to act on roadmaps by description (\"delete the old one\", " +
    "\"rename the MVP\", \"show me what we have\").",
  input_schema: { type: "object" as const, properties: {} },
};

export const updateRoadmapTool: Anthropic.Tool = {
  name: "update_roadmap",
  description:
    "Rename a roadmap or update its description/status/owner. Requires the exact " +
    "project_id (call list_roadmaps first if you don't have it — the initial doc name " +
    "is auto-derived from the brief's first line and usually needs cleanup). Only the " +
    "fields you pass are changed.",
  input_schema: {
    type: "object" as const,
    properties: {
      project_id: { type: "string", description: "Exact project ID (from list_roadmaps)" },
      name: { type: "string", description: "New name (short, human-readable)" },
      description: { type: "string" },
      status: {
        type: "string",
        enum: ["planning", "active", "on_hold", "completed"],
      },
      owner: { type: "string" },
    },
    required: ["project_id"],
  },
};