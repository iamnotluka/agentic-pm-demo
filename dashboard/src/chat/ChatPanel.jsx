import { useEffect, useRef, useState } from "react";
import { useChatSocket } from "./useChatSocket.js";
import ChatMessage from "./ChatMessage.jsx";

export default function ChatPanel({ onClose }) {
  const { messages, connected, send, awaiting, sessionId, newSession } =
    useChatSocket();
  const [draft, setDraft] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, awaiting]);

  function submit() {
    const text = draft.trim();
    if (!text || awaiting || !connected) return;
    if (send(text)) setDraft("");
  }

  function onKeyDown(ev) {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      submit();
    }
  }

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <div className="chat-header-title">
          <span>Chat</span>
          <span
            className={`chat-dot ${connected ? "chat-dot-on" : "chat-dot-off"}`}
            title={connected ? "connected" : "disconnected"}
          />
        </div>
        <div className="chat-header-actions">
          <span className="chat-session" title="session id">
            {sessionId ? sessionId.slice(0, 8) : "…"}
          </span>
          <button
            className="chat-icon-btn"
            onClick={newSession}
            title="New session"
            type="button"
          >
            new
          </button>
          {onClose && (
            <button
              className="chat-icon-btn chat-close-btn"
              onClick={onClose}
              title="Close"
              type="button"
              aria-label="Close chat"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="chat-messages" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="chat-empty">
            <p>Ask the PM agent anything — it can read tasks, update them, draft roadmaps, or plan sprints.</p>
            <p className="chat-empty-hint">Try: "What's Alice working on?" or "Mark OAuth done and move login to next sprint"</p>
          </div>
        ) : (
          messages.map((m) => <ChatMessage key={m.id} message={m} />)
        )}
        {awaiting && (
          <div className="chat-typing">
            <span className="chat-typing-dot" />
            <span className="chat-typing-dot" />
            <span className="chat-typing-dot" />
          </div>
        )}
      </div>

      <div className="chat-composer">
        <textarea
          className="chat-input"
          rows={2}
          placeholder={connected ? "Message the PM agent…" : "Connecting…"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={!connected}
        />
        <button
          className="chat-send"
          onClick={submit}
          disabled={!connected || awaiting || !draft.trim()}
          type="button"
        >
          Send
        </button>
      </div>
    </div>
  );
}
