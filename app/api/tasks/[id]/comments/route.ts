import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { newId } from "@/lib/id";
import { mapTaskComment, type TaskCommentRow } from "@/lib/mappers";

export const dynamic = "force-dynamic";

// GET /api/tasks/[id]/comments — semua komentar task, urut dari lama ke baru.
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const pool = getPool();
  const [rows] = await pool.query<TaskCommentRow[]>(
    `SELECT id, task_id, author, body, created_at
       FROM task_comments
       WHERE task_id = ?
       ORDER BY created_at ASC`,
    [id],
  );
  return NextResponse.json({ comments: rows.map(mapTaskComment) });
}

interface NewCommentBody {
  author?: string;
  body?: string;
}

// POST /api/tasks/[id]/comments — tambah komentar.
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  let body: NewCommentBody;
  try {
    body = (await req.json()) as NewCommentBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const author = body.author?.trim();
  const text = body.body?.trim();
  if (!author) return NextResponse.json({ error: "Author wajib diisi" }, { status: 400 });
  if (!text) return NextResponse.json({ error: "Comment kosong" }, { status: 400 });

  const pool = getPool();
  const [task] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM tasks WHERE id = ? LIMIT 1`,
    [id],
  );
  if (task.length === 0) {
    return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });
  }

  const cid = newId("cmt");
  await pool.query(
    `INSERT INTO task_comments (id, task_id, author, body) VALUES (?, ?, ?, ?)`,
    [cid, id, author, text],
  );

  const [rows] = await pool.query<TaskCommentRow[]>(
    `SELECT id, task_id, author, body, created_at
       FROM task_comments WHERE id = ?`,
    [cid],
  );
  return NextResponse.json({ comment: mapTaskComment(rows[0]) }, { status: 201 });
}
