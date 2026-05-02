import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { boardStore } from "./services/boardStore.js";

const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ["GET", "POST", "PATCH", "DELETE"]
  }
});

app.use(
  cors({
    origin: CLIENT_ORIGIN
  })
);
app.use(express.json());

function broadcastBoard(eventName = "board:state", board = boardStore.getBoard()) {
  io.emit(eventName, board);
}

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get("/api/board", (_request, response) => {
  response.json(boardStore.getBoard());
});

app.get("/api/tasks", (_request, response) => {
  response.json(boardStore.getBoard().tasks);
});

app.post("/api/tasks", (request, response) => {
  try {
    const board = boardStore.createTask(request.body);
    broadcastBoard("board:state", board);
    response.status(201).json(board);
  } catch (error) {
    response.status(400).json({ message: error.message });
  }
});

app.patch("/api/tasks/:taskId", (request, response) => {
  try {
    const board = boardStore.updateTask(request.params.taskId, request.body);
    broadcastBoard("board:state", board);
    response.json(board);
  } catch (error) {
    response.status(404).json({ message: error.message });
  }
});

app.delete("/api/tasks/:taskId", (request, response) => {
  try {
    const board = boardStore.deleteTask(request.params.taskId);
    broadcastBoard("board:state", board);
    response.json(board);
  } catch (error) {
    response.status(404).json({ message: error.message });
  }
});

app.post("/api/tasks/:taskId/share", (request, response) => {
  try {
    const board = boardStore.shareTask(request.params.taskId, request.body);
    broadcastBoard("board:state", board);
    response.json(board);
  } catch (error) {
    response.status(404).json({ message: error.message });
  }
});

app.get("/api/milestones", (_request, response) => {
  response.json(boardStore.getBoard().milestones);
});

app.post("/api/milestones", (request, response) => {
  try {
    const board = boardStore.createMilestone(request.body);
    broadcastBoard("board:state", board);
    response.status(201).json(board);
  } catch (error) {
    response.status(400).json({ message: error.message });
  }
});

app.patch("/api/milestones/:milestoneId", (request, response) => {
  try {
    const board = boardStore.updateMilestone(request.params.milestoneId, request.body);
    broadcastBoard("board:state", board);
    response.json(board);
  } catch (error) {
    response.status(404).json({ message: error.message });
  }
});

io.on("connection", (socket) => {
  socket.emit("board:state", boardStore.getBoard());

  socket.on("board:refresh", () => {
    socket.emit("board:state", boardStore.getBoard());
  });
});

httpServer.listen(PORT, () => {
  console.log(`Collaboration server listening on http://localhost:${PORT}`);
});
