import { getPool } from "@/lib/db";
import { mapProject, type ProjectRow } from "@/lib/mappers";
import ProjectsHome from "@/components/ProjectsHome";

export const dynamic = "force-dynamic";

async function loadProjects() {
  const pool = getPool();
  const [rows] = await pool.query<ProjectRow[]>(
    `SELECT p.id, p.name, p.emoji, p.color, p.created_at, p.updated_at,
            (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count
       FROM projects p
       ORDER BY p.created_at ASC`,
  );
  return rows.map(mapProject);
}

export default async function Home() {
  const projects = await loadProjects();
  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <ProjectsHome initialProjects={projects} />
    </main>
  );
}
