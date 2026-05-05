import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { newId } from "@/lib/id";
import { mapProject, type ProjectRow } from "@/lib/mappers";
import {
  DEFAULT_TRIGGER_LABEL,
  type NewProjectInput,
} from "@/lib/types";

export const dynamic = "force-dynamic";

// GET /api/projects — list semua project + total task tiap project.
export async function GET() {
  const pool = getPool();
  const [rows] = await pool.query<ProjectRow[]>(
    `SELECT p.id, p.name, p.emoji, p.color,
            p.trigger_group_id, p.branching_group_id,
            p.merge_group_id, p.done_group_id, p.trigger_label,
            p.created_at, p.updated_at,
            (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count
       FROM projects p
       ORDER BY p.created_at ASC`,
  );
  return NextResponse.json({ projects: rows.map(mapProject) });
}

// POST /api/projects — buat project baru KOSONG.
// User akan menambah group, kolom, dan workflow config sendiri lewat UI.
export async function POST(req: Request) {
  let body: NewProjectInput;
  try {
    body = (await req.json()) as NewProjectInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json({ error: "Name wajib diisi" }, { status: 400 });
  }

  const id = newId("prj");
  const color = (body.color || "#6366F1").trim();
  const emoji = body.emoji?.trim() || null;

  const pool = getPool();
  await pool.query(
    `INSERT INTO projects (id, name, emoji, color, trigger_label)
     VALUES (?, ?, ?, ?, ?)`,
    [id, name, emoji, color, DEFAULT_TRIGGER_LABEL],
  );

  const [rows] = await pool.query<ProjectRow[]>(
    `SELECT p.id, p.name, p.emoji, p.color,
            p.trigger_group_id, p.branching_group_id,
            p.merge_group_id, p.done_group_id, p.trigger_label,
            p.created_at, p.updated_at, 0 AS task_count
       FROM projects p WHERE p.id = ?`,
    [id],
  );
  return NextResponse.json({ project: mapProject(rows[0]) }, { status: 201 });
}
