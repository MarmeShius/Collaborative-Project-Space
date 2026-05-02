export const STATUS_ORDER = ["backlog", "in-progress", "review", "done"];

const now = new Date().toISOString();

export function createSeedBoard() {
  return {
    project: {
      id: "intern-project-board",
      name: "Intern Collaboration Hub",
      description: "Coordinate shared project work, milestones, and ownership in real time.",
      collaborators: [
        { id: "c-1", name: "Aisha", role: "Frontend Intern" },
        { id: "c-2", name: "Hamza", role: "Backend Intern" },
        { id: "c-3", name: "Zoya", role: "Product Design Intern" }
      ]
    },
    tasks: [
      {
        id: "task-1",
        title: "Draft dashboard wireframes",
        summary: "Create the first pass for the intern-facing project board experience.",
        status: "backlog",
        priority: "medium",
        assignee: "Zoya",
        project: "Workspace Refresh",
        dueDate: "2026-04-30",
        collaborators: ["Aisha"],
        milestoneId: "milestone-1",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "task-2",
        title: "Set up collaboration API",
        summary: "Create routes for task creation, updates, and collaborator sharing.",
        status: "in-progress",
        priority: "high",
        assignee: "Hamza",
        project: "Workspace Refresh",
        dueDate: "2026-04-28",
        collaborators: ["Aisha"],
        milestoneId: "milestone-1",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "task-3",
        title: "Review milestone reporting",
        summary: "Validate how completion percentages will be shown to the team.",
        status: "review",
        priority: "medium",
        assignee: "Aisha",
        project: "Launch Readiness",
        dueDate: "2026-05-02",
        collaborators: ["Hamza", "Zoya"],
        milestoneId: "milestone-2",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "task-4",
        title: "Publish project kickoff notes",
        summary: "Share agreed scope and success metrics with all interns.",
        status: "done",
        priority: "low",
        assignee: "Aisha",
        project: "Launch Readiness",
        dueDate: "2026-04-23",
        collaborators: ["Hamza"],
        milestoneId: "milestone-2",
        createdAt: now,
        updatedAt: now
      }
    ],
    milestones: [
      {
        id: "milestone-1",
        title: "Board MVP",
        description: "Get the first collaborative board ready for team testing.",
        dueDate: "2026-05-01",
        taskIds: ["task-1", "task-2"],
        createdAt: now,
        updatedAt: now
      },
      {
        id: "milestone-2",
        title: "Launch Readiness",
        description: "Align reporting, docs, and collaboration rituals before rollout.",
        dueDate: "2026-05-05",
        taskIds: ["task-3", "task-4"],
        createdAt: now,
        updatedAt: now
      }
    ],
    activity: [
      {
        id: "activity-1",
        type: "milestone",
        actor: "System",
        message: "Board initialized with starter tasks for the intern project.",
        createdAt: now
      }
    ]
  };
}
