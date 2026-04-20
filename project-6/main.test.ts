import { createRoadmap } from "./roadmap";

async function main() {
  const brief = `
Build a mobile app MVP in 8 weeks.
Team: 3 engineers (1 backend, 1 iOS, 1 Android), 1 designer, 1 QA.
Scope:
- User auth (email/password + Google SSO)
- Profile CRUD
- One flagship feature: real-time group chat
Constraints:
- Launch target: 2026-06-15
- Engineers available 35h/week, designer 30h/week, QA 40h/week
- Must ship to App Store and Play Store simultaneously
  `.trim();

  console.log("=".repeat(50));
  console.log("GENERATING ROADMAP");
  console.log("=".repeat(50));

  const result = await createRoadmap(
    { brief },
    {
      onPhase: (phase, detail) => {
        switch (phase) {
          case "attempt_start":
            console.log(`\n--- Attempt ${detail} ---`);
            break;
          case "generated":
            console.log(detail);
            break;
          case "evaluated":
            console.log(`Evaluation: ${detail}`);
            break;
          case "saving":
            console.log("\nSaving roadmap...");
            break;
          case "saved":
            console.log(`Saved project: ${detail}`);
            break;
        }
      },
    },
  );

  console.log(
    `\nPlan ${result.passed ? "PASSED" : "FAILED"} after ${result.attempts} attempt(s).`,
  );
  console.log("\n" + "=".repeat(50));
  console.log("FINAL ROADMAP");
  console.log("=".repeat(50));
  console.log(result.plan);

  console.log("\n" + "=".repeat(50));
  console.log("CLAUDE'S REASONING (preview)");
  console.log("=".repeat(50));
  console.log(result.thinking_preview);
}

main();