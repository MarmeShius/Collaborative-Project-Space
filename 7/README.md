# Intern Project Collaboration Board

A small full-stack collaboration app for interns to manage shared projects in real time.

## Stack

- React + Vite frontend
- Node.js + Express backend
- Socket.IO for live synchronization
- File-backed board store for shared task and milestone state

## Run locally

Open two terminals from the repo root.

### 1. Install dependencies

```powershell
npm.cmd --prefix server install
npm.cmd --prefix client install
```

### 2. Start the backend

```powershell
npm.cmd --prefix server run dev
```

The API and Socket.IO server run on `http://localhost:4000`.

### 3. Start the frontend

```powershell
npm.cmd --prefix client run dev
```

The Vite app runs on `http://localhost:5173`.

## Features

- Kanban board with `Backlog`, `In Progress`, `Review`, and `Done` columns
- Drag-and-drop task movement across columns
- Real-time board sync with Socket.IO
- Task sharing for collaborators
- Milestone tracking with progress based on linked tasks
- Activity feed for recent collaboration events
