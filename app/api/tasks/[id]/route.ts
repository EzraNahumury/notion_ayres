import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { mapTask, type TaskRow } from "@/lib/mappers";
import type { UpdateTaskInput } from "@/lib/types";

export const dynamic = "force-dynamic";

// PATCH /api/tasks/[id]
// Aturan move:
// - Parent: tidak boleh ke branching/merge/done (dari workflow project).
// - Branch: hanya boleh ke salah satu step group dari branch_id-nya.
//   Move ke done dilakukan oleh /mark-done, bukan PATCH.
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  let body: UpdateTaskInput;
  try {
    body = (await req.json()) as UpdateTaskInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const pool = getPool();
  const [existing] = await pool.query<TaskRow[]>(
    `SELECT * FROM tasks WHERE id = ? LIMIT 1`,
    [id],
  );
  if (existing.length === 0) {
    return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });
  }
  const current = existing[0];

  const sets: string[] = [];
  const params: unknown[] = [];

  if (body.title !== undefined) {
    const t = body.title.trim();
    if (!t) return NextResponse.json({ error: "Title kosong" }, { status: 400 });
    sets.push("title = ?");
    params.push(t);
  }

  if (body.status !== undefined) {
    const s = body.status.trim();

    // Ambil group config dari project.
    const [proj] = await pool.query<RowDataPacket[]>(
      `SELECT
         (SELECT name FROM board_groups WHERE id = p.branching_group_id) AS branching_name,
         (SELECT name FROM board_groups WHERE id = p.merge_group_id)     AS merge_name,
         (SELECT name FROM board_groups WHERE id = p.done_group_id)      AS done_name
       FROM projects p WHERE p.id = ? LIMIT 1`,
      [current.project_id],
    );
    const cfg = proj[0] ?? {};

    if (current.type === "branch") {
      // Branch boleh dipindah hanya ke step group milik branch_id-nya.
      if (!current.branch_id) {
        return NextResponse.json(
          { error: "Branch task lama tanpa branch_id; tidak bisa dipindah." },
          { status: 400 },
        );
      }
      const [allowed] = await pool.query<RowDataPacket[]>(
        `SELECT g.name AS name
           FROM workflow_branch_steps wbs
           JOIN board_groups g ON g.id = wbs.group_id
           WHERE wbs.branch_id = ?`,
        [current.branch_id],
      );
      const names = new Set(allowed.map((r) => String(r.name)));
      if (!names.has(s)) {
        return NextResponse.json(
          {
            error: `Branch hanya bisa dipindah ke step pipeline-nya: ${[...names].join(", ") || "(belum ada)"}`,
          },
          { status: 400 },
        );
      }
      sets.push("status = ?");
      params.push(s);
    } else {
      // Parent
      const disallowed = [cfg.branching_name, cfg.merge_name, cfg.done_name]
        .filter((x): x is string => typeof x === "string");
      if (disallowed.includes(s)) {
        return NextResponse.json(
          { error: `Tidak boleh memindahkan task manual ke "${s}"` },
          { status: 400 },
        );
      }
      const [grp] = await pool.query<RowDataPacket[]>(
        `SELECT id FROM board_groups
           WHERE project_id = ? AND name = ? AND hidden = 0 LIMIT 1`,
        [current.project_id, s],
      );
      if (grp.length === 0) {
        return NextResponse.json(
          { error: `Status "${s}" tidak valid untuk project ini` },
          { status: 400 },
        );
      }
      sets.push("status = ?");
      params.push(s);
    }
  }

  for (const key of ["pic", "deadline", "category", "notes"] as const) {
    if (body[key] !== undefined) {
      const v = body[key];
      sets.push(`${key} = ?`);
      params.push(v === null || v === "" ? null : v);
    }
  }

  if (sets.length === 0) {
    return NextResponse.json({ task: mapTask(current) });
  }

  params.push(id);
  await pool.query(`UPDATE tasks SET ${sets.join(", ")} WHERE id = ?`, params);

  const [rows] = await pool.query<TaskRow[]>(
    `SELECT t.id, t.project_id, t.title, t.status, t.type, t.branch_type, t.branch_id,
            t.parent_id, p.title AS parent_title,
            t.pic, t.deadline, t.category, t.notes,
            (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count,
            t.created_at, t.updated_at
       FROM tasks t
       LEFT JOIN tasks p ON p.id = t.parent_id
       WHERE t.id = ?`,
    [id],
  );
  return NextResponse.json({ task: mapTask(rows[0]) });
}
