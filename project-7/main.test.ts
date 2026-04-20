import { CompactingChat } from "./session";

const SYSTEM = `You are a PM assistant running a rolling standup conversation. The user is the PM of a team building Project Phoenix (mobile app MVP). Remember details shared in this session and reference them naturally. Be concise, direct, and supportive.`;

async function main() {
  const pm = new CompactingChat({
    compactAt: 2000,
    summaryTrigger: 1000,
    keepRecent: 4,
  });
  console.log(`Session: ${pm.sessionId}\n`);

  const conversation = [
    "Morning. Starting standup. Team of 3: Alice (backend), Bob (iOS), Carol (design/QA).",
    "Alice says the OAuth callback is 80% done, should wrap today. No blockers.",
    "Bob — iOS login screen is behind. He says SwiftUI is fighting him on the custom keyboard.",
    "Carol finished the onboarding mockups yesterday. Today she's pairing with Bob on the login UX.",
    "Big concern: the App Store submission deadline is 2026-05-30, we're 3 weeks out and iOS is behind.",
    "Can you draft a Slack update summarizing standup?",
    "Bob just messaged — he's found a workaround for the keyboard issue. Should be back on track.",
    "Carol raised an accessibility concern: our color palette fails WCAG AA. Need to revisit design.",
    "I'm worried about scope — Carol now has accessibility work plus her existing tasks. Thoughts?",
    "Let's say we cut dark mode from MVP. Does that give Carol enough breathing room?",
    "Alice is blocked on something — her OAuth work needs the auth redirect URLs from DevOps.",
    "I'll ping Dan in DevOps. What should be the fallback if he's unavailable today?",
    "Great suggestion. Let's go with that.",
    "End-of-day check: Alice unblocked, Bob on track, Carol pivoting to accessibility. Dark mode cut.",
    "Can you give me the final daily summary?",
    "Tomorrow's plan: morning standup, then I want to review the sprint burndown. Add those.",
    "Also, schedule a design review with Carol for Thursday.",
    "What's my plan for tomorrow?",
  ];

  for (const msg of conversation) {
    console.log(`\nYou: ${msg}`);
    const before = pm.compactions;
    const reply = await pm.converse(msg, SYSTEM);
    if (pm.compactions > before) {
      console.log(
        `  [compacted: summary saved, ${pm.messages.length} msgs kept]`,
      );
    }
    const preview = reply.length > 300 ? reply.slice(0, 300) + "..." : reply;
    console.log(`Bot: ${preview}`);
    console.log(`  Stats: ${JSON.stringify(pm.stats())}`);
  }
}

main();