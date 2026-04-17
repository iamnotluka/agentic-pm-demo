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
        topLevel.map((c) => (
          <Collection key={c} path={c} collections={collections} />
        ))
      )}
    </div>
  );
}
