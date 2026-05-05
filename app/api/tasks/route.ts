import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { newId } from "@/lib/id";
import { mapTask, type TaskRow } from "@/lib/mappers";
import type { NewTaskInput } from "@/lib/types";

export const dynamic = "force-dynamic";

interface NewTaskBody extends NewTaskInput {
  projectId?: string;
}

// GET /api/tasks?projectId=...
// Tanpa projectId → semua task (kompatibel untuk debug).
export async function GET(req: Request) {
  const pool = getPool();
  const url = new URL(req.url);
  const projectId = url.searchParams.get("projectId");

  if (projectId) {
    const [rows] = await pool.query<TaskRow[]>(
      `SELECT t.id, t.project_id, t.title, t.status, t.type, t.branch_type, t.parent_id,
              p.title AS parent_title,
              t.pic, t.deadline, t.category, t.notes, t.created_at, t.updated_at
         FROM tasks t
         LEFT JOIN tasks p ON p.id = t.parent_id
         WHERE t.project_id = ?
         ORDER BY t.created_at ASC`,
      [projectId],
    );
    return NextResponse.json({ tasks: rows.map(mapTask) });
  }

  const [rows] = await pool.query<TaskRow[]>(
    `SELECT t.id, t.project_id, t.title, t.status, t.type, t.branch_type, t.branch_id,
            t.parent_id, p.title AS parent_title,
            t.pic, t.deadline, t.category, t.notes,
            (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count,
            t.created_at, t.updated_at
       FROM tasks t
       LEFT JOIN tasks p ON p.id = t.parent_id
       ORDER BY t.created_at ASC`,
  );
  return NextResponse.json({ tasks: rows.map(mapTask) });
}

// POST /api/tasks — buat parent task baru.
export async function POST(req: Request) {
  let body: NewTaskBody;
  try {
    body = (await req.json()) as NewTaskBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const projectId = body.projectId?.trim();
  const title = body.title?.trim();
  const status = body.status?.trim();
  if (!projectId)
    return NextResponse.json({ error: "projectId wajib diisi" }, { status: 400 });
  if (!title) return NextResponse.json({ error: "Title wajib diisi" }, { status: 400 });
  if (!status) return NextResponse.json({ error: "Status wajib diisi" }, { status: 400 });

  const pool = getPool();
  // Pastikan project ada + ambil disallowed group names dari workflow config.
  const [proj] = await pool.query<RowDataPacket[]>(
    `SELECT
       p.id,
       (SELECT name FROM board_groups WHERE id = p.branching_group_id) AS branching_name,
       (SELECT name FROM board_groups WHERE id = p.merge_group_id)     AS merge_name,
       (SELECT name FROM board_groups WHERE id = p.done_group_id)      AS done_name
     FROM projects p WHERE p.id = ? LIMIT 1`,
    [projectId],
  );
  if (proj.length === 0) {
    return NextResponse.json({ error: "Project tidak ditemukan" }, { status: 404 });
  }
  const disallowed = [proj[0].branching_name, proj[0].merge_name, proj[0].done_name]
    .filter((x): x is string => typeof x === "string");
  if (disallowed.includes(status)) {
    return NextResponse.json(
      { error: `Status "${status}" tidak boleh dipilih manual` },
      { status: 400 },
    );
  }
  // Status harus ada di board_groups project ini & non-hidden.
  const [grp] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM board_groups
       WHERE project_id = ? AND name = ? AND hidden = 0 LIMIT 1`,
    [projectId, status],
  );
  if (grp.length === 0) {
    return NextResponse.json(
      { error: `Status "${status}" tidak valid untuk project ini` },
      { status: 400 },
    );
  }

  const id = newId("tsk");
  await pool.query(
    `INSERT INTO tasks
       (id, project_id, title, status, type, pic, deadline, category, notes)
     VALUES (?, ?, ?, ?, 'parent', ?, ?, ?, ?)`,
    [
      id,
      projectId,
      title,
      status,
      body.pic?.trim() || null,
      body.deadline || null,
      body.category?.trim() || null,
      body.notes?.trim() || null,
    ],
  );

  const [rows] = await pool.query<TaskRow[]>(
    `SELECT t.*, NULL AS parent_title FROM tasks t WHERE t.id = ?`,
    [id],
  );
  return NextResponse.json({ task: mapTask(rows[0]) }, { status: 201 });
}
