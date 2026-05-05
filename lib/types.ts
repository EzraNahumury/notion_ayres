// =======================================================
// Domain types — dipakai di API & frontend.
// =======================================================

export type TaskType = "parent" | "branch";

// Catatan: tidak ada lagi konstanta status global — setiap project
// bisa mendefinisikan group mana yang berperan sebagai trigger /
// branching limbo / merge target / done limbo lewat WorkflowConfig.
// Konstanta lama dipertahankan sebagai fallback untuk seed default.
export const DEFAULT_TRIGGER_LABEL = "Selesai Approval";

export interface Project {
  id: string;
  name: string;
  emoji: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
  // Workflow config — id refs ke board_groups; bisa null kalau group
  // dihapus, UI mesti minta user re-config.
  triggerGroupId: string | null;
  branchingGroupId: string | null;
  mergeGroupId: string | null;
  doneGroupId: string | null;
  triggerLabel: string;
  taskCount?: number;
}

export interface WorkflowBranchStep {
  id: string;
  branchId: string;
  groupId: string;
  sortOrder: number;
}

export interface WorkflowBranch {
  id: string;
  projectId: string;
  label: string;        // mis. "Produksi"
  titlePrefix: string;  // mis. "PRODUKSI - "
  sortOrder: number;
  steps: WorkflowBranchStep[]; // urutan group yang dilewati branch task
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowConfig {
  triggerGroupId: string | null;
  branchingGroupId: string | null;
  mergeGroupId: string | null;
  doneGroupId: string | null;
  triggerLabel: string;
  branches: WorkflowBranch[];
}

export interface WorkflowConfigInput {
  triggerGroupId: string | null;
  branchingGroupId: string | null;
  mergeGroupId: string | null;
  doneGroupId: string | null;
  triggerLabel: string;
  branches: Array<{
    id?: string;
    label: string;
    titlePrefix: string;
    sortOrder?: number;
    steps: Array<{ groupId: string; sortOrder?: number }>;
  }>;
}

export interface BoardGroup {
  id: string;
  projectId: string;
  name: string;
  color: string;
  sortOrder: number;
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  status: string;
  type: TaskType;
  branchType: string | null;     // label dari workflow_branches saat insert
  branchId: string | null;       // id workflow_branches yg melahirkan
  parentId: string | null;
  parentTitle: string | null;    // di-join saat GET
  pic: string | null;
  deadline: string | null; // ISO date "YYYY-MM-DD"
  category: string | null;
  notes: string | null;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface NewProjectInput {
  name: string;
  emoji?: string | null;
  color?: string;
}

export interface UpdateProjectInput {
  name?: string;
  emoji?: string | null;
  color?: string;
}

// Default board groups yang di-seed setiap project baru.
// Identik dengan layout produksi retail.
export const DEFAULT_GROUPS_TEMPLATE: ReadonlyArray<{
  name: string;
  color: string;
  sortOrder: number;
  hidden: boolean;
}> = [
  { name: "Design",              color: "#6366F1", sortOrder: 10,  hidden: false },
  { name: "TechPack",            color: "#8B5CF6", sortOrder: 20,  hidden: false },
  { name: "Sampling",            color: "#A855F7", sortOrder: 30,  hidden: false },
  { name: "Approval",            color: "#F59E0B", sortOrder: 40,  hidden: false },
  { name: "Produksi",            color: "#10B981", sortOrder: 50,  hidden: false },
  { name: "Take Media",          color: "#EC4899", sortOrder: 60,  hidden: false },
  { name: "Marketplace & Sales", color: "#06B6D4", sortOrder: 70,  hidden: false },
  { name: "Finishing",           color: "#14B8A6", sortOrder: 80,  hidden: false },
  { name: "Branching",           color: "#F43F5E", sortOrder: 90,  hidden: true  },
  { name: "Done",                color: "#71717A", sortOrder: 100, hidden: true  },
];

export interface NewTaskInput {
  title: string;
  status: string;
  pic?: string | null;
  deadline?: string | null;
  category?: string | null;
  notes?: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  status?: string;
  pic?: string | null;
  deadline?: string | null;
  category?: string | null;
  notes?: string | null;
}

export interface NewGroupInput {
  name: string;
  color?: string;
  sortOrder?: number;
  hidden?: boolean;
}

export interface UpdateGroupInput {
  name?: string;
  color?: string;
  sortOrder?: number;
  hidden?: boolean;
}
