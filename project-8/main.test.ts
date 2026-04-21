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