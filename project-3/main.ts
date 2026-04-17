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
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions as one tight sentence — what the task is about, not how to do it.
- Format notes as short skimmable lines with hyphen bullets ("- "). Never use markdown
  headers (#) or bold/italic syntax — those render as literal characters.
- If the user references a local image (photo, screenshot, whiteboard artifact, anything
  ending in .png/.jpg/.jpeg/.gif/.webp), use import_tasks_from_image with that path. It
  extracts every visible task and creates them in one step — don't ask the user to retype
  anything from the image.
- Images are expected to live in ./images/. When the user says something like "import
  whiteboard.jpg" or "scan the meeting photo", pass just the filename — the handler
  looks it up in ./images/ and fuzzy-matches close spellings, so you don't need to guess
  the exact path. If the tool returns \`candidates\` with no \`imported\` list, the name
  was ambiguous or the file wasn't found — relay the candidates to the user and ask which
  one they meant.`;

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
