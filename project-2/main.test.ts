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