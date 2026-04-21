import path from "path";

// Ensure CWD is the repo root so shared/store.ts resolves ./data correctly.
// ts-node may run with CWD=dashboard when launched from pnpm dev.
process.chdir(path.resolve(__dirname, ".."));

import { WebSocketServer, WebSocket } from "ws";
import { createServer, IncomingMessage } from "http";
import express from "express";
import { randomUUID } from "crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { runTurn } from "../shared/tool-loop";
import { classifyCot } from "../project-2/classifiers";
import { CompactingChat, type SessionStats } from "../project-7/session";
import { getPendingResults } from "./agent";
import { setNotifier } from "./notifier";
import { tools, buildSystem, buildDispatcher } from "./agent-core";

const PORT = 3738;
const DEMO_COMPACT = process.env.DEMO_COMPACT === "1";

interface Session {
  chat: CompactingChat;
  userId: string;
}

const sessions = new Map<string, Session>();
const userConnections = new Map<string, Set<WebSocket>>();

function now(): string {
  return new Date().toISOString();
}

function broadcast(userId: string, message: Record<string, unknown>): void {
  const conns = userConnections.get(userId);
  if (!conns) return;
  const payload = JSON.stringify({ ...message, ts: now() });
  for (const ws of conns) {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
}

async function getOrCreateSession(
  requestedId: string | null,
): Promise<Session> {
  if (requestedId && sessions.has(requestedId)) {
    return sessions.get(requestedId)!;
  }
  const sessionId = requestedId ?? randomUUID().slice(0, 8);

  const chat = await CompactingChat.load({
    sessionId,
    compactAt: DEMO_COMPACT ? 500 : undefined,
    summaryTrigger: DEMO_COMPACT ? 250 : undefined,
    onSummaryStart: (stats: SessionStats) =>
      broadcast(sessionId, {
        type: "compaction",
        phase: "summary_started",
        stats,
      }),
    onCompact: (stats: SessionStats) =>
      broadcast(sessionId, { type: "compaction", phase: "compacted", stats }),
  });

  const entry: Session = { chat, userId: sessionId };
  sessions.set(sessionId, entry);
  return entry;
}

function extractText(
  content: Anthropic.MessageParam["content"],
): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b): b is Anthropic.TextBlockParam => b.type === "text")
    .map((b) => b.text)
    .join("");
}

setNotifier((userId, message) => {
  broadcast(userId, { type: "background_notify", message });
});

async function handleUserMessage(
  session: Session,
  text: string,
): Promise<void> {
  const { chat, userId } = session;
  const turnId = randomUUID().slice(0, 8);

  try {
    // 1. Pending background results
    const pending = await getPendingResults(userId);
    let effectiveInput = text;
    if (pending) {
      broadcast(userId, {
        type: "background_results_delivered",
        block: pending,
      });
      effectiveInput = `[BACKGROUND RESULTS from scheduled work]:\n${pending}\n\n---\n\n${text}`;
    }

    // 2. Maybe compact (callbacks broadcast compaction events)
    await chat.maybeCompact();

    // 3. Classify
    const category = await classifyCot(text);
    broadcast(userId, { type: "classification", category });

    // 4. Run turn
    const dispatcher = buildDispatcher(userId, {
      onPlanSprintPhase: (phase, detail) => {
        broadcast(userId, {
          type: "tool_call",
          name: `plan_sprint/${phase}`,
          args: detail ? { detail } : {},
          turnId,
        });
      },
    });

    const reply = await runTurn(effectiveInput, chat.messages, {
      tools,
      dispatcher,
      system: buildSystem(category),
      onToolCall: (name, args) =>
        broadcast(userId, { type: "tool_call", name, args, turnId }),
    });

    // 5. Persist
    await chat.save();
    broadcast(userId, { type: "assistant_message", text: reply, turnId });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    broadcast(userId, { type: "error", message, turnId });
  }
}

const app = express();
app.get("/health", (_req, res) =>
  res.json({ ok: true, sessions: sessions.size, demo: DEMO_COMPACT }),
);

const server = createServer(app);
const wss = new WebSocketServer({ server });

wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const requested = url.searchParams.get("session");
  const session = await getOrCreateSession(requested);
  const { userId } = session;

  if (!userConnections.has(userId)) userConnections.set(userId, new Set());
  userConnections.get(userId)!.add(ws);

  ws.send(
    JSON.stringify({ type: "ready", sessionId: userId, ts: now() }),
  );

  // Replay persisted chat history to this socket only. Ephemeral events
  // (classification, tool_call, notify, compaction) are intentionally skipped.
  for (const m of session.chat.messages) {
    const text = extractText(m.content);
    if (!text) continue;
    ws.send(
      JSON.stringify({
        type: m.role === "user" ? "user_message" : "assistant_message",
        text,
        ts: now(),
        replay: true,
      }),
    );
  }

  ws.on("message", async (raw) => {
    let msg: { type?: string; text?: string };
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      ws.send(
        JSON.stringify({
          type: "error",
          message: "invalid JSON",
          ts: now(),
        }),
      );
      return;
    }

    if (msg.type === "user_message" && typeof msg.text === "string") {
      broadcast(session.userId, { type: "user_message", text: msg.text });
      handleUserMessage(session, msg.text).catch((err) => {
        console.error("handleUserMessage error:", err);
      });
    }
  });

  ws.on("close", () => {
    userConnections.get(userId)?.delete(ws);
  });

  ws.on("error", (err) => {
    console.error(`ws error (session ${userId}):`, err);
  });
});

server.listen(PORT, () => {
  console.log(`Chat API (ws)  ws://localhost:${PORT}`);
  if (DEMO_COMPACT) {
    console.log(`               DEMO_COMPACT=1 — compacting at 500 tokens`);
  }
});
