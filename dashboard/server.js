import express from "express";
import { WebSocketServer } from "ws";
import chokidar from "chokidar";
import fs from "fs";
import path from "path";
import { createServer } from "http";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data");
const PORT = 3737;

const app = express();
app.get("/health", (_req, res) => res.json({ ok: true, dataDir: DATA_DIR }));

const server = createServer(app);
const wss = new WebSocketServer({ server });

function readTree(root) {
  const tree = {};
  if (!fs.existsSync(root)) return tree;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".json")) {
        const rel = path.relative(root, full).split(path.sep).join("/");
        try {
          tree[rel] = JSON.parse(fs.readFileSync(full, "utf-8"));
        } catch (e) {
          tree[rel] = { __parseError: String(e.message) };
        }
      }
    }
  }

  walk(root);
  return tree;
}

function broadcast(msg) {
  const str = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(str);
  }
}

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "snapshot", tree: readTree(DATA_DIR) }));
});

function handleFileEvent(kind, filePath) {
  if (!filePath.endsWith(".json")) return;
  const rel = path.relative(DATA_DIR, filePath).split(path.sep).join("/");
  if (kind === "unlink") {
    broadcast({ type: "delete", path: rel });
    return;
  }
  try {
    const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    broadcast({ type: "update", path: rel, data });
  } catch {
    // mid-write or transient parse error — ignore; next change will catch it
  }
}

chokidar
  .watch(DATA_DIR, { ignoreInitial: true, persistent: true })
  .on("add", (p) => handleFileEvent("add", p))
  .on("change", (p) => handleFileEvent("change", p))
  .on("unlink", (p) => handleFileEvent("unlink", p));

server.listen(PORT, () => {
  console.log(`Dashboard API (ws)   http://localhost:${PORT}   <-- backend, not the UI`);
  console.log(`Open the UI at       http://localhost:5173`);
  console.log(`Watching             ${DATA_DIR}`);
});
