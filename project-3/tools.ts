import Anthropic from "@anthropic-ai/sdk";

export const taskExtractionTool: Anthropic.Tool = {
  name: "extract_tasks_from_image",
  description:
    "Extracts actionable tasks from an image of a whiteboard, sticky notes, " +
    "meeting notes, or handwritten TODO list.",
  input_schema: {
    type: "object" as const,
    properties: {
      source_description: {
        type: "string",
        description: "What kind of artifact this is (whiteboard, sticky notes, etc.)",
      },
      tasks: {
        type: "array",
        description: "All actionable tasks identified in the image",
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short task title" },
            description: {
              type: "string",
              description: "Longer description if context is visible",
            },
            priority: {
              type: "string",
              enum: ["low", "medium", "high", "critical"],
              description: "Inferred from visual cues (stars, colors, underlines)",
            },
            due_date: {
              type: "string",
              description: "ISO date if a deadline is visible, otherwise omit",
            },
            assignee: {
              type: "string",
              description: "Name if written next to the task, otherwise omit",
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Tags inferred from visual grouping (column headers, color)",
            },
            notes: {
              type: "string",
              description: "Any supporting context visible near this task",
            },
          },
          required: ["title"],
        },
      },
      confidence: {
        type: "string",
        enum: ["high", "medium", "low"],
        description: "How confident you are in the extraction",
      },
      caveats: {
        type: "string",
        description: "Anything unreadable, ambiguous, or potentially missed",
      },
    },
    required: ["source_description", "tasks", "confidence"],
  },
};