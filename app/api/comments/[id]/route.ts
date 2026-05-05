import { NextResponse } from "next/server";
import type { ResultSetHeader } from "mysql2";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

// DELETE /api/comments/[id]
export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const pool = getPool();
  const [res] = await pool.query<ResultSetHeader>(
    `DELETE FROM task_comments WHERE id = ?`,
    [id],
  );
  if (!res.affectedRows) {
    return NextResponse.json({ error: "Comment tidak ditemukan" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
