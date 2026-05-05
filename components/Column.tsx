"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Eye,
  EyeOff,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { BoardGroup, Task } from "@/lib/types";

interface Props {
  group: BoardGroup;
  count: number;
  draggingTask: Task | null;
  draggingGroup: BoardGroup | null;
  disallowedManualStatuses: Set<string>;
  // Untuk branch task: nama step yang valid.
  draggingTaskAllowedStatuses: Set<string> | null;
  onDropTask: (taskId: string, group: BoardGroup) => void;
  onGroupDragStart: (g: BoardGroup) => void;
  onGroupDragEnd: () => void;
  onDropGroup: (sourceId: string, targetGroup: BoardGroup) => void;
  onRenameGroup: (group: BoardGroup, newName: string) => Promise<void> | void;
  onDeleteGroup: (group: BoardGroup) => Promise<void> | void;
  onToggleHiddenGroup: (group: BoardGroup) => Promise<void> | void;
  onAddTask: (group: BoardGroup) => void;
  // Apakah tombol +New Task boleh muncul di kolom ini
  // (false untuk branching/done/merge group).
  canAddTask: boolean;
  children: ReactNode;
}

const GROUP_MIME = "application/x-group-id";

export default function Column({
  group,
  count,
  draggingTask,
  draggingGroup,
  disallowedManualStatuses,
  draggingTaskAllowedStatuses,
  onDropTask,
  onGroupDragStart,
  onGroupDragEnd,
  onDropGroup,
  onRenameGroup,
  onDeleteGroup,
  onToggleHiddenGroup,
  onAddTask,
  canAddTask,
  children,
}: Props) {
  const [taskOver, setTaskOver] = useState(false);
  const [groupOver, setGroupOver] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(group.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const accent = group.color;

  useEffect(() => {
    if (!menuOpen) return;
    function onClickOutside(e: MouseEvent) {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [menuOpen]);

  const isTaskDroppable = (() => {
    if (!draggingTask) return false;
    if (draggingTask.status === group.name) return false;
    if (draggingTask.type === "branch") {
      // Branch hanya boleh ke step pipeline-nya.
      if (!draggingTaskAllowedStatuses) return false;
      return draggingTaskAllowedStatuses.has(group.name);
    }
    // Parent: tidak boleh ke disallowed statuses (branching/merge/done).
    return !disallowedManualStatuses.has(group.name);
  })();

  const isGroupDroppable =
    draggingGroup !== null && draggingGroup.id !== group.id;

  function isGroupDrag(e: React.DragEvent): boolean {
    return e.dataTransfer.types.includes(GROUP_MIME);
  }

  function startRename() {
    setMenuOpen(false);
    setDraft(group.name);
    setRenaming(true);
  }

  async function commitRename() {
    setRenaming(false);
    if (draft.trim() === "" || draft === group.name) {
      setDraft(group.name);
      return;
    }
    await onRenameGroup(group, draft.trim());
  }

  return (
    <section
      onDragOver={(e) => {
        if (isGroupDrag(e)) {
          if (!isGroupDroppable) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
        } else {
          if (!isTaskDroppable) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
        }
      }}
      onDragEnter={(e) => {
        if (isGroupDrag(e)) {
          if (isGroupDroppable) setGroupOver(true);
        } else if (isTaskDroppable) {
          setTaskOver(true);
        }
      }}
      onDragLeave={(e) => {
        if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return;
        setTaskOver(false);
        setGroupOver(false);
      }}
      onDrop={(e) => {
        const groupId = e.dataTransfer.getData(GROUP_MIME);
        if (groupId) {
          setGroupOver(false);
          if (!isGroupDroppable) return;
          e.preventDefault();
          onDropGroup(groupId, group);
          return;
        }
        const taskId = e.dataTransfer.getData("text/plain");
        setTaskOver(false);
        if (!isTaskDroppable) return;
        e.preventDefault();
        if (taskId) onDropTask(taskId, group);
      }}
      className={`flex w-[300px] shrink-0 flex-col rounded-2xl p-2 transition ${
        group.hidden
          ? "bg-zinc-950/40 ring-1 ring-dashed ring-zinc-800/80"
          : ""
      } ${
        taskOver && isTaskDroppable
          ? "bg-zinc-900/60 ring-1 ring-zinc-600/60"
          : draggingTask && !isTaskDroppable
            ? "opacity-50"
            : ""
      } ${groupOver && isGroupDroppable ? "ring-2 ring-zinc-100/50" : ""} ${
        draggingGroup?.id === group.id ? "opacity-40" : ""
      }`}
    >
      {/* Header */}
      <header
        draggable={!renaming}
        onDragStart={(e) => {
          if (renaming) return;
          e.dataTransfer.setData(GROUP_MIME, group.id);
          e.dataTransfer.effectAllowed = "move";
          onGroupDragStart(group);
        }}
        onDragEnd={onGroupDragEnd}
        className={`column-glow group/h relative mb-3 flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3 py-2 backdrop-blur ${
          renaming ? "" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {!renaming && (
            <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition group-hover/h:text-zinc-400" />
          )}
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{
              backgroundColor: accent,
              boxShadow: `0 0 0 3px ${accent}22`,
            }}
            aria-hidden
          />
          {renaming ? (
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setRenaming(false);
                  setDraft(group.name);
                }
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-100 outline-none focus:border-zinc-500"
              style={{ color: accent }}
            />
          ) : (
            <h2
              className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-semibold uppercase tracking-[0.12em]"
              style={{ color: accent }}
            >
              <span className="truncate">{group.name}</span>
              {group.hidden && (
                <EyeOff
                  className="h-3 w-3 shrink-0 text-zinc-500"
                  aria-label="Hidden"
                />
              )}
            </h2>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="rounded-md bg-zinc-800/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 ring-1 ring-zinc-700/60">
            {count}
          </span>
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onDragStart={(e) => e.preventDefault()}
              className={`rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 ${
                menuOpen ? "bg-zinc-800 text-zinc-200" : ""
              }`}
              aria-label="Menu kolom"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 shadow-2xl">
                <button
                  type="button"
                  onClick={(e) => {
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
                    e.stopPropagation();
                    setMenuOpen(false);
                    onToggleHiddenGroup(group);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-zinc-300 transition hover:bg-zinc-900"
                >
                  {group.hidden ? (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Show on board
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Hide from board
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    onDeleteGroup(group);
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
      </header>

      <div className="flex flex-col gap-2">{children}</div>

      {canAddTask && (
        <button
          type="button"
          onClick={() => onAddTask(group)}
          className="mt-2 flex w-full items-center gap-1.5 rounded-xl border border-dashed border-zinc-800/80 bg-transparent px-3 py-2 text-xs text-zinc-500 transition hover:border-zinc-700 hover:bg-zinc-900/40 hover:text-zinc-300"
          style={{
            borderColor: `${accent}33`,
            color: accent,
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          New Task
        </button>
      )}
    </section>
  );
}
