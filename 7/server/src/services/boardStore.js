import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STATUS_ORDER, createSeedBoard } from "../data/seed.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, "..", "data", "board.json");

function ensureStoreFile() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(createSeedBoard(), null, 2));
  }
}

function readBoard() {
  ensureStoreFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeBoard(board) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(board, null, 2));
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeList(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  }

  return [...new Set(String(value).split(",").map((item) => item.trim()).filter(Boolean))];
}

function sortTasks(tasks) {
  return [...tasks].sort((left, right) => {
    const statusDelta = STATUS_ORDER.indexOf(left.status) - STATUS_ORDER.indexOf(right.status);
    if (statusDelta !== 0) {
      return statusDelta;
    }

    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });
}

function milestoneProgress(milestone, tasks) {
  const relatedTasks = tasks.filter((task) => milestone.taskIds.includes(task.id));
  if (!relatedTasks.length) {
    return { total: 0, completed: 0, percent: 0 };
  }

  const completed = relatedTasks.filter((task) => task.status === "done").length;
  return {
    total: relatedTasks.length,
    completed,
    percent: Math.round((completed / relatedTasks.length) * 100)
  };
}

function decorateBoard(board) {
  const tasks = sortTasks(board.tasks);
  const milestones = board.milestones.map((milestone) => ({
    ...milestone,
    progress: milestoneProgress(milestone, tasks)
  }));

  const statusCounts = STATUS_ORDER.reduce((counts, status) => {
    counts[status] = tasks.filter((task) => task.status === status).length;
    return counts;
  }, {});

  const completedTasks = tasks.filter((task) => task.status === "done").length;

  return {
    ...board,
    tasks,
    milestones,
    metrics: {
      totalTasks: tasks.length,
      completedTasks,
      milestoneCount: milestones.length,
      completionRate: tasks.length ? Math.round((completedTasks / tasks.length) * 100) : 0,
      statusCounts
    }
  };
}

class BoardStore {
  getBoard() {
    return decorateBoard(readBoard());
  }

  save(board) {
    writeBoard(board);
    return decorateBoard(board);
  }

  addActivity(board, { actor, type, message }) {
    const entry = {
      id: createId("activity"),
      actor: actor || "Teammate",
      type,
      message,
      createdAt: new Date().toISOString()
    };

    board.activity = [entry, ...(board.activity || [])].slice(0, 12);
  }

  createTask(payload) {
    const board = readBoard();
    const timestamp = new Date().toISOString();
    const task = {
      id: createId("task"),
      title: payload.title?.trim(),
      summary: payload.summary?.trim() || "",
      status: STATUS_ORDER.includes(payload.status) ? payload.status : "backlog",
      priority: ["low", "medium", "high"].includes(payload.priority) ? payload.priority : "medium",
      assignee: payload.assignee?.trim() || "Unassigned",
      project: payload.project?.trim() || "Shared Project",
      dueDate: payload.dueDate || "",
      collaborators: normalizeList(payload.collaborators),
      milestoneId: payload.milestoneId || "",
      createdAt: timestamp,
      updatedAt: timestamp
    };

    if (!task.title) {
      throw new Error("Task title is required.");
    }

    board.tasks.push(task);

    const milestone = board.milestones.find((item) => item.id === task.milestoneId);
    if (milestone && !milestone.taskIds.includes(task.id)) {
      milestone.taskIds.push(task.id);
      milestone.updatedAt = timestamp;
    }

    this.addActivity(board, {
      actor: task.assignee,
      type: "task",
      message: `created "${task.title}" in ${task.status.replace("-", " ")}.`
    });

    return this.save(board);
  }

  updateTask(taskId, patch) {
    const board = readBoard();
    const task = board.tasks.find((item) => item.id === taskId);

    if (!task) {
      throw new Error("Task not found.");
    }

    const previousStatus = task.status;
    const previousMilestoneId = task.milestoneId;
    task.title = patch.title?.trim() || task.title;
    task.summary = patch.summary !== undefined ? patch.summary.trim() : task.summary;
    task.status = STATUS_ORDER.includes(patch.status) ? patch.status : task.status;
    task.priority = ["low", "medium", "high"].includes(patch.priority) ? patch.priority : task.priority;
    task.assignee = patch.assignee?.trim() || task.assignee;
    task.project = patch.project?.trim() || task.project;
    task.dueDate = patch.dueDate !== undefined ? patch.dueDate : task.dueDate;
    task.collaborators = patch.collaborators ? normalizeList(patch.collaborators) : task.collaborators;
    task.milestoneId = patch.milestoneId !== undefined ? patch.milestoneId : task.milestoneId;
    task.updatedAt = new Date().toISOString();

    if (previousMilestoneId !== task.milestoneId) {
      const previousMilestone = board.milestones.find((item) => item.id === previousMilestoneId);
      const nextMilestone = board.milestones.find((item) => item.id === task.milestoneId);

      if (previousMilestone) {
        previousMilestone.taskIds = previousMilestone.taskIds.filter((id) => id !== task.id);
        previousMilestone.updatedAt = task.updatedAt;
      }

      if (nextMilestone && !nextMilestone.taskIds.includes(task.id)) {
        nextMilestone.taskIds.push(task.id);
        nextMilestone.updatedAt = task.updatedAt;
      }
    }

    this.addActivity(board, {
      actor: patch.actor || task.assignee,
      type: "task",
      message:
        previousStatus !== task.status
          ? `moved "${task.title}" to ${task.status.replace("-", " ")}.`
          : `updated "${task.title}".`
    });

    return this.save(board);
  }

  deleteTask(taskId) {
    const board = readBoard();
    const task = board.tasks.find((item) => item.id === taskId);

    if (!task) {
      throw new Error("Task not found.");
    }

    board.tasks = board.tasks.filter((item) => item.id !== taskId);
    board.milestones = board.milestones.map((milestone) => ({
      ...milestone,
      taskIds: milestone.taskIds.filter((id) => id !== taskId),
      updatedAt: new Date().toISOString()
    }));

    this.addActivity(board, {
      actor: "System",
      type: "task",
      message: `removed "${task.title}" from the board.`
    });

    return this.save(board);
  }

  shareTask(taskId, payload) {
    const board = readBoard();
    const task = board.tasks.find((item) => item.id === taskId);

    if (!task) {
      throw new Error("Task not found.");
    }

    const collaborators = normalizeList([
      ...task.collaborators,
      payload.collaborator,
      ...(payload.collaborators || [])
    ]);

    task.collaborators = collaborators;
    task.updatedAt = new Date().toISOString();

    this.addActivity(board, {
      actor: payload.actor || "Teammate",
      type: "share",
      message: `shared "${task.title}" with ${collaborators.join(", ")}.`
    });

    return this.save(board);
  }

  createMilestone(payload) {
    const board = readBoard();
    const timestamp = new Date().toISOString();
    const milestone = {
      id: createId("milestone"),
      title: payload.title?.trim(),
      description: payload.description?.trim() || "",
      dueDate: payload.dueDate || "",
      taskIds: normalizeList(payload.taskIds),
      createdAt: timestamp,
      updatedAt: timestamp
    };

    if (!milestone.title) {
      throw new Error("Milestone title is required.");
    }

    board.milestones.push(milestone);
    board.tasks = board.tasks.map((task) =>
      milestone.taskIds.includes(task.id)
        ? { ...task, milestoneId: milestone.id, updatedAt: timestamp }
        : task
    );

    this.addActivity(board, {
      actor: "Project Lead",
      type: "milestone",
      message: `created milestone "${milestone.title}".`
    });

    return this.save(board);
  }

  updateMilestone(milestoneId, patch) {
    const board = readBoard();
    const milestone = board.milestones.find((item) => item.id === milestoneId);

    if (!milestone) {
      throw new Error("Milestone not found.");
    }

    milestone.title = patch.title?.trim() || milestone.title;
    milestone.description = patch.description !== undefined ? patch.description.trim() : milestone.description;
    milestone.dueDate = patch.dueDate !== undefined ? patch.dueDate : milestone.dueDate;
    milestone.taskIds = patch.taskIds ? normalizeList(patch.taskIds) : milestone.taskIds;
    milestone.updatedAt = new Date().toISOString();

    board.tasks = board.tasks.map((task) => {
      if (milestone.taskIds.includes(task.id)) {
        return { ...task, milestoneId, updatedAt: milestone.updatedAt };
      }

      if (task.milestoneId === milestoneId) {
        return { ...task, milestoneId: "", updatedAt: milestone.updatedAt };
      }

      return task;
    });

    this.addActivity(board, {
      actor: "Project Lead",
      type: "milestone",
      message: `updated milestone "${milestone.title}".`
    });

    return this.save(board);
  }
}

export const boardStore = new BoardStore();
