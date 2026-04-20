import { client, MODEL } from "../shared/client";

interface GenerationResult {
  thinking: string;
  plan: string;
}

export async function generateRoadmap(
  brief: string,
  feedback = "",
): Promise<GenerationResult> {
  let prompt = `Project brief:\n${brief}`;
  if (feedback) {
    prompt += `\n\nPrevious attempt feedback:\n${feedback}\n\nPlease address every point in your revised plan.`;
  }

  prompt += `

Design a multi-week project plan. Output in this format:

<plan>
<overview>
Summary of approach: why this phasing, what the critical path is, key risks.
</overview>

<phase number="1" name="Foundation" weeks="1-2">
  <goal>What this phase accomplishes</goal>
  <milestones>
    <milestone week="2">Acceptance criteria for this milestone</milestone>
  </milestones>
  <tasks>
    <task title="..." assignee="..." estimated_hours="..." depends_on="..."/>
  </tasks>
</phase>

<phase number="2" name="..." weeks="3-4">
  ...
</phase>

<critical_path>
The sequence of tasks that determines total project duration.
</critical_path>

<risks>
Specific risks with proposed mitigations.
</risks>
</plan>`;

  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    thinking: {
      type: "enabled",
      budget_tokens: 8000,
    },
    messages: [{ role: "user", content: prompt }],
  });
  const response = await stream.finalMessage();

  let thinking = "";
  let plan = "";
  for (const block of response.content) {
    if (block.type === "thinking") thinking = block.thinking;
    else if (block.type === "text") plan = block.text;
  }

  return { thinking, plan };
}