import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "crypto";
import { client, HAIKU, MODEL } from "../shared/client";
import { db } from "../shared/store";
import { countMessageTokens } from "./tokens";

export interface SessionStats {
  messages: number;
  tokens: number;
  compactions: number;
  hasSummary: boolean;
  sessionId: string;
}

const SUMMARY_PROMPT = `You are summarizing a PM conversation for session continuity.
Produce a concise briefing that preserves:
1. Open blockers and who they affect
2. Decisions made in this session
3. Action items (who owns what)
4. Team sentiment / concerns raised
5. Current state: where we left off, what's pending
6. Tasks or projects referenced by title or ID

This summary will replace the full conversation — don't lose critical details.
Write as a structured briefing, not loose bullet points. Be terse.`;

export class CompactingChat {
  messages: Anthropic.MessageParam[] = [];
  summary: string | null = null;
  compactions = 0;
  sessionId: string;
  private compactAt: number;
  private summaryTrigger: number;
  private keepRecent: number;
  private summaryPromise: Promise<string> | null = null;
  private onSummaryStart?: (stats: SessionStats) => void;
  private onCompact?: (stats: SessionStats) => void;

  constructor(
    opts: {
      compactAt?: number;
      summaryTrigger?: number;
      keepRecent?: number;
      sessionId?: string;
      onSummaryStart?: (stats: SessionStats) => void;
      onCompact?: (stats: SessionStats) => void;
    } = {},
  ) {
    this.sessionId = opts.sessionId ?? randomUUID().slice(0, 8);
    this.compactAt = opts.compactAt ?? 16000;
    this.summaryTrigger = opts.summaryTrigger ?? Math.floor(this.compactAt / 2);
    this.keepRecent = opts.keepRecent ?? 4;
    this.onSummaryStart = opts.onSummaryStart;
    this.onCompact = opts.onCompact;
  }

  stats(): SessionStats {
    return {
      messages: this.messages.length,
      tokens: countMessageTokens(this.messages),
      compactions: this.compactions,
      hasSummary: this.summary !== null,
      sessionId: this.sessionId,
    };
  }

  private async buildSummary(snapshot: Anthropic.MessageParam[]): Promise<string> {
    const transcript = snapshot
      .map((m) => {
        const c =
          typeof m.content === "string" ? m.content : JSON.stringify(m.content);
        return `${m.role.toUpperCase()}: ${c}`;
      })
      .join("\n\n");
    const merged = this.summary
      ? `Previous summary:\n${this.summary}\n\nNew transcript to fold in:\n${transcript}`
      : transcript;

    const res = await client.messages.create({
      model: HAIKU,
      max_tokens: 800,
      system: SUMMARY_PROMPT,
      messages: [{ role: "user", content: merged }],
    });
    const block = res.content[0];
    return block.type === "text" ? block.text : "";
  }

  // Kick off the summary early, in the background, so by the time we hit the
  // compaction threshold the summary is already (or nearly) ready.
  triggerBackgroundSummary(): void {
    if (this.summaryPromise) return;
    const snapshot = [...this.messages];
    this.onSummaryStart?.(this.stats());
    this.summaryPromise = this.buildSummary(snapshot).then((s) => {
      this.summary = s;
      return s;
    });
  }

  async maybeCompact(): Promise<boolean> {
    const tokens = countMessageTokens(this.messages);

    // Early warning: start the summary in the background, but don't compact yet.
    if (tokens >= this.summaryTrigger && tokens < this.compactAt) {
      this.triggerBackgroundSummary();
      return false;
    }

    if (tokens < this.compactAt) return false;

    // At the compaction threshold: wait for the in-flight summary, or build now.
    if (this.summaryPromise) {
      await this.summaryPromise;
    } else {
      this.summary = await this.buildSummary(this.messages);
    }

    const recent = this.messages.slice(-this.keepRecent);
    this.messages = [
      {
        role: "user",
        content: `[Session continued. Prior context summary:\n${this.summary}]`,
      },
      {
        role: "assistant",
        content:
          "I have the context from earlier. Continuing from where we left off.",
      },
      ...recent,
    ];
    this.compactions += 1;
    this.summaryPromise = null;
    await this.save();
    this.onCompact?.(this.stats());
    return true;
  }

  async save(): Promise<void> {
    await db.collection("sessions").doc(this.sessionId).set({
      summary: this.summary,
      compactions: this.compactions,
      messages: this.messages,
      message_count: this.messages.length,
      updated_at: new Date().toISOString(),
    });
  }

  static async load(
    opts: {
      compactAt?: number;
      summaryTrigger?: number;
      keepRecent?: number;
      sessionId?: string;
      onSummaryStart?: (stats: SessionStats) => void;
      onCompact?: (stats: SessionStats) => void;
    } = {},
  ): Promise<CompactingChat> {
    const chat = new CompactingChat(opts);
    const snap = await db.collection("sessions").doc(chat.sessionId).get();
    if (snap.exists) {
      const data = snap.data() as {
        messages?: Anthropic.MessageParam[];
        summary?: string | null;
        compactions?: number;
      };
      chat.messages = data.messages ?? [];
      chat.summary = data.summary ?? null;
      chat.compactions = data.compactions ?? 0;
    }
    return chat;
  }

  // Batch-demo convenience: one tool-less Claude turn against this session's messages.
  // The REPL (main.ts) does NOT use this — it calls maybeCompact() + runTurn() directly.
  async converse(userMessage: string, system: string): Promise<string> {
    await this.maybeCompact();
    this.messages.push({ role: "user", content: userMessage });
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      messages: this.messages,
    });
    const block = res.content[0];
    const assistantText = block.type === "text" ? block.text : "";
    this.messages.push({ role: "assistant", content: assistantText });
    return assistantText;
  }
}