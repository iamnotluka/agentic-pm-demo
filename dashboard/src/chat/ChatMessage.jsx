import Markdown from "../Markdown.jsx";

const SYSTEM_LABELS = {
  classification: "route",
  tool_call: "tool",
  compaction: "compact",
  notify: "notify",
  background_results: "bg",
  error: "error",
};

function formatClock(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toTimeString().slice(0, 5);
}

export default function ChatMessage({ message }) {
  if (message.kind === "user") {
    return (
      <div className="chat-row chat-row-user">
        <div className="chat-bubble chat-bubble-user">
          <div className="chat-text">{message.text}</div>
          <div className="chat-clock">{formatClock(message.ts)}</div>
        </div>
      </div>
    );
  }

  if (message.kind === "assistant") {
    return (
      <div className="chat-row chat-row-assistant">
        <div className="chat-bubble chat-bubble-assistant">
          <Markdown className="chat-md">{message.text}</Markdown>
          <div className="chat-clock">{formatClock(message.ts)}</div>
        </div>
      </div>
    );
  }

  // system chip
  const label = SYSTEM_LABELS[message.systemKind] ?? message.systemKind;
  return (
    <div className={`chat-system chat-system-${message.systemKind}`}>
      <span className="chat-system-label">{label}</span>
      <span className="chat-system-text">{message.text}</span>
      {message.extra && typeof message.extra === "string" ? (
        <details className="chat-system-extra">
          <summary>details</summary>
          <pre>{message.extra}</pre>
        </details>
      ) : null}
    </div>
  );
}
