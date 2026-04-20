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