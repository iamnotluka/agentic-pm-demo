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
  to find it, then act on the correct ID.
- Never trust a task ID the user types verbatim. Task IDs are case-sensitive hex strings
  and the underlying filesystem may silently treat mismatched case as the same file,
  corrupting data. Always resolve the real ID first via get_task (by title) or list_tasks
  before calling update_task, delete_task, or add_note_to_task. Only pass IDs returned
  by a prior tool call — not IDs the user mentions in chat.
- Format descriptions and notes for a human reader, not as a dump of the user's raw words.
  * Descriptions: one tight sentence or two — what the task is about, not how to do it.
    No headers, no bullets, no trailing punctuation flourishes. Think subtitle, not essay.
  * Notes: short, skimmable, and structured. Use plain line breaks to separate thoughts,
    and hyphen bullets ("- ") for lists of items, steps, or decisions. No markdown
    headers (#) or bold/italic syntax — those render as literal characters. Prefer two
    short lines over one long one. If the user rambles, tighten the note; don't just
    paste it in.`;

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
        if (input.toLowerCase() === 'quit') break;
        const reply = await runTurn(input, history, {
            tools,
            dispatcher,
            system: SYSTEM,
            onToolCall: (name, args) => {
                console.log(`  -> ${name}(${JSON.stringify(args)})`)
            }
        });
        console.log(`Bot: ${reply}\n`);
    }

    rl.close();
}

main();