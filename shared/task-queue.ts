import { db } from "../shared/store";

export interface QueuedTask {
  id?: string;
  type: "extract_tasks" | "sprint_reorg" | "progress_report" | "generate_roadmap";
  status: "pending" | "running" | "done" | "failed" | "consumed";
  input: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: string;
  user_id: string;
  created_at: string;
  completed_at?: string;
}

const queue = db.collection<QueuedTask>("task_queue");

export async function enqueue(
  userId: string,
  type: QueuedTask["type"],
  input: Record<string, unknown>,
): Promise<string> {
  const ref = await queue.add({
    type,
    status: "pending",
    input,
    user_id: userId,
    created_at: new Date().toISOString(),
  });
  return ref.id;
}

export async function claim(taskId: string): Promise<QueuedTask | null> {
  const snap = await queue.doc(taskId).get();
  if (!snap.exists || snap.data()!.status !== "pending") return null;
  await queue.doc(taskId).update({ status: "running" });
  return { id: snap.id, ...snap.data()! };
}

export async function complete(
  taskId: string,
  result: Record<string, unknown>,
): Promise<void> {
  await queue.doc(taskId).update({
    status: "done",
    result,
    completed_at: new Date().toISOString(),
  });
}

export async function fail(taskId: string, error: string): Promise<void> {
  await queue.doc(taskId).update({
    status: "failed",
    error,
    completed_at: new Date().toISOString(),
  });
}

export async function getCompleted(userId: string): Promise<QueuedTask[]> {
  const all = await queue.get();
  return all.docs
    .map((d) => ({ id: d.id, ...d.data()! }))
    .filter((t) => t.user_id === userId && t.status === "done" && t.result);
}

export async function markConsumed(taskId: string): Promise<void> {
  await queue.doc(taskId).update({ status: "consumed" });
}