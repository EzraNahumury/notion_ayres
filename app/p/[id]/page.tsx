import { notFound } from "next/navigation";
import { getPool } from "@/lib/db";
import {
  mapGroup,
  mapProject,
  mapTask,
  mapWorkflowBranch,
  mapWorkflowBranchStep,
  type GroupRow,
  type ProjectRow,
  type TaskRow,
  type WorkflowBranchRow,
  type WorkflowBranchStepRow,
} from "@/lib/mappers";
import type {
  WorkflowBranch,
  WorkflowBranchStep,
  WorkflowConfig,
} from "@/lib/types";
import Board from "@/components/Board";

export const dynamic = "force-dynamic";

async function loadBoard(projectId: string) {
  const pool = getPool();
  const [projects] = await pool.query<ProjectRow[]>(
    `SELECT p.id, p.name, p.emoji, p.color,
            p.trigger_group_id, p.branching_group_id,
            p.merge_group_id, p.done_group_id, p.trigger_label,
            p.created_at, p.updated_at, NULL AS task_count
       FROM projects p WHERE p.id = ? LIMIT 1`,
    [projectId],
  );
  if (projects.length === 0) return null;

  const [allProjects] = await pool.query<ProjectRow[]>(
    `SELECT p.id, p.name, p.emoji, p.color,
            p.trigger_group_id, p.branching_group_id,
            p.merge_group_id, p.done_group_id, p.trigger_label,
            p.created_at, p.updated_at, NULL AS task_count
       FROM projects p
       ORDER BY p.created_at ASC`,
  );

  const [groupsRows] = await pool.query<GroupRow[]>(
    `SELECT * FROM board_groups
       WHERE project_id = ?
       ORDER BY sort_order ASC, name ASC`,
    [projectId],
  );

  const [taskRows] = await pool.query<TaskRow[]>(
    `SELECT t.id, t.project_id, t.title, t.status, t.type, t.branch_type, t.branch_id,
            t.parent_id, p.title AS parent_title,
            t.pic, t.deadline, t.category, t.notes,
            (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count,
            t.created_at, t.updated_at
       FROM tasks t
       LEFT JOIN tasks p ON p.id = t.parent_id
       WHERE t.project_id = ?
       ORDER BY t.created_at ASC`,
    [projectId],
  );

  const [branchRows] = await pool.query<WorkflowBranchRow[]>(
    `SELECT id, project_id, label, title_prefix, sort_order, created_at, updated_at
       FROM workflow_branches
       WHERE project_id = ?
       ORDER BY sort_order ASC, created_at ASC`,
    [projectId],
  );
  const [stepRows] = await pool.query<WorkflowBranchStepRow[]>(
    `SELECT s.id, s.branch_id, s.group_id, s.sort_order
       FROM workflow_branch_steps s
       JOIN workflow_branches wb ON wb.id = s.branch_id
       WHERE wb.project_id = ?
       ORDER BY s.sort_order ASC`,
    [projectId],
  );
  const stepsByBranch = new Map<string, WorkflowBranchStep[]>();
  for (const r of stepRows) {
    const arr = stepsByBranch.get(r.branch_id) ?? [];
    arr.push(mapWorkflowBranchStep(r));
    stepsByBranch.set(r.branch_id, arr);
  }
  const branches: WorkflowBranch[] = branchRows.map((r) =>
    mapWorkflowBranch(r, stepsByBranch.get(r.id) ?? []),
  );

  const project = mapProject(projects[0]);
  const workflow: WorkflowConfig = {
    triggerGroupId: project.triggerGroupId,
    branchingGroupId: project.branchingGroupId,
    mergeGroupId: project.mergeGroupId,
    doneGroupId: project.doneGroupId,
    triggerLabel: project.triggerLabel,
    branches,
  };

  return {
    project,
    allProjects: allProjects.map(mapProject),
    groups: groupsRows.map(mapGroup),
    tasks: taskRows.map(mapTask),
    workflow,
  };
}

export default async function ProjectBoardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await loadBoard(id);
  if (!data) notFound();

  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <Board
        project={data.project}
        allProjects={data.allProjects}
        initialGroups={data.groups}
        initialTasks={data.tasks}
        initialWorkflow={data.workflow}
      />
    </main>
  );
}
