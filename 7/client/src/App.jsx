import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";
const STATUSES = [
  { id: "backlog", label: "Backlog" },
  { id: "in-progress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" }
];
const STATUS_LABELS = Object.fromEntries(STATUSES.map((status) => [status.id, status.label]));

const emptyTaskForm = {
  title: "",
  summary: "",
  assignee: "",
  project: "",
  dueDate: "",
  priority: "medium",
  status: "backlog",
  collaborators: "",
  milestoneId: ""
};

const emptyMilestoneForm = {
  title: "",
  description: "",
  dueDate: "",
  taskIds: []
};

const priorityTone = {
  low: "priority-low",
  medium: "priority-medium",
  high: "priority-high"
};

function formatDate(value) {
  if (!value) return "No due date";
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
}

function getInitials(name) {
  return String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function MetricCard({ label, value }) {
  return (
    <article className="metric-card">
      <span className="metric-card__label">{label}</span>
      <strong className="metric-card__value">{value}</strong>
    </article>
  );
}

function TaskCard({ task, milestoneTitle, onStatusChange, onShare, onDelete, dragHandlers, isSelected, onSelect }) {
  const [collaborator, setCollaborator] = useState("");

  const handleShare = async (event) => {
    event.preventDefault();
    if (!collaborator.trim()) return;
    await onShare(task.id, collaborator.trim());
    setCollaborator("");
  };

  return (
    <article
      className={`task-card${isSelected ? " task-card--selected" : ""}`}
      draggable
      onClick={() => onSelect(task.id)}
      onDragStart={() => dragHandlers.onDragStart(task.id)}
      onDragEnd={dragHandlers.onDragEnd}
    >
      <div className="task-card__topline">
        <div className="task-card__labels">
          <span className="pill pill-project">{task.project}</span>
          <span className={`pill ${priorityTone[task.priority]}`}>{task.priority}</span>
        </div>
        <button className="icon-button" type="button" onClick={() => onDelete(task.id)}>
          Remove
        </button>
      </div>
      <h3>{task.title}</h3>
      <p>{task.summary}</p>
      <div className="task-card__details">
        <span>Owner</span>
        <strong>{task.assignee}</strong>
      </div>
      <div className="task-card__details">
        <span>Milestone</span>
        <strong>{milestoneTitle || "No milestone"}</strong>
      </div>
      <div className="task-card__footer">
        <div className="task-card__avatars">
          {(task.collaborators || []).length ? (
            (task.collaborators || []).map((name) => (
              <span key={`${task.id}-${name}`} className="avatar-chip" title={name}>
                {getInitials(name)}
              </span>
            ))
          ) : (
            <span className="task-card__muted">Solo task</span>
          )}
        </div>
        <span className="task-card__due">{formatDate(task.dueDate)}</span>
      </div>
      <div className="task-card__actions">
        <select value={task.status} onChange={(event) => onStatusChange(task.id, event.target.value)}>
          {STATUSES.map((status) => (
            <option key={status.id} value={status.id}>
              {status.label}
            </option>
          ))}
        </select>
      </div>
      <form className="share-form" onSubmit={handleShare}>
        <input
          type="text"
          placeholder="Invite collaborator"
          value={collaborator}
          onChange={(event) => setCollaborator(event.target.value)}
        />
        <button type="submit">Add</button>
      </form>
    </article>
  );
}

function MilestoneCard({ milestone }) {
  return (
    <article className="milestone-card">
      <div className="milestone-card__header">
        <div>
          <h3>{milestone.title}</h3>
          <p>{milestone.description}</p>
        </div>
        <span className="pill">{milestone.dueDate || "No deadline"}</span>
      </div>
      <div className="progress-row">
        <div className="progress-track">
          <div className="progress-track__fill" style={{ width: `${milestone.progress.percent}%` }} />
        </div>
        <strong>{milestone.progress.percent}%</strong>
      </div>
      <p className="milestone-card__summary">
        {milestone.progress.completed}/{milestone.progress.total} linked tasks completed
      </p>
    </article>
  );
}

export default function App() {
  const [board, setBoard] = useState(null);
  const [taskForm, setTaskForm] = useState(emptyTaskForm);
  const [milestoneForm, setMilestoneForm] = useState(emptyMilestoneForm);
  const [draggingTaskId, setDraggingTaskId] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const socket = io(API_BASE, { transports: ["websocket"] });

    fetch(`${API_BASE}/api/board`, { signal: controller.signal })
      .then((response) => response.json())
      .then((payload) => setBoard(payload))
      .catch((fetchError) => {
        if (fetchError.name !== "AbortError") {
          setError("Unable to load board data.");
        }
      });

    socket.on("board:state", (payload) => {
      setBoard(payload);
      setError("");
    });

    return () => {
      controller.abort();
      socket.disconnect();
    };
  }, []);

  const tasksByStatus = useMemo(() => {
    const groups = Object.fromEntries(STATUSES.map((status) => [status.id, []]));
    for (const task of board?.tasks || []) {
      groups[task.status].push(task);
    }
    return groups;
  }, [board]);

  const milestoneMap = useMemo(
    () => Object.fromEntries((board?.milestones || []).map((milestone) => [milestone.id, milestone.title])),
    [board]
  );

  useEffect(() => {
    if (!board?.tasks?.length) {
      setSelectedTaskId("");
      return;
    }

    const stillExists = board.tasks.some((task) => task.id === selectedTaskId);
    if (!stillExists) {
      setSelectedTaskId(board.tasks[0].id);
    }
  }, [board, selectedTaskId]);

  const request = async (path, options) => {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({ message: "Request failed." }));
      throw new Error(payload.message || "Request failed.");
    }

    return response.json();
  };

  const handleTaskSubmit = async (event) => {
    event.preventDefault();

    try {
      await request("/api/tasks", {
        method: "POST",
        body: JSON.stringify(taskForm)
      });
      setTaskForm(emptyTaskForm);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleMilestoneSubmit = async (event) => {
    event.preventDefault();

    try {
      await request("/api/milestones", {
        method: "POST",
        body: JSON.stringify(milestoneForm)
      });
      setMilestoneForm(emptyMilestoneForm);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleStatusChange = async (taskId, status) => {
    try {
      await request(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, actor: "Board" })
      });
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleTaskDrop = async (status) => {
    if (!draggingTaskId) return;
    await handleStatusChange(draggingTaskId, status);
    setDraggingTaskId("");
  };

  const handleShare = async (taskId, collaborator) => {
    try {
      await request(`/api/tasks/${taskId}/share`, {
        method: "POST",
        body: JSON.stringify({ collaborator, actor: "Teammate" })
      });
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleDelete = async (taskId) => {
    try {
      await request(`/api/tasks/${taskId}`, { method: "DELETE" });
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const metrics = board?.metrics || {
    totalTasks: 0,
    completedTasks: 0,
    milestoneCount: 0,
    completionRate: 0
  };

  const collaborators = board?.project?.collaborators || [];
  const selectedTask = (board?.tasks || []).find((task) => task.id === selectedTaskId) || null;
  const selectedMilestoneTitle = selectedTask ? milestoneMap[selectedTask.milestoneId] : "";

  return (
    <div className="app-shell">
      <header className="board-header">
        <div className="board-header__topbar">
          <div>
            <span className="eyebrow">Live Project Board</span>
            <h1>{board?.project?.name || "Intern Collaboration Hub"}</h1>
          </div>
          <div className="board-header__avatars">
            {collaborators.map((member) => (
              <span key={member.id} className="board-member" title={`${member.name} - ${member.role}`}>
                {getInitials(member.name)}
              </span>
            ))}
          </div>
        </div>
        <div className="board-header__meta">
          <p>{board?.project?.description || "Shared workspace for real-time task coordination and milestone tracking."}</p>
          <div className="hero__stats">
            <MetricCard label="Tasks" value={metrics.totalTasks} />
            <MetricCard label="Done" value={metrics.completedTasks} />
            <MetricCard label="Milestones" value={metrics.milestoneCount} />
            <MetricCard label="Progress" value={`${metrics.completionRate}%`} />
          </div>
        </div>
      </header>

      {error ? <div className="banner-error">{error}</div> : null}

      <main className="layout-grid">
        <aside className="sidebar sidebar--left">
          <section className="sidebar-section sidebar-section--detail">
            <div className="panel__header">
              <div>
                <span className="eyebrow">Details</span>
                <h2>{selectedTask ? "Selected card" : "Board snapshot"}</h2>
              </div>
            </div>

            {selectedTask ? (
              <div className="detail-card">
                <div className="detail-card__labels">
                  <span className="pill pill-project">{selectedTask.project}</span>
                  <span className={`pill ${priorityTone[selectedTask.priority]}`}>{selectedTask.priority}</span>
                </div>
                <h3>{selectedTask.title}</h3>
                <p>{selectedTask.summary || "No summary added yet."}</p>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span>Status</span>
                    <strong>{STATUS_LABELS[selectedTask.status]}</strong>
                  </div>
                  <div className="detail-item">
                    <span>Owner</span>
                    <strong>{selectedTask.assignee}</strong>
                  </div>
                  <div className="detail-item">
                    <span>Due</span>
                    <strong>{formatDate(selectedTask.dueDate)}</strong>
                  </div>
                  <div className="detail-item">
                    <span>Milestone</span>
                    <strong>{selectedMilestoneTitle || "No milestone"}</strong>
                  </div>
                </div>
                <div className="detail-team">
                  <span className="eyebrow">Collaborators</span>
                  <div className="detail-team__chips">
                    {(selectedTask.collaborators || []).length ? (
                      selectedTask.collaborators.map((name) => (
                        <span key={`${selectedTask.id}-${name}-detail`} className="member-pill">
                          {name}
                        </span>
                      ))
                    ) : (
                      <span className="task-card__muted">No collaborators added</span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="detail-card">
                <h3>{board?.project?.name || "Intern Collaboration Hub"}</h3>
                <p>{board?.project?.description || "Select a card to inspect its status, owner, and milestone."}</p>
              </div>
            )}
          </section>

          <section className="sidebar-section">
            <div className="panel__header">
              <div>
                <span className="eyebrow">Status</span>
                <h2>Workflow snapshot</h2>
              </div>
            </div>

            <div className="status-stack">
              {STATUSES.map((status) => {
                const count = metrics.statusCounts?.[status.id] || 0;
                const width = metrics.totalTasks ? Math.max((count / metrics.totalTasks) * 100, count ? 10 : 0) : 0;

                return (
                  <div key={status.id} className="status-row">
                    <div className="status-row__label">
                      <span>{status.label}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="status-bar">
                      <div className="status-bar__fill" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="sidebar-section">
            <div className="panel__header">
              <div>
                <span className="eyebrow">Team</span>
                <h2>Project members</h2>
              </div>
            </div>

            <div className="team-list">
              {collaborators.map((member) => (
                <article key={member.id} className="team-member">
                  <span className="board-member">{getInitials(member.name)}</span>
                  <div>
                    <strong>{member.name}</strong>
                    <p>{member.role}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="sidebar-section">
            <div className="panel__header">
              <div>
                <span className="eyebrow">Add Card</span>
                <h2>Create shared work</h2>
              </div>
            </div>

            <form className="stack-form" onSubmit={handleTaskSubmit}>
              <input
                type="text"
                placeholder="Task title"
                value={taskForm.title}
                onChange={(event) => setTaskForm((current) => ({ ...current, title: event.target.value }))}
                required
              />
              <textarea
                placeholder="Task summary"
                value={taskForm.summary}
                onChange={(event) => setTaskForm((current) => ({ ...current, summary: event.target.value }))}
                rows="3"
              />
              <div className="field-row">
                <input
                  type="text"
                  placeholder="Assignee"
                  value={taskForm.assignee}
                  onChange={(event) => setTaskForm((current) => ({ ...current, assignee: event.target.value }))}
                />
                <input
                  type="text"
                  placeholder="Project name"
                  value={taskForm.project}
                  onChange={(event) => setTaskForm((current) => ({ ...current, project: event.target.value }))}
                />
              </div>
              <div className="field-row">
                <select
                  value={taskForm.status}
                  onChange={(event) => setTaskForm((current) => ({ ...current, status: event.target.value }))}
                >
                  {STATUSES.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.label}
                    </option>
                  ))}
                </select>
                <select
                  value={taskForm.priority}
                  onChange={(event) => setTaskForm((current) => ({ ...current, priority: event.target.value }))}
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="high">High priority</option>
                </select>
              </div>
              <div className="field-row">
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(event) => setTaskForm((current) => ({ ...current, dueDate: event.target.value }))}
                />
                <select
                  value={taskForm.milestoneId}
                  onChange={(event) => setTaskForm((current) => ({ ...current, milestoneId: event.target.value }))}
                >
                  <option value="">No milestone</option>
                  {(board?.milestones || []).map((milestone) => (
                    <option key={milestone.id} value={milestone.id}>
                      {milestone.title}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="Collaborators, comma separated"
                value={taskForm.collaborators}
                onChange={(event) => setTaskForm((current) => ({ ...current, collaborators: event.target.value }))}
              />
              <button type="submit">Create task</button>
            </form>
          </section>

          <section className="sidebar-section">
            <div className="panel__header">
              <div>
                <span className="eyebrow">Milestones</span>
                <h2>Track delivery</h2>
              </div>
            </div>

            <form className="stack-form" onSubmit={handleMilestoneSubmit}>
              <input
                type="text"
                placeholder="Milestone title"
                value={milestoneForm.title}
                onChange={(event) => setMilestoneForm((current) => ({ ...current, title: event.target.value }))}
                required
              />
              <textarea
                rows="3"
                placeholder="Milestone description"
                value={milestoneForm.description}
                onChange={(event) =>
                  setMilestoneForm((current) => ({ ...current, description: event.target.value }))
                }
              />
              <input
                type="date"
                value={milestoneForm.dueDate}
                onChange={(event) => setMilestoneForm((current) => ({ ...current, dueDate: event.target.value }))}
              />
              <label className="checkbox-group">
                {(board?.tasks || []).map((task) => (
                  <span key={task.id}>
                    <input
                      type="checkbox"
                      checked={milestoneForm.taskIds.includes(task.id)}
                      onChange={(event) =>
                        setMilestoneForm((current) => ({
                          ...current,
                          taskIds: event.target.checked
                            ? [...current.taskIds, task.id]
                            : current.taskIds.filter((id) => id !== task.id)
                        }))
                      }
                    />
                    {task.title}
                  </span>
                ))}
              </label>
              <button type="submit">Create milestone</button>
            </form>

            <div className="milestone-stack">
              {(board?.milestones || []).map((milestone) => (
                <MilestoneCard key={milestone.id} milestone={milestone} />
              ))}
            </div>
          </section>

          <section className="sidebar-section">
            <div className="panel__header">
              <div>
                <span className="eyebrow">Activity</span>
                <h2>Recent collaboration</h2>
              </div>
            </div>

            <div className="activity-list">
              {(board?.activity || []).map((entry) => (
                <article key={entry.id} className="activity-item">
                  <strong>{entry.actor}</strong>
                  <p>{entry.message}</p>
                  <span>{new Date(entry.createdAt).toLocaleString()}</span>
                </article>
              ))}
            </div>
          </section>
        </aside>

        <section className="board-surface">
          <div className="panel__header panel__header--board">
            <div>
              <span className="eyebrow">Kanban Workflow</span>
              <h2>Drag cards across the board</h2>
            </div>
            <p>Each list stays live across teammates, so task changes and shared ownership show up instantly.</p>
          </div>

          <div className="board-columns">
            {STATUSES.map((status) => (
              <section
                key={status.id}
                className="board-column"
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => handleTaskDrop(status.id)}
              >
                <header className="board-column__header">
                  <div className="board-column__title">
                    <h3>{status.label}</h3>
                    <span className="board-column__count">{tasksByStatus[status.id]?.length || 0}</span>
                  </div>
                </header>

                <div className="board-column__cards">
                  {(tasksByStatus[status.id] || []).map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      milestoneTitle={milestoneMap[task.milestoneId]}
                      onStatusChange={handleStatusChange}
                      onShare={handleShare}
                      onDelete={handleDelete}
                      onSelect={setSelectedTaskId}
                      isSelected={task.id === selectedTaskId}
                      dragHandlers={{
                        onDragStart: setDraggingTaskId,
                        onDragEnd: () => setDraggingTaskId("")
                      }}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
