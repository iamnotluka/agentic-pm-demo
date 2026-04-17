import { db } from '../shared/store';
import type { Task, Note } from '../shared/types';

const tasks = db.collection<Task>("tasks");

function now(): string {
    return new Date().toISOString();
}

export async function createTask(input: {
    title: string;
    description?: string;
    status?: Task["status"];
    priority?: Task["priority"];
    due_date?: string;
    assignee?: string;
    project_id?: string;
    tags?: string[];
    estimated_hours?: number;
}) {
    const status = input.status ?? "todo";
    const task: Task = {
        title: input.title,
        description: input.description,
        status,
        priority: input.priority ?? "medium",
        due_date: input.due_date,
        assignee: input.assignee,
        project_id: input.project_id,
        tags: input.tags,
        estimated_hours: input.estimated_hours,
        created_at: now(),
        updated_at: now(),
        completed_at: status === "done" ? now() : undefined,
    };

    const ref = await tasks.add(task);
    return { id: ref.id, status: "created", task };
}

export async function getTask(input: { task_id?: string, title?: string }) {
    if (input.task_id) {
        const snap = await tasks.doc(input.task_id).get();
        if (snap.exists) return { id: snap.id, ...snap.data() };
    }

    if (input.title) {
        const all = await tasks.get();
        const match = all.docs.find((d) =>
            d.data()!.title.toLowerCase().includes(input.title!.toLowerCase())
        );

        if (match) return { id: match.id, ...match.data() };
    }

    return { error: "Task not found" };
}


export async function updateTask(input: {
    task_id: string;
    title?: string;
    description?: string;
    status?: Task["status"],
    priority?: Task["priority"];
    due_date?: string;
    assignee?: string;
    project_id?: string;
}) {
    const { task_id, ...fields } = input;

    const snap = await tasks.doc(task_id).get();

    if (!snap.exists) return { error: "Task not found" };

    const updates = Object.fromEntries(
        Object.entries(fields).filter(([_, v]) => v !== undefined)
    )

    if (updates.status === 'done') {
        (updates as Partial<Task>).completed_at = now();
    }

    (updates as Partial<Task>).updated_at = now();

    await tasks.doc(task_id).update(updates as Partial<Task>);
    const updated = await tasks.doc(task_id).get();
    return { status: "updated", task: updated.data() };
}

export async function deleteTask(input: { task_id: string }) {
    const snap = await tasks.doc(input.task_id).get();
    if (!snap.exists) return { error: "Task not found" };
    await tasks.doc(input.task_id).delete();
    return { status: "deleted", task: snap.data() };
}

export async function listTasks(input: {
    status?: Task["status"];
    assignee?: string;
    due_before?: string;
}) {
    const all = await tasks.get();
    let results = all.docs.map((d) => ({ id: d.id, ...d.data()! }));

    if (input.status) results = results.filter((t) => t.status === input.status);
    if (input.assignee) results = results.filter((t) => t.assignee === input.assignee);
    if (input.due_before) {
        results = results.filter((t) => t.due_date && t.due_date <= input.due_before!);
    }

    return results;    
}

export async function addNoteToTask(input: {
  task_id: string;
  content: string;
  author?: string;
}) {
  const snap = await tasks.doc(input.task_id).get();
  if (!snap.exists) return { error: "Task not found" };

  const notes = db.collection<Note>(`tasks/${input.task_id}/notes`);
  const ref = await notes.add({
    content: input.content,
    author: input.author ?? "user",
    created_at: now(),
  });

  await tasks.doc(input.task_id).update({ updated_at: now() });

  return { status: "note_added", note_id: ref.id, content: input.content };
}