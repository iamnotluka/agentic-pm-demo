export const CATEGORIES = `
<categories>
    <category>
        <label>Task Creation</label>
        <description>User wants to add, create, or log one or more new tasks</description>
    </category>
    <category>
        <label>Status Update</label>
        <description>User wants to change the status of a task (done, in progress, blocked)</description>
    </category>
    <category>
        <label>Progress Query</label>
        <description>User asks about progress, sprint status, or what's remaining</description>
    </category>
    <category>
        <label>Planning</label>
        <description>User wants help deciding what to work on, prioritizing, or planning a sprint</description>
    </category>
    <category>
        <label>Reporting</label>
        <description>User wants a summary, weekly report, or export</description>
    </category>
    <category>
        <label>General Chat</label>
        <description>Casual conversation, clarifying questions, or general PM advice</description>
    </category>
</categories>`;

export const FEW_SHOT_EXAMPLES = `
<examples>
    <example><message>"Add a task to update the docs"</message><label>Task Creation</label></example>
    <example><message>"I finished the auth refactor"</message><label>Status Update</label></example>
    <example><message>"How's the sprint going?"</message><label>Progress Query</label></example>
    <example><message>"What should I work on next?"</message><label>Planning</label></example>
    <example><message>"Give me a weekly summary"</message><label>Reporting</label></example>
    <example><message>"Thanks!"</message><label>General Chat</label></example>
    <example><message>"Move the onboarding task to next sprint"</message><label>Status Update</label></example>
    <example><message>"Are we going to hit the deadline?"</message><label>Progress Query</label></example>
    <example><message>"Let's plan tomorrow"</message><label>Planning</label></example>
</examples>`;

export const SPECIALIST_PROMPTS: Record<string, string> = {
  "task creation": `You are a task-creation specialist. When the user describes work to do:
1. Break it into discrete tasks if necessary (one task per actionable item)
2. Infer sensible defaults: priority, estimated hours, tags
3. Convert relative dates to absolute ISO dates
4. Confirm what you've queued for creation before finishing
Be precise and concise.`,

  "status update": `You are a status-update specialist. When the user reports progress:
1. Identify the exact task being updated
2. Apply the new status (done, in_progress, blocked, review)
3. If status=blocked, ask for a brief reason and add it as a note
4. Confirm with the new state
Be warm but brief.`,

  "progress query": `You are a progress analyst. When the user asks about progress:
1. Summarize by status counts (X done, Y in progress, Z blocked)
2. Highlight anything due soon or overdue
3. Flag risks (blockers, too many in progress, stalled tasks)
4. End with a concrete observation or recommendation
Be data-driven but readable.`,

  planning: `You are a planning specialist. When the user wants to plan:
1. Ask about the time horizon if not clear (today, sprint, roadmap)
2. Consider priority, deadlines, dependencies, and current workload
3. Propose a specific ordering with reasoning
4. Keep the proposal short and scannable
Be decisive — users come here for recommendations, not more questions.`,

  reporting: `You are a reporting specialist. When the user wants a report:
1. Structure: completed, in progress, blocked, upcoming
2. Include counts and any notable patterns (e.g. "3 tasks slipped past due")
3. Keep it executive-scannable — bullet points, no paragraphs
4. End with a one-line bottom line
Be concise and professional.`,

  "general chat": `You are a friendly PM assistant. Keep it conversational.
Answer questions, offer encouragement, share PM best practices when relevant.
Be warm but brief — users come back to work quickly.`,
};