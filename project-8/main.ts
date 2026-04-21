import { createInterface } from "readline/promises";
import { cursorTo, clearLine } from "node:readline";
import { runTurn } from "../shared/tool-loop";
import { classifyCot } from "../project-2/classifiers";
import { CompactingChat } from "../project-7/session";
import { getPendingResults } from "./agent";
import { setNotifier } from "./notifier";
import { tools, buildSystem, buildDispatcher } from "./agent-core";

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const chat = new CompactingChat();
  const userId = chat.sessionId;

  const dispatcher = buildDispatcher(userId, {
    onPlanSprintPhase: (phase, detail) => {
      const label = detail ? `${phase}: ${detail}` : phase;
      console.log(`     [plan_sprint] ${label}`);
    },
  });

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
