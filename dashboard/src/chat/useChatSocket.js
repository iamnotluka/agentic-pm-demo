import { useEffect, useRef, useState, useCallback } from "react";

const BASE_URL = "ws://localhost:3738";
const STORAGE_KEY = "pm-chat-session";

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

export function useChatSocket() {
  const [messages, setMessages] = useState([]);
  const [connected, setConnected] = useState(false);
  const [sessionId, setSessionId] = useState(() =>
    typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null,
  );
  const [awaiting, setAwaiting] = useState(false);

  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const sessionIdRef = useRef(sessionId);
  const closedRef = useRef(false);

  const pushMessage = useCallback((entry) => {
    setMessages((prev) => [...prev, { id: makeId(), ...entry }]);
  }, []);

  const pushSystem = useCallback(
    (systemKind, text, ts, extra) => {
      pushMessage({ kind: "system", systemKind, text, ts, extra });
    },
    [pushMessage],
  );

  const handleMessage = useCallback(
    (msg) => {
      switch (msg.type) {
        case "ready": {
          const id = msg.sessionId;
          sessionIdRef.current = id;
          if (typeof localStorage !== "undefined") {
            localStorage.setItem(STORAGE_KEY, id);
          }
          setSessionId(id);
          break;
        }
        case "classification":
          pushSystem(
            "classification",
            `routed → ${String(msg.category ?? "").toLowerCase()}`,
            msg.ts,
          );
          break;
        case "compaction": {
          const stats = msg.stats ?? {};
          let text;
          if (msg.phase === "summary_started") {
            text = `summary started (${stats.tokens ?? "?"} tokens, background)`;
          } else if (msg.phase === "compacted") {
            text = `compacted: ${stats.messages ?? "?"} msgs kept, summary saved`;
          } else {
            text = `compacting (${stats.tokens ?? "?"} tokens)`;
          }
          pushSystem("compaction", text, msg.ts, stats);
          break;
        }
        case "tool_call": {
          const argStr = JSON.stringify(msg.args ?? {});
          const compact = argStr.length > 80 ? argStr.slice(0, 77) + "..." : argStr;
          pushSystem("tool_call", `tool → ${msg.name}(${compact})`, msg.ts);
          break;
        }
        case "background_results_delivered":
          pushSystem(
            "background_results",
            "background results delivered",
            msg.ts,
            msg.block,
          );
          break;
        case "background_notify":
          pushSystem("notify", `notify: ${msg.message}`, msg.ts);
          break;
        case "user_message":
          pushMessage({
            kind: "user",
            text: msg.text,
            ts: msg.ts,
          });
          break;
        case "assistant_message":
          pushMessage({
            kind: "assistant",
            text: msg.text,
            ts: msg.ts,
            turnId: msg.turnId,
          });
          setAwaiting(false);
          break;
        case "error":
          pushSystem("error", `error: ${msg.message}`, msg.ts);
          setAwaiting(false);
          break;
        default:
          break;
      }
    },
    [pushMessage, pushSystem],
  );

  const connect = useCallback(() => {
    if (closedRef.current) return;
    const current = sessionIdRef.current;
    const url = current ? `${BASE_URL}?session=${current}` : BASE_URL;

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => {
      setConnected(false);
      if (closedRef.current) return;
      reconnectTimer.current = setTimeout(connect, 1000);
    };
    ws.onmessage = (ev) => {
      try {
        handleMessage(JSON.parse(ev.data));
      } catch {
        // ignore malformed messages
      }
    };
  }, [handleMessage]);

  useEffect(() => {
    closedRef.current = false;
    connect();
    return () => {
      closedRef.current = true;
      clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connect]);

  const send = useCallback((text) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return false;
    wsRef.current.send(JSON.stringify({ type: "user_message", text }));
    setAwaiting(true);
    return true;
  }, []);

  const newSession = useCallback(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(STORAGE_KEY);
    }
    sessionIdRef.current = null;
    setSessionId(null);
    setMessages([]);
    setAwaiting(false);
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
    }
    connect();
  }, [connect]);

  return { messages, connected, send, awaiting, sessionId, newSession };
}
