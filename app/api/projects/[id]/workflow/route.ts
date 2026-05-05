import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool, withTx } from "@/lib/db";
import { newId } from "@/lib/id";
import {
  mapWorkflowBranch,
  mapWorkflowBranchStep,
  type WorkflowBranchRow,
  type WorkflowBranchStepRow,
} from "@/lib/mappers";
import type {
  WorkflowBranch,
  WorkflowBranchStep,
  WorkflowConfig,
  WorkflowConfigInput,
} from "@/lib/types";

export const dynamic = "force-dynamic";

async function loadConfig(projectId: string): Promise<WorkflowConfig | null> {
  const pool = getPool();
  const [proj] = await pool.query<RowDataPacket[]>(
    `SELECT trigger_group_id, branching_group_id, merge_group_id,
            done_group_id, trigger_label
       FROM projects WHERE id = ? LIMIT 1`,
    [projectId],
  );
  if (proj.length === 0) return null;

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
  for (const row of stepRows) {
    const arr = stepsByBranch.get(row.branch_id) ?? [];
    arr.push(mapWorkflowBranchStep(row));
    stepsByBranch.set(row.branch_id, arr);
  }

  const branches: WorkflowBranch[] = branchRows.map((r) =>
    mapWorkflowBranch(r, stepsByBranch.get(r.id) ?? []),
  );

  return {
    triggerGroupId: proj[0].trigger_group_id,
    branchingGroupId: proj[0].branching_group_id,
    mergeGroupId: proj[0].merge_group_id,
    doneGroupId: proj[0].done_group_id,
    triggerLabel: proj[0].trigger_label,
    branches,
  };
}

// GET /api/projects/[id]/workflow
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const config = await loadConfig(id);
  if (!config) {
    return NextResponse.json({ error: "Project tidak ditemukan" }, { status: 404 });
  }
  return NextResponse.json({ workflow: config });
}

// PUT /api/projects/[id]/workflow
// Replace seluruh config + branches + steps dalam transaksi.
export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  let body: WorkflowConfigInput;
  try {
    body = (await req.json()) as WorkflowConfigInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const triggerLabel = (body.triggerLabel ?? "").trim();
  if (!triggerLabel) {
    return NextResponse.json({ error: "Trigger label wajib diisi" }, { status: 400 });
  }
  if (!Array.isArray(body.branches)) {
    return NextResponse.json({ error: "branches harus array" }, { status: 400 });
  }

  const pool = getPool();
  // Kumpulkan semua group_id yang dipakai → validasi semua ada di project ini.
  const usedGroupIds: string[] = [];
  for (const x of [
    body.triggerGroupId,
    body.branchingGroupId,
    body.mergeGroupId,
    body.doneGroupId,
  ]) {
    if (typeof x === "string" && x.length > 0) usedGroupIds.push(x);
  }
  for (const b of body.branches) {
    if (!Array.isArray(b.steps) || b.steps.length === 0) {
      return NextResponse.json(
        { error: `Branch "${b.label || "?"}" minimal harus punya 1 step` },
        { status: 400 },
      );
    }
    for (const s of b.steps) {
      if (!s.groupId) {
        return NextResponse.json(
          { error: `Setiap step wajib punya groupId` },
          { status: 400 },
        );
      }
      usedGroupIds.push(s.groupId);
    }
    if (!b.label?.trim() || !b.titlePrefix?.trim()) {
      return NextResponse.json(
        { error: "Setiap branch wajib punya label & titlePrefix" },
        { status: 400 },
      );
    }
  }

  const uniqueIds = Array.from(new Set(usedGroupIds));
  if (uniqueIds.length > 0) {
    const placeholders = uniqueIds.map(() => "?").join(",");
    const [groups] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM board_groups WHERE project_id = ? AND id IN (${placeholders})`,
      [id, ...uniqueIds],
    );
    if (groups.length !== uniqueIds.length) {
      return NextResponse.json(
        { error: "Salah satu group tidak ada di project ini" },
        { status: 400 },
      );
    }
  }

  await withTx(async (conn) => {
    await conn.query(
      `UPDATE projects
         SET trigger_group_id = ?, branching_group_id = ?,
             merge_group_id = ?, done_group_id = ?, trigger_label = ?
         WHERE id = ?`,
      [
        body.triggerGroupId,
        body.branchingGroupId,
        body.mergeGroupId,
        body.doneGroupId,
        triggerLabel,
        id,
      ],
    );

    // Replace strategy: hapus branches lama (cascade ke steps), insert ulang.
    // tasks.branch_id pakai ON DELETE SET NULL, jadi branch task lama
    // kehilangan reference — itu tidak masalah (cuma legacy).
    await conn.query(`DELETE FROM workflow_branches WHERE project_id = ?`, [id]);

    for (let i = 0; i < body.branches.length; i++) {
      const b = body.branches[i];
      const branchId = b.id?.startsWith("wb_") ? b.id : newId("wb");
      await conn.query(
        `INSERT INTO workflow_branches
           (id, project_id, label, title_prefix, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [branchId, id, b.label.trim(), b.titlePrefix.trim(), b.sortOrder ?? (i + 1) * 10],
      );
      const stepPlaceholders = b.steps.map(() => "(?, ?, ?, ?)").join(", ");
      const stepParams: unknown[] = [];
      b.steps.forEach((s, j) => {
        stepParams.push(newId("wbs"), branchId, s.groupId, s.sortOrder ?? (j + 1) * 10);
      });
      await conn.query(
        `INSERT INTO workflow_branch_steps
           (id, branch_id, group_id, sort_order)
         VALUES ${stepPlaceholders}`,
        stepParams,
      );
    }
  });

  const config = await loadConfig(id);
  return NextResponse.json({ workflow: config });
}
