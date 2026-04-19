import { db } from "../shared/store";
import type { Task, TeamMember } from "../shared/types";
import { planSprint } from "./planner";

async function main() {
  // Seed team
  await db.collection<TeamMember>("team").doc("alice").set({
    name: "Alice",
    role: "Backend Lead",
    email: "alice@example.com",
    capacity_hours_per_week: 35,
  });
  await db.collection<TeamMember>("team").doc("bob").set({
    name: "Bob",
    role: "Frontend Engineer",
    email: "bob@example.com",
    capacity_hours_per_week: 40,
  });
  await db.collection<TeamMember>("team").doc("carol").set({
    name: "Carol",
    role: "Designer",
    email: "carol@example.com",
    capacity_hours_per_week: 30,
  });

  // Seed backlog
  const now = new Date().toISOString();
  const seedTasks: Array<Partial<Task> & { title: string }> = [
    {
      title: "Implement OAuth callback handler",
      priority: "critical",
      due_date: "2026-04-24",
      assignee: "alice",
      estimated_hours: 12,
      tags: ["auth", "backend"],
      status: "todo",
    },
    {
      title: "Login page redesign",
      priority: "high",
      due_date: "2026-04-30",
      assignee: "bob",
      estimated_hours: 8,
      tags: ["auth", "frontend"],
      status: "todo",
    },
    {
      title: "OAuth UX flows (mockups)",
      priority: "high",
      due_date: "2026-04-22",
      assignee: "carol",
      estimated_hours: 10,
      tags: ["auth", "design"],
      status: "in_progress",
    },
    {
      title: "Session middleware refactor",
      priority: "high",
      assignee: "alice",
      estimated_hours: 16,
      tags: ["auth", "backend"],
      status: "todo",
    },
    {
      title: "Accessibility audit of dashboard",
      priority: "medium",
      assignee: "bob",
      estimated_hours: 12,
      tags: ["a11y"],
      status: "todo",
    },
    {
      title: "Dark mode theme",
      priority: "low",
      estimated_hours: 14,
      tags: ["frontend"],
      status: "todo",
    },
  ];
  for (const t of seedTasks) {
    await db.collection<Task>("tasks").add({
      ...t,
      status: t.status ?? "todo",
      priority: t.priority ?? "medium",
      created_at: now,
      updated_at: now,
    } as Task);
  }

  const { analysis, plan } = await planSprint(
    {
      request:
        "Plan a 2-week sprint starting next Monday, focus on finishing the auth work so we can ship.",
    },
    {
      onPhase: (phase, detail) => {
        switch (phase) {
          case "orchestrator":
            console.log("Phase 1: Orchestrator analyzing request...\n");
            break;
          case "delegating":
            console.log(`Delegating to: ${detail}\n`);
            console.log("Phase 2: Specialists working in parallel...\n");
            break;
          case "specialist_done":
            console.log(`  [${detail}]`);
            break;
          case "synthesizing":
            console.log("\nPhase 3: Synthesizing final sprint plan...\n");
            break;
        }
      },
    },
  );

  if (analysis) console.log(`Analysis: ${analysis}\n`);
  console.log("=".repeat(60));
  console.log("FINAL SPRINT PLAN");
  console.log("=".repeat(60));
  console.log(plan);
}

main();