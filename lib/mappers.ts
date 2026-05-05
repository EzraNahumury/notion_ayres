import type { RowDataPacket } from "mysql2";
import type {
  BoardGroup,
  Project,
  Task,
  TaskComment,
  WorkflowBranch,
  WorkflowBranchStep,
} from "./types";

// =======================================================
// Mapper DB row (snake_case) → domain object (camelCase).
// =======================================================

export interface TaskRow extends RowDataPacket {
  id: string;
  project_id: string;
  title: string;
  status: string;
  type: "parent" | "branch";
  branch_type: string | null;
  branch_id: string | null;
  parent_id: string | null;
  parent_title: string | null;
  pic: string | null;
  deadline: string | null;
  category: string | null;
  notes: string | null;
  comment_count?: number; // optional saat baru di-insert
  created_at: string;
  updated_at: string;
}

export interface TaskCommentRow extends RowDataPacket {
  id: string;
  task_id: string;
  author: string;
  body: string;
  created_at: string;
}

export interface GroupRow extends RowDataPacket {
  id: string;
  project_id: string;
  name: string;
  color: string;
  sort_order: number;
  hidden: number; // tinyint(1)
  created_at: string;
  updated_at: string;
}

export interface ProjectRow extends RowDataPacket {
  id: string;
  name: string;
  emoji: string | null;
  color: string;
  trigger_group_id: string | null;
  branching_group_id: string | null;
  merge_group_id: string | null;
  done_group_id: string | null;
  trigger_label: string;
  created_at: string;
  updated_at: string;
  task_count?: number;
}

export interface WorkflowBranchRow extends RowDataPacket {
  id: string;
  project_id: string;
  label: string;
  title_prefix: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface WorkflowBranchStepRow extends RowDataPacket {
  id: string;
  branch_id: string;
  group_id: string;
  sort_order: number;
}

export function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    status: row.status,
    type: row.type,
    branchType: row.branch_type,
    branchId: row.branch_id,
    parentId: row.parent_id,
    parentTitle: row.parent_title ?? null,
    pic: row.pic,
    deadline: row.deadline,
    category: row.category,
    notes: row.notes,
    commentCount: Number(row.comment_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTaskComment(row: TaskCommentRow): TaskComment {
  return {
    id: row.id,
    taskId: row.task_id,
    author: row.author,
    body: row.body,
    createdAt: row.created_at,
  };
}

export function mapGroup(row: GroupRow): BoardGroup {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    color: row.color,
    sortOrder: row.sort_order,
    hidden: Boolean(row.hidden),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    color: row.color,
    triggerGroupId: row.trigger_group_id,
    branchingGroupId: row.branching_group_id,
    mergeGroupId: row.merge_group_id,
    doneGroupId: row.done_group_id,
    triggerLabel: row.trigger_label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    taskCount:
      row.task_count !== undefined ? Number(row.task_count) : undefined,
  };
}

export function mapWorkflowBranch(
  row: WorkflowBranchRow,
  steps: WorkflowBranchStep[] = [],
): WorkflowBranch {
  return {
    id: row.id,
    projectId: row.project_id,
    label: row.label,
    titlePrefix: row.title_prefix,
    sortOrder: row.sort_order,
    steps,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapWorkflowBranchStep(
  row: WorkflowBranchStepRow,
): WorkflowBranchStep {
  return {
    id: row.id,
    branchId: row.branch_id,
    groupId: row.group_id,
    sortOrder: row.sort_order,
  };
}
