import { NextResponse } from "next/server";
import type { ResultSetHeader } from "mysql2";
import { getPool } from "@/lib/db";
import { mapProject, type ProjectRow } from "@/lib/mappers";
import type { UpdateProjectInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  let body: UpdateProjectInput;
  try {
    body = (await req.json()) as UpdateProjectInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const pool = getPool();
  const [existing] = await pool.query<ProjectRow[]>(
    `SELECT * FROM projects WHERE id = ?`,
    [id],
  );
  if (existing.length === 0) {
    return NextResponse.json({ error: "Project tidak ditemukan" }, { status: 404 });
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.name !== undefined) {
    const n = body.name.trim();
    if (!n) return NextResponse.json({ error: "Name kosong" }, { status: 400 });
    sets.push("name = ?");
    params.push(n);
  }
  if (body.emoji !== undefined) {
    sets.push("emoji = ?");
    params.push(body.emoji?.trim() || null);
  }
  if (body.color !== undefined) {
    sets.push("color = ?");
    params.push(body.color);
  }
  if (sets.length === 0) {
    return NextResponse.json({ project: mapProject(existing[0]) });
  }

  params.push(id);
  await pool.query(`UPDATE projects SET ${sets.join(", ")} WHERE id = ?`, params);

  const [rows] = await pool.query<ProjectRow[]>(
    `SELECT p.id, p.name, p.emoji, p.color,
            p.trigger_group_id, p.branching_group_id,
            p.merge_group_id, p.done_group_id, p.trigger_label,
            p.created_at, p.updated_at,
            (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count
       FROM projects p WHERE p.id = ?`,
    [id],
  );
  return NextResponse.json({ project: mapProject(rows[0]) });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const pool = getPool();
  // FK ON DELETE CASCADE sudah meng-handle board_groups & tasks.
  const [res] = await pool.query<ResultSetHeader>(
    `DELETE FROM projects WHERE id = ?`,
    [id],
  );
  if (!res.affectedRows) {
    return NextResponse.json({ error: "Project tidak ditemukan" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
