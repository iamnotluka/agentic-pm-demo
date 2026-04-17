import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "fs";
import { client, MODEL } from "../shared/client";
import { taskExtractionTool } from "./tools";

interface ExtractedTask {
  title: string;
  description?: string;
  priority?: "low" | "medium" | "high" | "critical";
  due_date?: string;
  assignee?: string;
  tags?: string[];
  notes?: string;
}

interface ExtractionResult {
  source_description: string;
  tasks: ExtractedTask[];
  confidence: "high" | "medium" | "low";
  caveats?: string;
}

function extractToolInput(response: Anthropic.Message): ExtractionResult | null {
  const toolBlock = response.content.find(
    (b): b is Anthropic.ToolUseBlock =>
      b.type === "tool_use" && b.name === "extract_tasks_from_image",
  );
  return toolBlock ? (toolBlock.input as ExtractionResult) : null;
}

const ROLE_PROMPT =
  "You are an expert project manager reviewing a meeting artifact. " +
  "Your job is to extract EVERY actionable task visible. For each task, look for:\n" +
  "- Assignees: names written next to or under the task\n" +
  "- Deadlines: dates, days of the week, or urgency words (urgent, ASAP)\n" +
  "- Priority signals: stars (⭐), underlines, exclamation marks, red color, ALL CAPS\n" +
  "- Tags: column headers, color groups, or categories\n" +
  "- Context: supporting text or arrows connecting tasks\n\n" +
  "Before extracting, think step by step about what you see: layout, groupings, " +
  "visual hierarchy. Then use the extract_tasks_from_image tool to record every task.\n\n" +
  `Today's date is ${new Date().toISOString().split("T")[0]} — use this to resolve ` +
  "relative dates (like 'Friday' or 'next week') to absolute ISO dates.";

export async function extractFromImage(imagePath: string): Promise<ExtractionResult | null> {
  const imageData = readFileSync(imagePath).toString("base64");
  const ext = imagePath.split(".").pop()?.toLowerCase();
  const mediaType = ext === "png" ? "image/png" : "image/jpeg";

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    tools: [taskExtractionTool],
    tool_choice: { type: "tool", name: "extract_tasks_from_image" },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: mediaType, data: imageData },
          },
          { type: "text", text: ROLE_PROMPT },
        ],
      },
    ],
  });

  return extractToolInput(response);
}

export async function extractFromText(description: string): Promise<ExtractionResult | null> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    tools: [taskExtractionTool],
    tool_choice: { type: "tool", name: "extract_tasks_from_image" },
    messages: [
      {
        role: "user",
        content:
          `${ROLE_PROMPT}\n\nIn this case, you don't have an image — you have this text ` +
          `description of what's on the artifact. Extract tasks from this description: "${description}"`,
      },
    ],
  });

  return extractToolInput(response);
}