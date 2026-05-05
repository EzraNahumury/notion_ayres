import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { newId } from "@/lib/id";
import { mapGroup, type GroupRow } from "@/lib/mappers";
import type { NewGroupInput } from "@/lib/types";

export const dynamic = "force-dynamic";

interface NewGroupBody extends NewGroupInput {
  projectId?: string;
}

// GET /api/groups?projectId=...
export async function GET(req: Request) {
  const pool = getPool();
  const url = new URL(req.url);
  const projectId = url.searchParams.get("projectId");

  if (projectId) {
    const [rows] = await pool.query<GroupRow[]>(
      `SELECT * FROM board_groups
         WHERE project_id = ?
         ORDER BY sort_order ASC, name ASC`,
      [projectId],
    );
    return NextResponse.json({ groups: rows.map(mapGroup) });
  }

  const [rows] = await pool.query<GroupRow[]>(
    `SELECT * FROM board_groups ORDER BY project_id ASC, sort_order ASC`,
  );
  return NextResponse.json({ groups: rows.map(mapGroup) });
}

// POST /api/groups — buat group baru di project tertentu.
export async function POST(req: Request) {
  let body: NewGroupBody;
  try {
    body = (await req.json()) as NewGroupBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const projectId = body.projectId?.trim();
  const name = body.name?.trim();
  if (!projectId)
    return NextResponse.json({ error: "projectId wajib diisi" }, { status: 400 });
  if (!name) return NextResponse.json({ error: "Name wajib diisi" }, { status: 400 });

  const pool = getPool();
  const [proj] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM projects WHERE id = ? LIMIT 1`,
    [projectId],
  );
  if (proj.length === 0) {
    return NextResponse.json({ error: "Project tidak ditemukan" }, { status: 404 });
  }

  const color = (body.color || "#71717a").trim();
  const sortOrder = Number.isFinite(body.sortOrder) ? Number(body.sortOrder) : 999;
  const hidden = body.hidden ? 1 : 0;
  const id = newId("grp");

  try {
    await pool.query(
      `INSERT INTO board_groups (id, project_id, name, color, sort_order, hidden)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, projectId, name, color, sortOrder, hidden],
    );
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "ER_DUP_ENTRY"
    ) {
      return NextResponse.json(
        { error: `Group "${name}" sudah ada di project ini` },
        { status: 409 },
      );
    }
    throw err;
  }

  const [rows] = await pool.query<GroupRow[]>(
    `SELECT * FROM board_groups WHERE id = ?`,
    [id],
  );
  return NextResponse.json({ group: mapGroup(rows[0]) }, { status: 201 });
}
