"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, GitBranch, Network, Plus, Settings2 } from "lucide-react";
import type {
  BoardGroup,
  Project,
  Task,
  WorkflowConfig,
} from "@/lib/types";
import Column from "./Column";
import TaskCard from "./TaskCard";
import NewTaskModal from "./NewTaskModal";
import NewGroupModal from "./NewGroupModal";
import NewProjectModal from "./NewProjectModal";
import ProjectSwitcher from "./ProjectSwitcher";
import SearchBar from "./SearchBar";
import WorkflowSettingsModal, {
  type WorkflowDraft,
} from "./WorkflowSettingsModal";
import CommentsModal from "./CommentsModal";
import WorkflowDiagram from "./WorkflowDiagram";
import { useNotify } from "./Notify";

interface Props {
  project: Project;
  allProjects: Project[];
  initialGroups: BoardGroup[];
  initialTasks: Task[];
  initialWorkflow: WorkflowConfig;
}

export default function Board({
  project,
  allProjects,
  initialGroups,
  initialTasks,
  initialWorkflow,
}: Props) {
  const router = useRouter();
  const notify = useNotify();
  const [groups, setGroups] = useState<BoardGroup[]>(initialGroups);
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [workflow, setWorkflow] = useState<WorkflowConfig>(initialWorkflow);
  const [search, setSearch] = useState("");
  const [taskModal, setTaskModal] = useState(false);
  const [taskModalDefaultStatus, setTaskModalDefaultStatus] = useState<
    string | undefined
  >(undefined);
  const [groupModal, setGroupModal] = useState(false);
  const [projectModal, setProjectModal] = useState(false);
  const [workflowModal, setWorkflowModal] = useState(false);
  const [draggingTask, setDraggingTask] = useState<Task | null>(null);
  const [draggingGroup, setDraggingGroup] = useState<BoardGroup | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [commentsTask, setCommentsTask] = useState<Task | null>(null);
  const [diagramOpen, setDiagramOpen] = useState(false);

  const groupById = useMemo(() => {
    const m = new Map<string, BoardGroup>();
    for (const g of groups) m.set(g.id, g);
    return m;
  }, [groups]);

  // Nama-nama yang TIDAK boleh jadi target manual move/drop:
  // branching limbo, merge target, done limbo (dari workflow config).
  const disallowedManualStatuses = useMemo(() => {
    const set = new Set<string>();
    const ids = [
      workflow.branchingGroupId,
      workflow.mergeGroupId,
      workflow.doneGroupId,
    ];
    for (const gid of ids) {
      if (!gid) continue;
      const g = groupById.get(gid);
      if (g) set.add(g.name);
    }
    return set;
  }, [workflow, groupById]);

  const triggerGroupName = useMemo(() => {
    if (!workflow.triggerGroupId) return null;
    return groupById.get(workflow.triggerGroupId)?.name ?? null;
  }, [workflow, groupById]);

  // Map branch_id → step group names (urut), dipakai untuk:
  // - validasi drop branch task (boleh hanya ke step-step ini)
  // - menentukan apakah branch task di step terakhir (Done aktif)
  const stepNamesByBranch = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const b of workflow.branches) {
      const names: string[] = [];
      for (const s of b.steps) {
        const g = groupById.get(s.groupId);
        if (g) names.push(g.name);
      }
      m.set(b.id, names);
    }
    return m;
  }, [workflow, groupById]);

  // Status mana saja yang valid jadi drop target untuk task yang lagi di-drag.
  const draggingTaskAllowedStatuses = useMemo<Set<string> | null>(() => {
    if (!draggingTask) return null;
    if (draggingTask.type !== "branch") return null;
    if (!draggingTask.branchId) return new Set();
    const names = stepNamesByBranch.get(draggingTask.branchId);
    return new Set(names ?? []);
  }, [draggingTask, stepNamesByBranch]);

  const visibleGroups = useMemo(
    () => groups.filter((g) => showHidden || !g.hidden),
    [groups, showHidden],
  );

  const hiddenCount = useMemo(
    () => groups.filter((g) => g.hidden).length,
    [groups],
  );

  function openTaskModal(defaultStatus?: string) {
    setTaskModalDefaultStatus(defaultStatus);
    setTaskModal(true);
  }

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => {
      const hay = [t.title, t.parentTitle ?? "", t.pic ?? "", t.category ?? ""]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [tasks, search]);

  const tasksByStatus = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of filteredTasks) {
      const list = map.get(t.status) ?? [];
      list.push(t);
      map.set(t.status, list);
    }
    return map;
  }, [filteredTasks]);

  // ---------------- handlers ----------------

  async function handleMoveStatus(task: Task, newStatus: string) {
    const prev = task.status;
    setTasks((arr) =>
      arr.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)),
    );
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal memindahkan");
      setTasks((arr) => arr.map((t) => (t.id === task.id ? data.task : t)));
    } catch (err) {
      setTasks((arr) =>
        arr.map((t) => (t.id === task.id ? { ...t, status: prev } : t)),
      );
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Terjadi error",
      });
    }
  }

  async function handleCompleteApproval(task: Task) {
    try {
      const res = await fetch(`/api/tasks/${task.id}/complete-approval`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal complete approval");
      await refreshTasks();
    } catch (err) {
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Terjadi error",
      });
    }
  }

  async function handleMarkDone(task: Task) {
    try {
      const res = await fetch(`/api/tasks/${task.id}/mark-done`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal mark done");
      await refreshTasks();
    } catch (err) {
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Terjadi error",
      });
    }
  }

  async function refreshTasks() {
    const res = await fetch(
      `/api/tasks?projectId=${encodeURIComponent(project.id)}`,
      { cache: "no-store" },
    );
    const data = await res.json();
    setTasks(data.tasks ?? []);
  }

  async function refreshGroups() {
    const res = await fetch(
      `/api/groups?projectId=${encodeURIComponent(project.id)}`,
      { cache: "no-store" },
    );
    const data = await res.json();
    setGroups(data.groups ?? []);
  }

  async function handleReorderGroup(sourceId: string, targetGroup: BoardGroup) {
    if (sourceId === targetGroup.id) return;
    const sorted = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
    const fromIdx = sorted.findIndex((g) => g.id === sourceId);
    const toIdx = sorted.findIndex((g) => g.id === targetGroup.id);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = sorted.splice(fromIdx, 1);
    sorted.splice(toIdx, 0, moved);
    const renumbered = sorted.map((g, i) => ({ ...g, sortOrder: (i + 1) * 10 }));
    const prev = groups;
    setGroups(renumbered);
    try {
      await Promise.all(
        renumbered
          .filter((g) => {
            const old = prev.find((x) => x.id === g.id);
            return !old || old.sortOrder !== g.sortOrder;
          })
          .map((g) =>
            fetch(`/api/groups/${g.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sortOrder: g.sortOrder }),
            }),
          ),
      );
    } catch {
      setGroups(prev);
      notify.toast({
        variant: "error",
        description: "Gagal menyimpan urutan kolom.",
      });
    }
  }

  async function handleRenameGroup(g: BoardGroup, newName: string) {
    const oldName = g.name;
    if (newName === oldName) return;
    // Optimistic: update group + sinkronkan tasks.status di client.
    setGroups((arr) => arr.map((x) => (x.id === g.id ? { ...x, name: newName } : x)));
    setTasks((arr) =>
      arr.map((t) => (t.status === oldName ? { ...t, status: newName } : t)),
    );
    try {
      const res = await fetch(`/api/groups/${g.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal rename");
    } catch (err) {
      // rollback
      setGroups((arr) =>
        arr.map((x) => (x.id === g.id ? { ...x, name: oldName } : x)),
      );
      setTasks((arr) =>
        arr.map((t) => (t.status === newName ? { ...t, status: oldName } : t)),
      );
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Terjadi error",
      });
    }
  }

  async function handleToggleHiddenGroup(g: BoardGroup) {
    const next = !g.hidden;
    // optimistic
    setGroups((arr) => arr.map((x) => (x.id === g.id ? { ...x, hidden: next } : x)));
    try {
      const res = await fetch(`/api/groups/${g.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hidden: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal toggle visibility");
      notify.toast({
        variant: "success",
        description: next
          ? `Kolom "${g.name}" disembunyikan`
          : `Kolom "${g.name}" ditampilkan kembali`,
      });
    } catch (err) {
      setGroups((arr) =>
        arr.map((x) => (x.id === g.id ? { ...x, hidden: g.hidden } : x)),
      );
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Terjadi error",
      });
    }
  }

  async function handleDeleteGroup(g: BoardGroup) {
    const ok = await notify.confirm({
      title: `Hapus kolom "${g.name}"?`,
      description:
        "Kolom akan dihapus permanen. Kalau masih ada task di kolom ini, hapus task-nya dulu.",
      confirmLabel: "Hapus",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/groups/${g.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Gagal hapus");
      }
      setGroups((arr) => arr.filter((x) => x.id !== g.id));
      notify.toast({
        variant: "success",
        description: `Kolom "${g.name}" dihapus.`,
      });
    } catch (err) {
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Terjadi error",
      });
    }
  }

  async function handleSaveWorkflow(next: WorkflowDraft): Promise<WorkflowConfig> {
    const res = await fetch(`/api/projects/${project.id}/workflow`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Gagal simpan workflow");
    setWorkflow(data.workflow as WorkflowConfig);
    return data.workflow as WorkflowConfig;
  }

  const maxSort = useMemo(
    () => groups.reduce((acc, g) => Math.max(acc, g.sortOrder), 0),
    [groups],
  );

  return (
    <div className="flex h-screen flex-col">
      {/* ========== Header ========== */}
      <header className="flex items-center justify-between gap-4 border-b border-zinc-900 bg-[var(--bg)]/90 px-8 py-4 backdrop-blur">
        <ProjectSwitcher
          current={project}
          projects={allProjects}
          onCreateClick={() => setProjectModal(true)}
        />

        <div className="flex items-center gap-3">
          <SearchBar value={search} onChange={setSearch} />
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                showHidden
                  ? "border-zinc-700 bg-zinc-800 text-zinc-100"
                  : "border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
              }`}
              title={showHidden ? "Sembunyikan kolom hidden" : "Tampilkan kolom hidden"}
            >
              {showHidden ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              {showHidden ? "Hide hidden" : `Show hidden (${hiddenCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDiagramOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
            title="View workflow diagram"
          >
            <Network className="h-3.5 w-3.5" />
            Diagram
          </button>
          <button
            type="button"
            onClick={() => setWorkflowModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
            title="Configure workflow"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Workflow
          </button>
          <button
            type="button"
            onClick={() => openTaskModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-900 shadow-sm transition hover:bg-white"
          >
            <Plus className="h-4 w-4" />
            New Task
          </button>
        </div>
      </header>

      {/* Workflow incomplete banner */}
      {(!workflow.triggerGroupId ||
        !workflow.branchingGroupId ||
        !workflow.mergeGroupId ||
        !workflow.doneGroupId ||
        workflow.branches.length === 0) && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/5 px-8 py-2 text-xs text-amber-300">
          <span className="inline-flex items-center gap-2">
            <GitBranch className="h-3.5 w-3.5" />
            Workflow belum lengkap. Trigger / branching / merge / done atau branches
            belum di-set — fitur branching tidak akan jalan sampai dilengkapi.
          </span>
          <button
            type="button"
            onClick={() => setWorkflowModal(true)}
            className="rounded-md bg-amber-500/15 px-2 py-0.5 font-medium ring-1 ring-amber-500/30 hover:bg-amber-500/25"
          >
            Configure
          </button>
        </div>
      )}

      {/* ========== Board ========== */}
      <div className="board-scroll flex-1 overflow-x-auto overflow-y-auto">
        {groups.length === 0 ? (
          <div className="flex h-full min-h-[400px] flex-col items-center justify-center px-8 py-20 text-center">
            <div className="mb-3 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-2 text-xs uppercase tracking-wider text-zinc-500">
              Project kosong
            </div>
            <h2 className="text-xl font-semibold text-zinc-100">
              Belum ada kolom di project ini
            </h2>
            <p className="mt-1 max-w-md text-sm text-zinc-500">
              Mulai dengan membuat kolom (status) yang kamu butuhkan. Setelah itu
              atur workflow branching kalau memang dipakai.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-white"
              >
                <Plus className="h-4 w-4" />
                Tambah Kolom
              </button>
              <button
                type="button"
                onClick={() => setWorkflowModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Configure Workflow
              </button>
            </div>
          </div>
        ) : (
        <div className="flex min-w-max items-start gap-5 px-8 py-6">
          {visibleGroups.map((group) => {
            const list = tasksByStatus.get(group.name) ?? [];
            return (
              <Column
                key={group.id}
                group={group}
                count={list.length}
                draggingTask={draggingTask}
                draggingGroup={draggingGroup}
                disallowedManualStatuses={disallowedManualStatuses}
                draggingTaskAllowedStatuses={draggingTaskAllowedStatuses}
                onDropTask={(taskId, target) => {
                  const t = tasks.find((x) => x.id === taskId);
                  if (t) handleMoveStatus(t, target.name);
                }}
                onGroupDragStart={(g) => setDraggingGroup(g)}
                onGroupDragEnd={() => setDraggingGroup(null)}
                onDropGroup={handleReorderGroup}
                onRenameGroup={handleRenameGroup}
                onDeleteGroup={handleDeleteGroup}
                onToggleHiddenGroup={handleToggleHiddenGroup}
                onAddTask={(g) => openTaskModal(g.name)}
                canAddTask={
                  !group.hidden && !disallowedManualStatuses.has(group.name)
                }
              >
                {list.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    group={group}
                    visibleGroups={visibleGroups}
                    workflow={workflow}
                    triggerGroupName={triggerGroupName}
                    stepNamesByBranch={stepNamesByBranch}
                    disallowedManualStatuses={disallowedManualStatuses}
                    onMoveStatus={handleMoveStatus}
                    onCompleteApproval={handleCompleteApproval}
                    onMarkDone={handleMarkDone}
                    onOpenComments={(t) => setCommentsTask(t)}
                    isDragging={draggingTask?.id === task.id}
                    onDragStart={(t) => setDraggingTask(t)}
                    onDragEnd={() => setDraggingTask(null)}
                  />
                ))}
              </Column>
            );
          })}

          <button
            type="button"
            onClick={() => setGroupModal(true)}
            className="mt-[2px] inline-flex w-[300px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-3 py-2 text-sm text-zinc-500 transition hover:border-zinc-700 hover:bg-zinc-900/60 hover:text-zinc-300"
          >
            <Plus className="h-4 w-4" />
            New Group
          </button>
        </div>
        )}
      </div>

      {/* ========== Modals ========== */}
      <NewTaskModal
        open={taskModal}
        projectId={project.id}
        groups={groups}
        defaultStatus={taskModalDefaultStatus}
        disallowedManualStatuses={disallowedManualStatuses}
        onClose={() => setTaskModal(false)}
        onCreated={(task) => setTasks((arr) => [...arr, task])}
      />
      <NewGroupModal
        open={groupModal}
        projectId={project.id}
        existingMaxSort={maxSort}
        onClose={() => setGroupModal(false)}
        onCreated={(group) => {
          setGroups((arr) =>
            [...arr, group].sort((a, b) => a.sortOrder - b.sortOrder),
          );
          refreshGroups();
        }}
      />
      <NewProjectModal
        open={projectModal}
        onClose={() => setProjectModal(false)}
        onCreated={(p) => router.push(`/p/${p.id}`)}
      />
      <WorkflowSettingsModal
        open={workflowModal}
        groups={groups}
        config={workflow}
        onClose={() => setWorkflowModal(false)}
        onSave={handleSaveWorkflow}
        onSaved={(c) => setWorkflow(c)}
      />
      <CommentsModal
        open={commentsTask !== null}
        task={commentsTask}
        onClose={() => setCommentsTask(null)}
        onCountChange={(taskId, delta) => {
          setTasks((arr) =>
            arr.map((t) =>
              t.id === taskId
                ? { ...t, commentCount: Math.max(0, t.commentCount + delta) }
                : t,
            ),
          );
        }}
      />
      <WorkflowDiagram
        open={diagramOpen}
        groups={groups}
        workflow={workflow}
        onClose={() => setDiagramOpen(false)}
      />
    </div>
  );
}

