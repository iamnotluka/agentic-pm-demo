import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown.jsx";
import ChatPanel from "./chat/ChatPanel.jsx";

const WS_URL = "ws://localhost:3737";
const IMPLICIT = Symbol("implicit");
const DESKTOP_QUERY = "(min-width: 1100px)";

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
          <Markdown className="note-content">{note.content}</Markdown>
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
      {data.description && <Markdown className="desc">{data.description}</Markdown>}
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

const PROJECT_STATUS_LABEL = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
};

function RoadmapPlan({ content, label }) {
  if (typeof content !== "string" || !content.trim()) {
    return <div className="notes-empty">empty note</div>;
  }

  let parsed;
  try {
    const doc = new DOMParser().parseFromString(content, "text/xml");
    if (doc.querySelector("parsererror")) parsed = null;
    else if (doc.documentElement?.tagName !== "plan") parsed = null;
    else parsed = doc;
  } catch {
    parsed = null;
  }

  if (!parsed) {
    return (
      <div className="roadmap-plan">
        {label && <div className="roadmap-plan-label">{label}</div>}
        <pre>{content}</pre>
      </div>
    );
  }

  const overview = parsed.querySelector("overview")?.textContent?.trim();
  const phases = [...parsed.querySelectorAll("phase")].map((p) => ({
    number: p.getAttribute("number"),
    name: p.getAttribute("name"),
    weeks: p.getAttribute("weeks"),
    goal: p.querySelector("goal")?.textContent?.trim(),
    milestones: [...p.querySelectorAll("milestone")].map((m) => ({
      week: m.getAttribute("week"),
      text: m.textContent?.trim(),
    })),
    tasks: [...p.querySelectorAll("task")].map((t) => ({
      title: t.getAttribute("title"),
      assignee: t.getAttribute("assignee"),
      estimated_hours: t.getAttribute("estimated_hours"),
      depends_on: t.getAttribute("depends_on"),
    })),
  }));
  const criticalPath = parsed.querySelector("critical_path")?.textContent?.trim();
  const risks = parsed.querySelector("risks")?.textContent?.trim();

  return (
    <div className="roadmap-plan">
      {label && <div className="roadmap-plan-label">{label}</div>}
      {overview && (
        <div className="plan-section">
          <div className="plan-section-title">Overview</div>
          <Markdown className="plan-prose">{overview}</Markdown>
        </div>
      )}
      {phases.length > 0 && (
        <div className="plan-section">
          <div className="plan-section-title">Phases</div>
          {phases.map((ph, idx) => (
            <div key={idx} className="plan-phase">
              <div className="plan-phase-header">
                <span className="plan-phase-num">
                  {ph.number ? `Phase ${ph.number}` : `Phase ${idx + 1}`}
                </span>
                {ph.name && <span className="plan-phase-name">{ph.name}</span>}
                {ph.weeks && <span className="plan-phase-weeks">weeks {ph.weeks}</span>}
              </div>
              {ph.goal && <Markdown className="plan-phase-goal">{ph.goal}</Markdown>}
              {ph.milestones.length > 0 && (
                <div className="plan-milestones">
                  <div className="plan-sub-title">Milestones</div>
                  <ul>
                    {ph.milestones.map((m, i) => (
                      <li key={i}>
                        {m.week && <span className="plan-week">week {m.week}</span>}
                        {m.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {ph.tasks.length > 0 && (
                <div className="plan-tasks">
                  <div className="plan-sub-title">Tasks</div>
                  {ph.tasks.map((t, i) => (
                    <div key={i} className="plan-task">
                      <span className="plan-task-title">{t.title ?? "(untitled)"}</span>
                      <span className="plan-task-meta">
                        {t.assignee && <span>@{t.assignee}</span>}
                        {t.estimated_hours && <span>{t.estimated_hours}h</span>}
                        {t.depends_on && <span>depends: {t.depends_on}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {criticalPath && (
        <div className="plan-section">
          <div className="plan-section-title">Critical path</div>
          <Markdown className="plan-prose">{criticalPath}</Markdown>
        </div>
      )}
      {risks && (
        <div className="plan-section">
          <div className="plan-section-title">Risks</div>
          <Markdown className="plan-prose">{risks}</Markdown>
        </div>
      )}
    </div>
  );
}

function RoadmapCard({ docId, data, collections }) {
  const notesPath = `projects/${docId}/notes`;
  const notesDocs = collections[notesPath] ?? {};
  const noteEntries = Object.entries(notesDocs)
    .filter(([, d]) => d !== IMPLICIT)
    .map(([id, d]) => ({ id, ...d }))
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));

  const dateRange = data === IMPLICIT
    ? null
    : [data.start_date, data.end_date].filter(Boolean).join(" → ") ||
      (data.start_date ? `${data.start_date} →` : null);

  return (
    <div className="project-card">
      <div className="row1">
        {data !== IMPLICIT && data.status && (
          <span className={`status project-status-${data.status}`}>
            {PROJECT_STATUS_LABEL[data.status] ?? data.status}
          </span>
        )}
        <span className="title">
          {data !== IMPLICIT ? (data.name ?? "(untitled)") : "(notes only)"}
        </span>
      </div>
      {data !== IMPLICIT && data.description && (
        <Markdown className="desc">{data.description}</Markdown>
      )}
      {data !== IMPLICIT && (
        <div className="meta">
          {data.owner && <span>@{data.owner}</span>}
          {dateRange && <span>{dateRange}</span>}
        </div>
      )}
      <div className="doc-id">{docId}</div>
      {noteEntries.length === 0 ? (
        <div className="notes-empty">no roadmap generated yet</div>
      ) : (
        noteEntries.map((note, idx) => (
          <RoadmapPlan
            key={note.id}
            content={note.content}
            label={
              noteEntries.length > 1
                ? `Revision ${noteEntries.length - idx} · ${formatRelative(note.created_at)}`
                : formatRelative(note.created_at)
            }
          />
        ))
      )}
    </div>
  );
}

function ProjectsCollection({ collections }) {
  const docs = collections["projects"] ?? {};
  const ids = Object.keys(docs).sort();
  if (ids.length === 0) return null;
  return (
    <section className="collection projects-collection">
      <h2>projects</h2>
      {ids.map((id) => (
        <RoadmapCard key={id} docId={id} data={docs[id]} collections={collections} />
      ))}
    </section>
  );
}

function MemoryCard({ docId, data }) {
  if (data === IMPLICIT) {
    return (
      <div className="memory-card">
        <div className="memory-key">{docId}</div>
        <div className="implicit">(no document)</div>
      </div>
    );
  }
  const { summary, updated_at, ...rest } = data;
  const hasDetails = Object.keys(rest).length > 0;
  return (
    <div className="memory-card">
      <div className="memory-header">
        <span className="memory-key">{docId}</span>
        {updated_at && <span className="memory-time">{formatRelative(updated_at)}</span>}
      </div>
      {summary && <div className="memory-summary">{summary}</div>}
      {hasDetails && (
        <details className="memory-details">
          <summary>details</summary>
          <pre>{JSON.stringify(rest, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

function MemoryCollection({ collections, colls }) {
  const active = colls.filter(
    (c) => Object.keys(collections[c] ?? {}).length > 0
  );
  if (active.length === 0) return null;
  return (
    <>
      {active.map((path) => {
        const docs = collections[path] ?? {};
        const ids = Object.keys(docs).sort();
        return (
          <section key={path} className="collection memory-collection">
            <h2>{path}</h2>
            {ids.map((id) => (
              <MemoryCard key={id} docId={id} data={docs[id]} />
            ))}
          </section>
        );
      })}
    </>
  );
}

const TAB_DEFS = [
  { id: "tasks", label: "Tasks", colls: ["tasks"] },
  { id: "roadmaps", label: "Roadmaps", colls: ["projects"] },
  { id: "memory", label: "Memory", colls: ["memories", "team"] },
];

export default function App() {
  const [tree, setTree] = useState({});
  const [connected, setConnected] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [tab, setTab] = useState(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia(DESKTOP_QUERY).matches
      : true,
  );
  const [chatOpen, setChatOpen] = useState(false);
  const pulseTimer = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const handler = (ev) => setIsDesktop(ev.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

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

  const knownColls = new Set(TAB_DEFS.flatMap((t) => t.colls));
  const otherColls = topLevel.filter((c) => !knownColls.has(c));

  const countFor = (colls) =>
    colls.reduce(
      (n, c) =>
        n +
        Object.values(collections[c] ?? {}).filter((d) => d !== IMPLICIT).length,
      0,
    );

  const visibleTabs = [
    ...TAB_DEFS.filter((t) => countFor(t.colls) > 0),
    ...(otherColls.length > 0
      ? [{ id: "other", label: "Other", colls: otherColls }]
      : []),
  ];

  const visibleIds = visibleTabs.map((t) => t.id).join(",");
  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === tab)) {
      setTab(visibleTabs[0]?.id ?? null);
    }
  }, [visibleIds]);

  const activeTab = visibleTabs.find((t) => t.id === tab) ?? visibleTabs[0];

  const chatVisible = isDesktop || chatOpen;

  return (
    <div className={`app-shell ${chatVisible ? "chat-visible" : ""}`}>
      <main className="app">
        <header>
          <h1>PM Dashboard</h1>
          <span className={`live ${connected ? "on" : "off"} ${pulse ? "pulse" : ""}`}>
            ● {connected ? "live" : "disconnected"}
          </span>
          <span className="count">{docCount} docs</span>
          {!isDesktop && (
            <button
              className="hamburger"
              onClick={() => setChatOpen((o) => !o)}
              aria-label={chatOpen ? "Close chat" : "Open chat"}
              type="button"
            >
              <span className="hamburger-icon">{chatOpen ? "×" : "☰"}</span>
            </button>
          )}
        </header>
        {visibleTabs.length === 0 ? (
          <p className="empty">
            No data yet. Waiting for writes to <code>../data/</code>.
          </p>
        ) : (
          <>
            <nav className="tab-bar">
              {visibleTabs.map((t) => (
                <button
                  key={t.id}
                  className={`tab ${activeTab?.id === t.id ? "active" : ""}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                  <span className="tab-badge">{countFor(t.colls)}</span>
                </button>
              ))}
            </nav>
            <div className="tab-panel">
              {activeTab?.id === "tasks" && (
                <TasksCollection collections={collections} />
              )}
              {activeTab?.id === "roadmaps" && (
                <ProjectsCollection collections={collections} />
              )}
              {activeTab?.id === "memory" && (
                <MemoryCollection collections={collections} colls={activeTab.colls} />
              )}
              {activeTab?.id === "other" &&
                activeTab.colls.map((c) => (
                  <Collection key={c} path={c} collections={collections} />
                ))}
            </div>
          </>
        )}
      </main>
      <aside className={`chat-aside ${chatVisible ? "open" : ""}`}>
        <ChatPanel onClose={isDesktop ? null : () => setChatOpen(false)} />
      </aside>
      {!isDesktop && chatOpen && (
        <div
          className="chat-backdrop"
          onClick={() => setChatOpen(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
