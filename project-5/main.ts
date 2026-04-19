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