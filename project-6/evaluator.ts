import { client, MODEL } from "../shared/client";

export interface EvalResult {
  passed: boolean;
  feedback: string;
  criteria: Record<string, { score: "PASS" | "FAIL"; detail: string }>;
}

function checkCompleteness(plan: string): { score: "PASS" | "FAIL"; detail: string } {
  const issues: string[] = [];
  if (!/<plan\b/i.test(plan)) issues.push("missing opening <plan>");
  if (!/<\/plan>\s*$/i.test(plan.trim())) issues.push("missing closing </plan> (plan may be truncated mid-output)");
  if (!/<overview>[\s\S]*?<\/overview>/i.test(plan)) issues.push("missing <overview>");
  const phaseOpens = (plan.match(/<phase\b/gi) ?? []).length;
  const phaseCloses = (plan.match(/<\/phase>/gi) ?? []).length;
  if (phaseOpens === 0) issues.push("no <phase> elements found");
  if (phaseOpens !== phaseCloses) issues.push(`phase tags unbalanced: ${phaseOpens} opens vs ${phaseCloses} closes`);
  if (!/<critical_path>[\s\S]*?<\/critical_path>/i.test(plan)) issues.push("missing <critical_path>");
  if (!/<risks>[\s\S]*?<\/risks>/i.test(plan)) issues.push("missing <risks>");
  if (issues.length === 0) {
    return { score: "PASS", detail: `${phaseOpens} phases, all required sections present and closed` };
  }
  return { score: "FAIL", detail: issues.join("; ") };
}

export async function evaluateRoadmap(plan: string, brief: string): Promise<EvalResult> {
  const completeness = checkCompleteness(plan);

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: `You are a senior PM reviewing a project plan. Be rigorous.

Brief: ${brief}

Plan: ${plan}

Evaluate each criterion:

1. DEPENDENCY_VALIDITY: No task starts before its prerequisites; no circular deps
2. TIME_REALISM: No person has >40h/week of work; estimates are plausible
3. BUFFER: At least 15% slack overall for unknowns (extra time in a later phase counts)
4. TESTING_COVERAGE: QA/testing time appears before every release milestone
5. BALANCE: No single person owns too many critical-path tasks
6. ACCEPTANCE_CRITERIA: Each milestone has concrete, testable acceptance criteria

<evaluation>
<criterion name="dependency_validity" score="PASS|FAIL">Explanation</criterion>
<criterion name="time_realism" score="PASS|FAIL">Explanation</criterion>
<criterion name="buffer" score="PASS|FAIL">Explanation</criterion>
<criterion name="testing_coverage" score="PASS|FAIL">Explanation</criterion>
<criterion name="balance" score="PASS|FAIL">Explanation</criterion>
<criterion name="acceptance_criteria" score="PASS|FAIL">Explanation</criterion>
<overall score="PASS|FAIL">Summary + specific improvement suggestions if FAIL</overall>
</evaluation>`,
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";
  const overallMatch = text.match(/<overall score="(PASS|FAIL)">([\s\S]*?)<\/overall>/);
  const llmPassed = overallMatch?.[1] === "PASS";
  const llmFeedback = overallMatch?.[2]?.trim() ?? text;

  const criteria: EvalResult["criteria"] = {
    completeness,
  };
  const matches = [
    ...text.matchAll(
      /<criterion name="(\w+)" score="(PASS|FAIL)">([\s\S]*?)<\/criterion>/g,
    ),
  ];
  for (const m of matches) {
    criteria[m[1]] = { score: m[2] as "PASS" | "FAIL", detail: m[3].trim() };
  }

  const passed = llmPassed && completeness.score === "PASS";
  const feedback =
    completeness.score === "FAIL"
      ? `STRUCTURAL COMPLETENESS FAILED: ${completeness.detail}. Re-emit the entire plan with every required section closed. ${llmFeedback}`
      : llmFeedback;

  return { passed, feedback, criteria };
}