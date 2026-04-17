import { db } from "../shared/store";
import type { Task } from "../shared/types";
import { createTask, addNoteToTask } from "../project-1/tasks";
import { extractFromText, extractFromImage } from "./extract";

async function importFromArtifact(description: string) {
  const result = await extractFromText(description);
  if (!result) {
    console.log("Failed to extract tasks");
    return;
  }

  console.log(`\nSource: ${result.source_description}`);
  console.log(`Confidence: ${result.confidence}`);
  if (result.caveats) console.log(`Caveats: ${result.caveats}`);
  console.log(`\nExtracted ${result.tasks.length} tasks:\n`);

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

    // If there are notes visible on the artifact, attach them as a task note
    if (task.notes) {
      await addNoteToTask({
        task_id: created.id,
        content: task.notes,
        author: "artifact_import",
      });
    }

    console.log(
      `  [${created.id}] ${task.title} ` +
        `${task.assignee ? `→ ${task.assignee}` : ""} ` +
        `${task.due_date ? `(due ${task.due_date})` : ""} ` +
        `[${task.priority ?? "medium"}]`,
    );
  }
}

async function main() {
  // Example 1: Handwritten TODO list on a whiteboard
  await importFromArtifact(
    `A handwritten whiteboard with three columns labeled TO DO, DOING, DONE.
    In TO DO:
    - "Fix login bug (URGENT - Alice)" with a red underline
    - "Update API docs" with "Bob" written next to it
    - "Refactor auth middleware" with "two stars (high priority) by Friday" next to it
    In DOING:
    - "Design new onboarding flow (Carol)"
    In DONE:
    - "Set up CI pipeline"`,
  );

  // Example 2: Sticky notes from a planning session
  await importFromArtifact(
    `A photograph of a corkboard covered in colored sticky notes.
    Yellow sticky notes (backlog):
    - "Search filter on dashboard"
    - "Dark mode toggle"
    Pink sticky notes (this sprint):
    - "Fix memory leak in worker - CRITICAL - Dave"
    - "Migrate to new logging library"
    Green sticky notes (nice to have):
    - "Add keyboard shortcuts"`,
  );

  // Show the resulting tasks in the database
  const all = await db.collection<Task>("tasks").get();
  console.log(`\n=== Total tasks in database: ${all.docs.length} ===`);
}

main();