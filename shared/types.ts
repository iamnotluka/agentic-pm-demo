export interface Task {
  title: string;
  description?: string;
  status: "todo" | "in_progress" | "review" | "blocked" | "done";
  priority: "low" | "medium" | "high" | "critical";
  due_date?: string;            // ISO 8601, e.g. "2026-04-24"
  assignee?: string;            // team member ID
  project_id?: string;
  tags?: string[];
  estimated_hours?: number;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface Note {
  content: string;
  author: string;
  created_at: string;
}

export interface Project {
  name: string;
  description: string;
  owner: string;
  start_date: string;
  end_date?: string;
  status: "planning" | "active" | "on_hold" | "completed";
}

export interface TeamMember {
  name: string;
  role: string;                 // "Backend Engineer", "Designer", etc.
  email: string;
  capacity_hours_per_week?: number;
}