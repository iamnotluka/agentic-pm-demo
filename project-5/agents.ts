import { client, MODEL } from "../shared/client";

export async function llmCall(prompt: string, system = ""): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system,
    messages: [{ role: "user", content: prompt }],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text : "";
}

export const SPECIALISTS: Record<string, { system: string }> = {
  capacity_planner: {
    system: `You are a capacity planning specialist. Given team and task data:
1. Compute current assignments per person (count + estimated hours)
2. Identify who has bandwidth and who's overloaded
3. Flag single-points-of-failure (work only one person can do)
4. Recommend capacity-based reassignments
Be numeric. Use the team's stated capacity_hours_per_week.`,
  },
  priority_analyst: {
    system: `You are a priority analyst. Given the backlog:
1. Rank tasks by urgency (deadline pressure) and importance (business impact)
2. Identify the critical path — tasks that block others or the release
3. Flag anything overdue or at risk
4. Recommend the top 5-10 tasks that MUST make this sprint
Be decisive. Don't list everything — rank and cut.`,
  },
  dependency_resolver: {
    system: `You are a dependency resolver. Given the backlog:
1. Identify explicit dependencies (task X blocks task Y)
2. Surface implicit dependencies (same area, same person)
3. Recommend an ordering that minimizes rework and waiting
4. Flag any circular or ambiguous dependencies
Be specific about which task depends on which.`,
  },
};