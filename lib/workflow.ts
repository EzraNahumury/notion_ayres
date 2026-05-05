import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { withTx } from "./db";
import { newId } from "./id";

// =======================================================
// Workflow logic — config dibaca dinamis dari tabel
// projects + workflow_branches + workflow_branch_steps.
// =======================================================

export class WorkflowError extends Error {
  constructor(
    public readonly code:
      | "NOT_FOUND"
      | "WRONG_STATE"
      | "ALREADY_BRANCHED"
      | "INVALID_TYPE"
      | "CONFIG_INCOMPLETE",
    message: string,
  ) {
    super(message);
    this.name = "WorkflowError";
  }
}

interface ProjectConfigRow extends RowDataPacket {
  id: string;
  trigger_group_id: string | null;
  branching_group_id: string | null;
  merge_group_id: string | null;
  done_group_id: string | null;
}

interface ParentRow extends RowDataPacket {
  id: string;
  project_id: string;
  title: string;
  type: "parent" | "branch";
  status: string;
}

interface SlotRow extends RowDataPacket {
  id: string;
  label: string;
  title_prefix: string;
  sort_order: number;
}

interface BranchRow extends RowDataPacket {
  id: string;
  project_id: string;
  type: "parent" | "branch";
  status: string;
  parent_id: string | null;
  branch_id: string | null;
}

interface NameRow extends RowDataPacket {
  name: string;
}

async function getGroupName(
  conn: import("mysql2/promise").PoolConnection,
  groupId: string | null,
): Promise<string | null> {
  if (!groupId) return null;
  const [rows] = await conn.query<NameRow[]>(
    `SELECT name FROM board_groups WHERE id = ? LIMIT 1`,
    [groupId],
  );
  return rows[0]?.name ?? null;
}

// -------------------------------------------------------
// completeApproval(parentId)
// 1. Validate trigger config & parent state.
// 2. Loop tiap branch slot → ambil step pertama (sort_order asc) →
//    INSERT branch task dengan status = nama group step pertama itu,
//    plus branch_id = slot.id, branch_type = slot.label.
// 3. UPDATE parent → branching limbo.
// -------------------------------------------------------
export async function completeApproval(parentId: string): Promise<void> {
  await withTx(async (conn) => {
    const [parents] = await conn.query<ParentRow[]>(
      `SELECT id, project_id, title, type, status
         FROM tasks WHERE id = ? FOR UPDATE`,
      [parentId],
    );
    const parent = parents[0];
    if (!parent) throw new WorkflowError("NOT_FOUND", "Parent task tidak ditemukan");
    if (parent.type !== "parent")
      throw new WorkflowError("INVALID_TYPE", "Hanya parent task yang bisa di-trigger");

    const [projects] = await conn.query<ProjectConfigRow[]>(
      `SELECT id, trigger_group_id, branching_group_id,
              merge_group_id, done_group_id
         FROM projects WHERE id = ? LIMIT 1`,
      [parent.project_id],
    );
    const proj = projects[0];
    if (!proj) throw new WorkflowError("NOT_FOUND", "Project tidak ditemukan");
    if (!proj.trigger_group_id || !proj.branching_group_id) {
      throw new WorkflowError(
        "CONFIG_INCOMPLETE",
        "Workflow project belum lengkap (trigger / branching group belum di-set)",
      );
    }

    const triggerName = await getGroupName(conn, proj.trigger_group_id);
    const branchingName = await getGroupName(conn, proj.branching_group_id);
    if (!triggerName || !branchingName) {
      throw new WorkflowError(
        "CONFIG_INCOMPLETE",
        "Group untuk trigger/branching sudah dihapus. Re-config dulu.",
      );
    }
    if (parent.status !== triggerName) {
      throw new WorkflowError(
        "WRONG_STATE",
        `Parent harus berstatus "${triggerName}" (saat ini: "${parent.status}")`,
      );
    }

    const [existing] = await conn.query<RowDataPacket[]>(
      `SELECT id FROM tasks WHERE parent_id = ? LIMIT 1`,
      [parentId],
    );
    if (existing.length > 0) {
      throw new WorkflowError("ALREADY_BRANCHED", "Parent ini sudah pernah di-branch");
    }

    const [slots] = await conn.query<SlotRow[]>(
      `SELECT id, label, title_prefix, sort_order
         FROM workflow_branches
         WHERE project_id = ?
         ORDER BY sort_order ASC, created_at ASC`,
      [parent.project_id],
    );
    if (slots.length === 0) {
      throw new WorkflowError(
        "CONFIG_INCOMPLETE",
        "Belum ada branch slot di-konfigurasi untuk project ini.",
      );
    }

    // Ambil step pertama (paling kiri) untuk tiap slot.
    const slotsResolved: Array<{
      id: string;
      label: string;
      titlePrefix: string;
      firstStatusName: string;
    }> = [];
    for (const s of slots) {
      const [stepRows] = await conn.query<RowDataPacket[]>(
        `SELECT g.name AS name
           FROM workflow_branch_steps wbs
           JOIN board_groups g ON g.id = wbs.group_id
           WHERE wbs.branch_id = ?
           ORDER BY wbs.sort_order ASC
           LIMIT 1`,
        [s.id],
      );
      const firstName = stepRows[0]?.name as string | undefined;
      if (!firstName) {
        throw new WorkflowError(
          "CONFIG_INCOMPLETE",
          `Branch "${s.label}" belum punya step. Tambah minimal 1 step.`,
        );
      }
      slotsResolved.push({
        id: s.id,
        label: s.label,
        titlePrefix: s.title_prefix,
        firstStatusName: firstName,
      });
    }

    const placeholders = slotsResolved.map(() => `(?, ?, ?, ?, 'branch', ?, ?, ?)`).join(", ");
    const params: unknown[] = [];
    for (const s of slotsResolved) {
      params.push(
        newId("tsk"),
        parent.project_id,
        `${s.titlePrefix}${parent.title}`,
        s.firstStatusName,
        s.label,
        s.id,
        parentId,
      );
    }
    await conn.query(
      `INSERT INTO tasks
         (id, project_id, title, status, type, branch_type, branch_id, parent_id)
       VALUES ${placeholders}`,
      params,
    );

    await conn.query<ResultSetHeader>(
      `UPDATE tasks SET status = ? WHERE id = ?`,
      [branchingName, parentId],
    );
  });
}

// -------------------------------------------------------
// markBranchDone(branchId)
// 1. Branch harus ada di STEP TERAKHIR pipeline-nya.
// 2. UPDATE branch → done limbo.
// 3. Auto-merge: kalau SEMUA branch dari parent sudah done → parent → merge.
// -------------------------------------------------------
export async function markBranchDone(branchId: string): Promise<{
  parentMerged: boolean;
}> {
  return withTx(async (conn) => {
    const [branches] = await conn.query<BranchRow[]>(
      `SELECT id, project_id, type, status, parent_id, branch_id
         FROM tasks WHERE id = ? FOR UPDATE`,
      [branchId],
    );
    const branch = branches[0];
    if (!branch) throw new WorkflowError("NOT_FOUND", "Branch task tidak ditemukan");
    if (branch.type !== "branch")
      throw new WorkflowError("INVALID_TYPE", "Hanya branch task yang bisa di-mark Done");
    if (!branch.parent_id)
      throw new WorkflowError("INVALID_TYPE", "Branch tanpa parent_id (data corrupt)");
    if (!branch.branch_id)
      throw new WorkflowError(
        "INVALID_TYPE",
        "Branch tanpa branch_id — task lama? Re-spawn dulu.",
      );

    const [projects] = await conn.query<ProjectConfigRow[]>(
      `SELECT id, trigger_group_id, branching_group_id,
              merge_group_id, done_group_id
         FROM projects WHERE id = ? LIMIT 1`,
      [branch.project_id],
    );
    const proj = projects[0];
    if (!proj || !proj.merge_group_id || !proj.done_group_id) {
      throw new WorkflowError(
        "CONFIG_INCOMPLETE",
        "Workflow project belum lengkap (merge / done group belum di-set)",
      );
    }
    const mergeName = await getGroupName(conn, proj.merge_group_id);
    const doneName = await getGroupName(conn, proj.done_group_id);
    if (!mergeName || !doneName) {
      throw new WorkflowError(
        "CONFIG_INCOMPLETE",
        "Group untuk merge/done sudah dihapus. Re-config dulu.",
      );
    }

    // Branch wajib di STEP TERAKHIR pipeline-nya supaya bisa di-Done.
    const [lastStep] = await conn.query<NameRow[]>(
      `SELECT g.name AS name
         FROM workflow_branch_steps wbs
         JOIN board_groups g ON g.id = wbs.group_id
         WHERE wbs.branch_id = ?
         ORDER BY wbs.sort_order DESC
         LIMIT 1`,
      [branch.branch_id],
    );
    const lastName = lastStep[0]?.name;
    if (!lastName) {
      throw new WorkflowError(
        "CONFIG_INCOMPLETE",
        "Branch ini tidak punya step. Edit workflow dulu.",
      );
    }
    if (branch.status !== lastName) {
      throw new WorkflowError(
        "WRONG_STATE",
        `Branch harus di step terakhir "${lastName}" untuk Done (saat ini: "${branch.status}")`,
      );
    }

    await conn.query<ResultSetHeader>(
      `UPDATE tasks SET status = ? WHERE id = ?`,
      [doneName, branchId],
    );

    // Lock parent + cek apakah semua sibling sudah di done_group.
    await conn.query<RowDataPacket[]>(
      `SELECT id FROM tasks WHERE id = ? FOR UPDATE`,
      [branch.parent_id],
    );
    const [pending] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS c
         FROM tasks
         WHERE parent_id = ? AND type = 'branch' AND status <> ?`,
      [branch.parent_id, doneName],
    );
    const stillPending = Number(pending[0].c);

    if (stillPending === 0) {
      await conn.query<ResultSetHeader>(
        `UPDATE tasks SET status = ? WHERE id = ?`,
        [mergeName, branch.parent_id],
      );
      return { parentMerged: true };
    }
    return { parentMerged: false };
  });
}
