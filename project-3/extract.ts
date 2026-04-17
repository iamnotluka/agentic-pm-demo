import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { client, MODEL } from "../shared/client";
import { createTask, addNoteToTask } from "../project-1/tasks";
import { taskExtractionTool } from "./tools";

const IMAGES_DIR = "./images";
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp)$/i;

function stemOf(name: string): string {
  return name.toLowerCase().replace(/\.[^.]+$/, "");
}

type ResolvedPath =
  | { ok: true; path: string; note?: string }
  | { ok: false; error: string; candidates?: string[] };

function resolveImagePath(raw: string): ResolvedPath {
  if (existsSync(raw)) return { ok: true, path: raw };

  const basename = raw.split(/[\\/]/).pop() ?? raw;
  const direct = join(IMAGES_DIR, basename);
  if (existsSync(direct)) {
    return {
      ok: true,
      path: direct,
      note: raw === direct ? undefined : `resolved to ${direct}`,
    };
  }

  if (!existsSync(IMAGES_DIR)) {
    return {
      ok: false,
      error: `No ./images/ folder found. Create it and drop the image in there, or pass a full path.`,
    };
  }

  const entries = readdirSync(IMAGES_DIR).filter((f) => IMAGE_EXT_RE.test(f));
  if (entries.length === 0) {
    return { ok: false, error: `./images/ is empty — nothing to import.` };
  }

  const target = stemOf(basename);
  const matches = entries.filter((e) => {
    const s = stemOf(e);
    return s.includes(target) || target.includes(s);
  });

  if (matches.length === 1) {
    return {
      ok: true,
      path: join(IMAGES_DIR, matches[0]),
      note: `fuzzy-matched "${basename}" -> ${matches[0]} in ${IMAGES_DIR}`,
    };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      error: `Ambiguous image name "${basename}". Multiple matches in ${IMAGES_DIR}: ${matches.join(", ")}. Ask the user which one.`,
      candidates: matches,
    };
  }
  return {
    ok: false,
    error: `No image matching "${basename}" in ${IMAGES_DIR}. Available: ${entries.join(", ")}.`,
    candidates: entries,
  };
}

interface ExtractedTask {
  title: string;
  description?: string;
  status?: "todo" | "in_progress" | "review" | "blocked" | "done";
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
  "- Priority signals: stars, underlines, exclamation marks, red color, ALL CAPS\n" +
  "- Status signals: columns labeled TO DO / DOING / IN PROGRESS / REVIEW / DONE; " +
  "strikethroughs and check marks mean done; 'blocked' annotations or red X mean blocked. " +
  "If the artifact has no columns and no other status cues, default to todo.\n" +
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

export async function importTasksFromImage(input: { image_path: string }) {
  const resolved = resolveImagePath(input.image_path);
  if (!resolved.ok) {
    return { error: resolved.error, candidates: resolved.candidates };
  }

  const result = await extractFromImage(resolved.path);
  if (!result) {
    return { error: `Failed to extract tasks from ${resolved.path}` };
  }

  const imported: {
    id: string;
    title: string;
    priority: string;
    assignee?: string;
    due_date?: string;
  }[] = [];

  for (const task of result.tasks) {
    const created = await createTask({
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      due_date: task.due_date,
      assignee: task.assignee,
      tags: task.tags,
    });
    if (task.notes) {
      await addNoteToTask({
        task_id: created.id,
        content: task.notes,
        author: "artifact_import",
      });
    }
    imported.push({
      id: created.id,
      title: task.title,
      priority: task.priority ?? "medium",
      assignee: task.assignee,
      due_date: task.due_date,
    });
  }

  return {
    resolved_path: resolved.path,
    resolution_note: resolved.note,
    source: result.source_description,
    confidence: result.confidence,
    caveats: result.caveats,
    count: imported.length,
    imported,
  };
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