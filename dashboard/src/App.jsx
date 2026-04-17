import { useEffect, useRef, useState } from "react";

const WS_URL = "ws://localhost:3737";
const IMPLICIT = Symbol("implicit");

function splitPath(filePath) {
  const withoutExt = filePath.replace(/\.json$/, "");
  const parts = withoutExt.split("/");
  const docId = parts.pop();
  return { collection: parts.join("/"), docId };
}

function buildCollections(tree) {
  const collections = {};
  for (const [filePath, data] of Object.entries(tree)) {
    const { collection, docId } = splitPath(filePath);
    if (!collections[collection]) collections[collection] = {};
    collections[collection][docId] = data;
  }
  for (const collPath of Object.keys({ ...collections })) {
    const parts = collPath.split("/");
    for (let i = 1; i < parts.length; i += 2) {
      const parentColl = parts.slice(0, i).join("/");
      const parentDoc = parts[i];
      if (!collections[parentColl]) collections[parentColl] = {};
      if (!(parentDoc in collections[parentColl])) {
        collections[parentColl][parentDoc] = IMPLICIT;
      }
    }
  }
  return collections;
}

function subcollectionsOf(collections, parentColl, docId) {
  const prefix = parentColl ? `${parentColl}/${docId}/` : `${docId}/`;
  const out = [];
  for (const coll of Object.keys(collections)) {
    if (coll.startsWith(prefix) && !coll.slice(prefix.length).includes("/")) {
      out.push(coll);
    }
  }
  return out.sort();
}

function Doc({ collection, docId, data, collections }) {
  const subs = subcollectionsOf(collections, collection, docId);
  return (
    <div className="doc">
      <div className="doc-id">{docId}</div>
      {data !== IMPLICIT ? (
        <pre>{JSON.stringify(data, null, 2)}</pre>
      ) : (
        <div className="implicit">(no document — subcollections only)</div>
      )}
      {subs.map((sub) => (
        <Collection key={sub} path={sub} collections={collections} nested />
      ))}
    </div>
  );
}

function Collection({ path, collections, nested }) {
  const docs = collections[path] ?? {};
  const ids = Object.keys(docs).sort();
  if (ids.length === 0) return null;
  return (
    <section className={nested ? "collection nested" : "collection"}>
      <h2>{path}</h2>
      {ids.map((id) => (
        <Doc
          key={id}
          collection={path}
          docId={id}
          data={docs[id]}
          collections={collections}
        />
      ))}
    </section>
  );
}

const STATUS_ORDER = { in_progress: 0, review: 1, blocked: 2, todo: 3, done: 4 };
const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

const STATUS_LABEL = {
  todo: "Todo",
  in_progress: "In progress",
  review: "In review",
  blocked: "Blocked",
  done: "Done",
};

const PRIORITY_LABEL = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

function formatRelative(iso) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Math.floor((Date.now() - then) / 1000);
  if (diff < 10) return "just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return iso.split("T")[0];
}

function compareTasks(a, b) {
  const sa = STATUS_ORDER[a.status] ?? 99;
  const sb = STATUS_ORDER[b.status] ?? 99;
  if (sa !== sb) return sa - sb;
  const pa = PRIORITY_ORDER[a.priority] ?? 99;
  const pb = PRIORITY_ORDER[b.priority] ?? 99;
  if (pa !== pb) return pa - pb;
  const da = a.due_date ?? "9999-99-99";
  const db = b.due_date ?? "9999-99-99";
  if (da !== db) return da < db ? -1 : 1;
  return (a.title ?? "").localeCompare(b.title ?? "");
}

function TaskNotes({ notesDocs }) {
  const entries = Object.entries(notesDocs)
    .filter(([, d]) => d !== IMPLICIT)
    .map(([id, d]) => ({ id, ...d }))
    .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));

  return (
    <div className="notes">
      <div className="notes-header">
        Notes <span className="notes-count">({entries.length})</span>
      </div>
      {entries.map((note) => (
        <div key={note.id} className="note">
          <div className="note-meta">
            <span className="note-author">@{note.author ?? "unknown"}</span>
            <span className="note-time">{formatRelative(note.created_at)}</span>
          </div>
          <div className="note-content">{note.content}</div>
        </div>
      ))}
    </div>
  );
}

function TaskCard({ docId, data, collections }) {
  const today = new Date().toISOString().split("T")[0];
  const overdue = data.due_date && data.due_date < today && data.status !== "done";

  const notesPath = `tasks/${docId}/notes`;
  const notesDocs = collections[notesPath];
  const hasNotes = notesDocs && Object.keys(notesDocs).some((k) => notesDocs[k] !== IMPLICIT);

  return (
    <div className="task-card">
      <div className="row1">
        {data.status && (
          <span className={`status status-${data.status}`}>
            {STATUS_LABEL[data.status] ?? data.status}
          </span>
        )}
        <span className="title">{data.title ?? "(untitled)"}</span>
        {data.priority && (
          <span className={`priority priority-${data.priority}`}>
            {PRIORITY_LABEL[data.priority] ?? data.priority}
          </span>
        )}
      </div>
      {data.description && <div className="desc">{data.description}</div>}
      <div className="meta">
        {data.due_date && (
          <span className={overdue ? "overdue" : ""}>due {data.due_date}</span>
        )}
        {data.assignee && <span>@{data.assignee}</span>}
        {data.estimated_hours != null && <span>{data.estimated_hours}h</span>}
        {data.updated_at && <span>updated {formatRelative(data.updated_at)}</span>}
      </div>
      {data.tags && data.tags.length > 0 && (
        <div className="tags">
          {data.tags.map((t) => (
            <span key={t} className="tag">#{t}</span>
          ))}
        </div>
      )}
      <div className="doc-id">{docId}</div>
      {hasNotes ? (
        <TaskNotes notesDocs={notesDocs} />
      ) : (
        <div className="notes-empty">no notes</div>
      )}
    </div>
  );
}

function TasksCollection({ collections }) {
  const docs = collections["tasks"] ?? {};
  const entries = Object.entries(docs).filter(([, data]) => data !== IMPLICIT);
  if (entries.length === 0) return null;

  const groups = {};
  for (const [id, data] of entries) {
    const key = data.project_id || "__unassigned__";
    if (!groups[key]) groups[key] = [];
    groups[key].push({ id, data });
  }

  const groupKeys = Object.keys(groups).sort((a, b) => {
    if (a === "__unassigned__") return 1;
    if (b === "__unassigned__") return -1;
    return a.localeCompare(b);
  });

  for (const key of groupKeys) {
    groups[key].sort((x, y) => compareTasks(x.data, y.data));
  }

  return (
    <section className="collection tasks-collection">
      <h2>tasks</h2>
      {groupKeys.map((key) => (
        <div key={key} className="project-group">
          <h3>
            {key === "__unassigned__" ? "Unassigned" : key}
            <span className="group-count">· {groups[key].length} task{groups[key].length === 1 ? "" : "s"}</span>
          </h3>
          {groups[key].map(({ id, data }) => (
            <TaskCard key={id} docId={id} data={data} collections={collections} />
          ))}
        </div>
      ))}
    </section>
  );
}

export default function App() {
  const [tree, setTree] = useState({});
  const [connected, setConnected] = useState(false);
  const [pulse, setPulse] = useState(false);
  const pulseTimer = useRef(null);

  useEffect(() => {
    let ws;
    let reconnectTimer;

    const connect = () => {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        reconnectTimer = setTimeout(connect, 1000);
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        setTree((prev) => {
          if (msg.type === "snapshot") return msg.tree;
          if (msg.type === "update") return { ...prev, [msg.path]: msg.data };
          if (msg.type === "delete") {
            const next = { ...prev };
            delete next[msg.path];
            return next;
          }
          return prev;
        });
        if (msg.type !== "snapshot") {
          setPulse(true);
          clearTimeout(pulseTimer.current);
          pulseTimer.current = setTimeout(() => setPulse(false), 400);
        }
      };
    };

    connect();
    return () => {
      clearTimeout(reconnectTimer);
      clearTimeout(pulseTimer.current);
      ws?.close();
    };
  }, []);

  const collections = buildCollections(tree);
  const topLevel = Object.keys(collections)
    .filter((c) => c && !c.includes("/"))
    .sort();

  const docCount = Object.keys(tree).length;

  return (
    <div className="app">
      <header>
        <h1>PM Dashboard</h1>
        <span className={`live ${connected ? "on" : "off"} ${pulse ? "pulse" : ""}`}>
          ● {connected ? "live" : "disconnected"}
        </span>
        <span className="count">{docCount} docs</span>
      </header>
      {topLevel.length === 0 ? (
        <p className="empty">
          No data yet. Waiting for writes to <code>../data/</code>.
        </p>
      ) : (
        topLevel.map((c) =>
          c === "tasks" ? (
            <TasksCollection key={c} collections={collections} />
          ) : (
            <Collection key={c} path={c} collections={collections} />
          )
        )
      )}
    </div>
  );
}
