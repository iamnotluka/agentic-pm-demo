import Anthropic from "@anthropic-ai/sdk";

export const importTasksFromImageTool: Anthropic.Tool = {
  name: "import_tasks_from_image",
  description:
    "Extract tasks from a local image file (whiteboard, sticky notes, handwritten TODO list, " +
    "or screenshot of meeting notes) and create each one as a task in the store. Use this when " +
    "the user references a local image and asks to import, extract, or scan tasks from it. " +
    "Returns the list of created task IDs plus any caveats from the vision step. " +
    "If the tool returns `candidates`, the name was ambiguous or not found — surface the list " +
    "to the user and ask which one they meant.",
  input_schema: {
    type: "object" as const,
    properties: {
      image_path: {
        type: "string",
        description:
          "Image file reference. By convention, images live in ./images/ — you can pass just " +
          "a filename (e.g. 'whiteboard.jpg') and the handler will look there. A full path " +
          "(./my-folder/pic.png) also works. Fuzzy matching is applied inside ./images/, so " +
          "close spellings resolve. Supported formats: PNG, JPEG, GIF, WebP. Max 5MB.",
      },
    },
    required: ["image_path"],
  },
};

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
            status: {
              type: "string",
              enum: ["todo", "in_progress", "review", "blocked", "done"],
              description:
                "Inferred from visual context — DONE column / strikethrough / check mark -> done; " +
                "DOING or IN PROGRESS column -> in_progress; REVIEW column -> review; anything " +
                "marked blocked -> blocked; everything else -> todo.",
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