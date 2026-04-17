import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";

const memories = db.collection("memories");

export async function memoryRead(input: { key?: string }): Promise<string> {
  if (input.key) {
    const snap = await memories.doc(input.key).get();
    if (snap.exists) return JSON.stringify(snap.data(), null, 2);
    return `No memory: ${input.key}`;
  }
  const all = await memories.get();
  if (all.empty) return "No memories stored yet.";
  return all.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return `- ${d.id}: ${(data.summary as string) ?? JSON.stringify(data).slice(0, 80)}`;
    })
    .join("\n");
}

export async function memoryWrite(input: {
  key: string;
  content: Record<string, unknown>;
  summary: string;
}): Promise<string> {
  await memories.doc(input.key).set({
    ...input.content,
    summary: input.summary,
    updated_at: new Date().toISOString(),
  });
  return `Saved memory: ${input.key}`;
}

export async function memoryUpdate(input: {
  key: string;
  fields: Record<string, unknown>;
}): Promise<string> {
  const snap = await memories.doc(input.key).get();
  if (!snap.exists) return `No memory: ${input.key}`;
  await memories.doc(input.key).update({
    ...input.fields,
    updated_at: new Date().toISOString(),
  });
  return `Updated memory: ${input.key}`;
}

export async function memoryDelete(input: { key: string }): Promise<string> {
  await memories.doc(input.key).delete();
  return `Deleted memory: ${input.key}`;
}

export const memoryTools: Anthropic.Tool[] = [
  {
    name: "memory_read",
    description:
      "Read a specific memory by key, or list all memories if no key given. " +
      "ALWAYS call this at the start of a conversation to see what you know.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: {
          type: "string",
          description:
            "Memory key (e.g. 'team_members', 'project_conventions'). Omit to list all.",
        },
      },
    },
  },
  {
    name: "memory_write",
    description:
      "Save a new memory document. Use to remember team info, project conventions, " +
      "user preferences, or recurring themes. Do NOT use for task data — " +
      "tasks belong in the tasks collection, not memory.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: {
          type: "string",
          description:
            "Memory key. Conventions: 'team_members', 'project_conventions', 'user_preferences', 'recurring_themes'",
        },
        content: { type: "object", description: "Structured data to remember" },
        summary: { type: "string", description: "One-line summary of this memory" },
      },
      required: ["key", "content", "summary"],
    },
  },
  {
    name: "memory_update",
    description: "Merge specific fields into an existing memory document.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: { type: "string" },
        fields: { type: "object", description: "Fields to merge in" },
      },
      required: ["key", "fields"],
    },
  },
  {
    name: "memory_delete",
    description: "Delete a memory document that's no longer relevant.",
    input_schema: {
      type: "object" as const,
      properties: { key: { type: "string" } },
      required: ["key"],
    },
  },
];