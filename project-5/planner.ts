import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import type { Task, TeamMember } from "../shared/types";
import { llmCall, SPECIALISTS } from "./agents";

function parseTasks(text: string): Array<{ specialist: string; brief: string }> {
  const tasks: Array<{ specialist: string; brief: string }> = [];
  const taskBlocks = text.match(/<task>[\s\S]*?<\/task>/g) ?? [];
  for (const block of taskBlocks) {
    const specialist = block.match(/<specialist>(.*?)<\/specialist>/)?.[1]?.trim();
    const brief = block.match(/<brief>([\s\S]*?)<\/brief>/)?.[1]?.trim();
    if (specialist && brief) tasks.push({ specialist, brief });
  }
  return tasks;
}

async function loadContext(): Promise<string> {
  const tasksSnap = await db.collection<Task>("tasks").get();
  const teamSnap = await db.collection<TeamMember>("team").get();

  const tasks = tasksSnap.docs.map((d) => ({ id: d.id, ...d.data()! }));
  const team = teamSnap.docs.map((d) => ({ id: d.id, ...d.data()! }));

  return `Team:\n${JSON.stringify(team, null, 2)}\n\nBacklog:\n${JSON.stringify(tasks, null, 2)}`;
}

export async function planSprint(
  input: { request: string },
  opts: { onPhase?: (phase: string, detail?: string) => void } = {},
) {
  const { onPhase } = opts;
  const context = await loadContext();

  // Phase 1: orchestrator analyzes the request and writes specialist briefs
  onPhase?.("orchestrator");
  const orchestratorResponse = await llmCall(`
You are a sprint planning orchestrator. Analyze the user's request and write specific
briefs for the specialists you'll consult.

User request: ${input.request}

Context: ${context}

Available specialists: capacity_planner, priority_analyst, dependency_resolver.

<analysis>Your understanding of what the user needs for this sprint plan</analysis>
<tasks>
<task>
<specialist>name</specialist>
<brief>Specific instructions for this specialist. Reference specific tasks/people by name.</brief>
</task>
</tasks>

Always include all three specialists unless the request is very narrow.`);

  const analysis =
    orchestratorResponse.match(/<analysis>([\s\S]*?)<\/analysis>/)?.[1]?.trim() ?? "";
  const briefs = parseTasks(orchestratorResponse);
  const specialists_consulted = briefs.map((b) => b.specialist);
  onPhase?.("delegating", specialists_consulted.join(", "));

  // Phase 2: specialists work in PARALLEL (Promise.all)
  const reports = await Promise.all(
    briefs.map(async (brief) => {
      const spec = SPECIALISTS[brief.specialist];
      if (!spec) return { specialist: brief.specialist, report: "Unknown specialist" };
      const report = await llmCall(
        `Context: ${context}\n\nYour brief: ${brief.brief}\n\nProvide your analysis.`,
        spec.system,
      );
      onPhase?.("specialist_done", `${brief.specialist} (${report.length} chars)`);
      return { specialist: brief.specialist, report };
    }),
  );

  // Phase 3: synthesize specialist reports into a final plan
  onPhase?.("synthesizing");
  const reportsText = reports
    .map((r) => `=== ${r.specialist.toUpperCase()} ===\n${r.report}`)
    .join("\n\n");

  const plan = await llmCall(`
You are synthesizing specialist reports into a final sprint plan.

Original request: ${input.request}

${reportsText}

Produce:
1. A recommended sprint backlog (specific tasks + assignees)
2. Ordering (what to start first based on dependencies)
3. Capacity notes (anyone overloaded, any slack)
4. Risks or open questions

Be specific — use actual task titles and team member names from the reports.
Format as a short, scannable plan the user can accept or push back on.`);

  return { analysis, specialists_consulted, plan };
}

export const planSprintTool: Anthropic.Tool = {
  name: "plan_sprint",
  description:
    "Produce a sprint plan by delegating to three specialists (capacity, priority, " +
    "dependencies) in parallel and synthesizing their reports. Use this when the user asks " +
    "to plan a sprint, allocate work for the next cycle, or decide what goes into a sprint. " +
    "The tool reads the team and backlog from the store itself — do NOT paste task or team " +
    "data into the request. Keep `request` concise: the user's ask plus any explicit " +
    "constraints (duration, focus area, deadlines).",
  input_schema: {
    type: "object" as const,
    properties: {
      request: {
        type: "string",
        description:
          "The user's sprint request in natural language, preserving constraints like " +
          "sprint length, focus area, and deadlines.",
      },
    },
    required: ["request"],
  },
};