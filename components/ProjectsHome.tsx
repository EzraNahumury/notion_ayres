"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MoreVertical, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import type { Project } from "@/lib/types";
import NewProjectModal from "./NewProjectModal";
import { useNotify } from "./Notify";

interface Props {
  initialProjects: Project[];
}

export default function ProjectsHome({ initialProjects }: Props) {
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [modal, setModal] = useState(false);
  const notify = useNotify();

  async function handleDelete(p: Project) {
    const ok = await notify.confirm({
      title: `Hapus project "${p.name}"?`,
      description:
        "Semua kolom & task di project ini akan ikut terhapus. Aksi ini tidak bisa di-undo.",
      confirmLabel: "Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/projects/${p.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      notify.toast({
        variant: "error",
        title: "Gagal menghapus",
        description: data.error ?? "Coba lagi",
      });
      return;
    }
    setProjects((arr) => arr.filter((x) => x.id !== p.id));
    notify.toast({
      variant: "success",
      description: `Project "${p.name}" dihapus.`,
    });
  }

  async function handleRename(p: Project, newName: string) {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === p.name) return;
    const res = await fetch(`/api/projects/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      notify.toast({
        variant: "error",
        title: "Gagal rename",
        description: data.error ?? "Coba lagi",
      });
      return;
    }
    const data = await res.json();
    setProjects((arr) => arr.map((x) => (x.id === p.id ? data.project : x)));
  }

  return (
    <div className="mx-auto max-w-6xl px-8 py-16">
      <div className="mb-12 flex items-end justify-between gap-6">
        <div>
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400 ring-1 ring-zinc-800">
            <Sparkles className="h-3 w-3" />
            Workspace
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-100">
            Projects
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Setiap project punya board, kolom, dan task sendiri. Workflow
            branching & auto-merge berjalan mandiri di tiap project.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-900 shadow-sm transition hover:bg-white"
        >
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 px-8 py-20 text-center">
          <p className="text-sm text-zinc-400">
            Belum ada project. Klik <strong className="text-zinc-200">New Project</strong> untuk mulai.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onDelete={handleDelete}
              onRename={handleRename}
            />
          ))}
        </div>
      )}

      <NewProjectModal
        open={modal}
        onClose={() => setModal(false)}
        onCreated={(p) => setProjects((arr) => [...arr, p])}
      />
    </div>
  );
}

function ProjectCard({
  project,
  onDelete,
  onRename,
}: {
  project: Project;
  onDelete: (p: Project) => void;
  onRename: (p: Project, name: string) => Promise<void> | void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(project.name);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onClickOutside(e: MouseEvent) {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [menuOpen]);

  function startRename() {
    setMenuOpen(false);
    setDraft(project.name);
    setRenaming(true);
  }

  async function commitRename() {
    setRenaming(false);
    if (draft.trim() === "" || draft === project.name) {
      setDraft(project.name);
      return;
    }
    await onRename(project, draft);
  }

  const cardBody = (
    <div className="flex items-start gap-3">
      <div
        className="emoji flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ring-1"
        style={{
          backgroundColor: `${project.color}1a`,
          color: project.color,
          boxShadow: `inset 0 0 0 1px ${project.color}33`,
        }}
      >
        {project.emoji ?? "📁"}
      </div>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onClick={(e) => e.preventDefault()}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitRename();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setRenaming(false);
                setDraft(project.name);
              }
            }}
            className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-base font-semibold text-zinc-100 outline-none focus:border-zinc-500"
          />
        ) : (
          <h3 className="truncate text-base font-semibold text-zinc-100">
            {project.name}
          </h3>
        )}
        <p className="mt-1 text-xs text-zinc-500">{project.taskCount ?? 0} task</p>
      </div>
    </div>
  );

  return (
    <div
      className="group relative overflow-visible rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 transition hover:border-zinc-700 hover:bg-zinc-900"
      style={{ boxShadow: `inset 4px 0 0 0 ${project.color}55` }}
    >
      {renaming ? (
        cardBody
      ) : (
        <Link href={`/p/${project.id}`} className="block">
          {cardBody}
        </Link>
      )}

      {/* 3-dot menu */}
      <div ref={menuRef} className="absolute right-3 top-3">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenuOpen((v) => !v);
          }}
          className={`rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 ${
            menuOpen ? "bg-zinc-800 text-zinc-200" : ""
          }`}
          aria-label="Menu"
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-full z-10 mt-1 w-40 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 shadow-2xl">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                startRename();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-zinc-300 transition hover:bg-zinc-900"
            >
              <Pencil className="h-3.5 w-3.5" />
              Rename
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenuOpen(false);
                onDelete(project);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-rose-400 transition hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
