import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { mapGroup, type GroupRow } from "@/lib/mappers";
import type { UpdateGroupInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  let body: UpdateGroupInput;
  try {
    body = (await req.json()) as UpdateGroupInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const pool = getPool();
  const [existing] = await pool.query<GroupRow[]>(
    `SELECT * FROM board_groups WHERE id = ?`,
    [id],
  );
  if (existing.length === 0) {
    return NextResponse.json({ error: "Group tidak ditemukan" }, { status: 404 });
  }
  const current = existing[0];

  const sets: string[] = [];
  const params: unknown[] = [];
  let newName: string | null = null;

  if (body.name !== undefined) {
    const n = body.name.trim();
    if (!n) return NextResponse.json({ error: "Name kosong" }, { status: 400 });
    sets.push("name = ?");
    params.push(n);
    newName = n;
  }
  if (body.color !== undefined) {
    sets.push("color = ?");
    params.push(body.color);
  }
  if (body.sortOrder !== undefined) {
    sets.push("sort_order = ?");
    params.push(Number(body.sortOrder));
  }
  if (body.hidden !== undefined) {
    sets.push("hidden = ?");
    params.push(body.hidden ? 1 : 0);
  }

  if (sets.length === 0) {
    return NextResponse.json({ group: mapGroup(current) });
  }

  // Kalau name berubah, update juga tasks.status agar tetap konsisten.
  if (newName !== null && newName !== current.name) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      params.push(id);
      await conn.query(
        `UPDATE board_groups SET ${sets.join(", ")} WHERE id = ?`,
        params,
      );
      // Hanya update tasks DARI PROJECT YANG SAMA — supaya rename group
      // di project A tidak menyentuh task di project B.
      await conn.query(
        `UPDATE tasks SET status = ? WHERE project_id = ? AND status = ?`,
        [newName, current.project_id, current.name],
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } else {
    params.push(id);
    await pool.query(
      `UPDATE board_groups SET ${sets.join(", ")} WHERE id = ?`,
      params,
    );
  }

  const [rows] = await pool.query<GroupRow[]>(
    `SELECT * FROM board_groups WHERE id = ?`,
    [id],
  );
  return NextResponse.json({ group: mapGroup(rows[0]) });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const pool = getPool();

  const [grp] = await pool.query<GroupRow[]>(
    `SELECT * FROM board_groups WHERE id = ?`,
    [id],
  );
  if (grp.length === 0) {
    return NextResponse.json({ error: "Group tidak ditemukan" }, { status: 404 });
  }

  const [used] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS c FROM tasks WHERE project_id = ? AND status = ?`,
    [grp[0].project_id, grp[0].name],
  );
  const count = Number(used[0].c);
  if (count > 0) {
    return NextResponse.json(
      {
        error: `Tidak bisa hapus, masih ada ${count} task di group ini`,
      },
      { status: 409 },
    );
  }

  await pool.query(`DELETE FROM board_groups WHERE id = ?`, [id]);
  return NextResponse.json({ ok: true });
}
