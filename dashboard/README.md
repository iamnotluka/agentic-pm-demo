# PM Dashboard

Minimal live viewer for the parent project's `data/` directory. Watches every JSON file under `../data/` and renders collections, documents, and subcollections in the browser. Live-updates via WebSocket on add / change / delete.

Reads only. Never writes to `../data/`.

## Install

```sh
cd dashboard
pnpm install
```

## Run

```sh
pnpm run dev
```

This starts two processes concurrently:

- **Backend** at `http://localhost:3737` — Express + chokidar + WebSocket. Watches `../data/`.
- **Frontend** at `http://localhost:5173` — Vite dev server for React.

Open `http://localhost:5173` in your browser.

> **Cannot GET /?** You opened the backend port (`3737`). That port only serves the WebSocket and `/health`. The UI lives on Vite at **`http://localhost:5173`**.

## What it renders

For each top-level collection found under `../data/` (e.g. `tasks`, `projects`, `team`, `memories`, `sessions`, `task_queue`, `users`), the dashboard shows a section with every document's ID and its raw JSON. Subcollections (e.g. `tasks/{id}/notes`) render nested inside their parent document.

Empty collections render nothing. If `../data/` doesn't exist yet, the page says so and updates as soon as the first file appears.

## Header indicator

- Green pulse = an update just arrived
- Grey "live" = connected, idle
- Red "disconnected" = WebSocket is down (auto-retries every 1s)

## Files

- `server.js` — Express + WebSocket + chokidar file watcher
- `src/App.jsx` — React UI
- `src/index.css` — styles
- `vite.config.js` — Vite config
- `index.html`, `src/main.jsx` — entrypoints
