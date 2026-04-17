import Anthropic from "@anthropic-ai/sdk";

export const tools: Anthropic.Tool[] = [
  {
    name: "create_task",
    description:
      "Create a new task. Use when the user wants to add, create, or log a new task.",
    input_schema: {
      type: "object" as const,
      properties: {
        title: { type: "string", description: "Short task title" },
        description: { type: "string", description: "Longer description of the task" },
        priority: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
          description: "Task priority (defaults to medium)",
        },
        due_date: {
          type: "string",
          description:
            "ISO date (YYYY-MM-DD). Convert relative dates like 'Friday' or 'next week' to absolute dates before passing.",
        },
        assignee: { type: "string", description: "Name or ID of the assignee" },
        project_id: { type: "string", description: "ID of the parent project" },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Tags like 'bug', 'frontend', 'auth'",
        },
        estimated_hours: { type: "number", description: "Estimated hours to complete" },
      },
      required: ["title"],
    },
  },
  {
    name: "get_task",
    description: "Look up a task by ID or title (partial match).",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string", description: "The task's unique ID" },
        title: { type: "string", description: "Search by title (partial match)" },
      },
    },
  },
  {
    name: "update_task",
    description:
      "Update fields on an existing task. Use to change status, priority, due date, or assignee.",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string", description: "The task's unique ID" },
        title: { type: "string" },
        description: { type: "string" },
        status: {
          type: "string",
          enum: ["todo", "in_progress", "review", "blocked", "done"],
        },
        priority: { type: "string", enum: ["low", "medium", "high", "critical"] },
        due_date: { type: "string", description: "ISO date (YYYY-MM-DD)" },
        assignee: { type: "string" },
        project_id: { type: "string" },
      },
      required: ["task_id"],
    },
  },
  {
    name: "delete_task",
    description: "Delete a task by ID.",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string", description: "The task's unique ID" },
      },
      required: ["task_id"],
    },
  },
  {
    name: "list_tasks",
    description:
      "List tasks, optionally filtered by status, assignee, or due-before date.",
    input_schema: {
      type: "object" as const,
      properties: {
        status: {
          type: "string",
          enum: ["todo", "in_progress", "review", "blocked", "done"],
        },
        assignee: { type: "string" },
        due_before: {
          type: "string",
          description:
            "ISO date (YYYY-MM-DD). Returns tasks due on or before this date.",
        },
      },
    },
  },
  {
    name: "add_note_to_task",
    description:
      "Add a note to a task. Notes are stored in a subcollection on the task.",
    input_schema: {
      type: "object" as const,
      properties: {
        task_id: { type: "string" },
        content: { type: "string", description: "The note content" },
        author: { type: "string", description: "Who wrote the note (defaults to 'user')" },
      },
      required: ["task_id", "content"],
    },
  },
];