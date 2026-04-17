import { client, HAIKU } from "../shared/client";
import { CATEGORIES, FEW_SHOT_EXAMPLES } from "./categories";

function extractCategory(text: string): string {
  const match = text.match(/<category>\s*([^<]*)/);
  if (match) return match[1].trim();
  return text.trim();
}

export async function classifySimple(message: string): Promise<string> {
  const response = await client.messages.create({
    model: HAIKU,
    max_tokens: 100,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `Classify this message into one of these categories:\n${CATEGORIES}\n\nMessage: "${message}"\n\nRespond with ONLY the category label — no preamble, no punctuation, no explanation.`,
      },
    ],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text.trim() : "";
}

export async function classifyFewShot(message: string): Promise<string> {
  const response = await client.messages.create({
    model: HAIKU,
    max_tokens: 100,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `Classify this message into one of these categories:\n${CATEGORIES}\n\nUse these examples as reference:\n${FEW_SHOT_EXAMPLES}\n\nMessage: "${message}"\n\nRespond with ONLY the category label — no preamble, no punctuation, no explanation.`,
      },
    ],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text.trim() : "";
}

export async function classifyCot(message: string): Promise<string> {
  const response = await client.messages.create({
    model: HAIKU,
    max_tokens: 400,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `Classify this message into one of these categories:\n${CATEGORIES}\n\nUse these examples as reference:\n${FEW_SHOT_EXAMPLES}\n\nMessage: "${message}"\n\nFirst reason step-by-step about which category fits best, then give your answer.\nOutput ONLY the following XML — no preamble, no trailing text:\n\n<response>\n    <reasoning>Your step-by-step analysis</reasoning>\n    <category>The category label</category>\n</response>`,
      },
    ],
    stop_sequences: ["</category>"],
  });

  const block = response.content[0];
  if (block.type !== "text") return "";
  return extractCategory(block.text);
}