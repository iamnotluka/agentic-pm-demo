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