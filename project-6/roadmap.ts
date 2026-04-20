import Anthropic from "@anthropic-ai/sdk";
import { db } from "../shared/store";
import type { Project } from "../shared/types";
import { generateRoadmap } from "./generator";
import { evaluateRoadmap, type EvalResult } from "./evaluator";

export async function createRoadmap(
  input: { brief: string; max_iterations?: number },
  opts: { onPhase?: (phase: string, detail?: string) => void } = {},
) {
  const maxIterations = input.max_iterations ?? 3;
  const { onPhase } = opts;

  let feedback = "";
  let plan = "";
  let thinking = "";
  let evaluation: EvalResult | undefined;
  let attempts = 0;

  for (let attempt = 1; attempt <= maxIterations; attempt++) {
    attempts = attempt;
    onPhase?.("attempt_start", `${attempt}/${maxIterations}`);

    const result = await generateRoadmap(input.brief, feedback);
    thinking = result.thinking;
    plan = result.plan;
    onPhase?.(
      "generated",
      `${thinking.length} chars thinking, ${plan.length} chars plan`,
    );

    evaluation = await evaluateRoadmap(plan, input.brief);
    const pass = Object.values(evaluation.criteria).filter(
      (c) => c.score === "PASS",
    ).length;
    const total = Object.keys(evaluation.criteria).length;
    onPhase?.(
      "evaluated",
      `${pass}/${total} criteria passed, overall ${evaluation.passed ? "PASS" : "FAIL"}`,
    );

    if (evaluation.passed) break;
    feedback = evaluation.feedback;
  }

  onPhase?.("saving");
  const projectRef = await db.collection<Project>("projects").add({
    name: input.brief.split("\n")[0].slice(0, 50),
    description: input.brief,
    owner: "user",
    start_date: new Date().toISOString().split("T")[0],
    status: "planning",
  });
  await db.collection(`projects/${projectRef.id}/notes`).add({
    content: plan,
    author: "roadmap_generator",
    created_at: new Date().toISOString(),
  });
  onPhase?.("saved", projectRef.id);

  return {
    project_id: projectRef.id,
    plan,
    thinking_preview:
      thinking.slice(0, 2000) + (thinking.length > 2000 ? "..." : ""),
    attempts,
    passed: evaluation?.passed ?? false,
    evaluation_summary: evaluation
      ? Object.fromEntries(
          Object.entries(evaluation.criteria).map(([k, v]) => [k, v.score]),
        )
      : {},
  };
}

export const generateRoadmapTool: Anthropic.Tool = {
  name: "generate_roadmap",
  description:
    "Produce a multi-week project roadmap for a new initiative. Uses extended thinking " +
    "to reason through phasing, dependencies, and risks, then runs the draft through a " +
    "rigorous evaluator and revises until it passes quality checks (or hits " +
    "max_iterations). Saves the roadmap as a projects/{id} document with the full plan " +
    "attached as a note. Use this when the user asks for a project plan, multi-week " +
    "roadmap, launch plan, or MVP schedule — NOT for a 1–2 week sprint (use plan_sprint " +
    "for that). Takes a natural-language brief as input; does not read the existing " +
    "backlog.",
  input_schema: {
    type: "object" as const,
    properties: {
      brief: {
        type: "string",
        description:
          "The project brief: scope, team, constraints, launch target. Keep it dense — " +
          "every fact informs a planning decision. Multi-line is fine.",
      },
      max_iterations: {
        type: "number",
        description:
          "Maximum revision attempts before returning (default 3). The loop stops early " +
          "if a revision passes all criteria.",
      },
    },
    required: ["brief"],
  },
};