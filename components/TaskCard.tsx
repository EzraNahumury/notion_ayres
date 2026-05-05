"use client";

import { useState } from "react";
import {
  Calendar,
  CheckCircle2,
  CornerLeftUp,
  GitBranch,
  MessageSquare,
  Tag,
  User,
} from "lucide-react";
import type { BoardGroup, Task, WorkflowConfig } from "@/lib/types";

interface Props {
  task: Task;
  group: BoardGroup | undefined;
  visibleGroups: BoardGroup[];
  workflow: WorkflowConfig;
  triggerGroupName: string | null;
  // Map branch_id → step group names (urut), supaya kita bisa cek
  // step terakhir (Done aktif) dan progress.
  stepNamesByBranch: Map<string, string[]>;
  disallowedManualStatuses: Set<string>;
  onMoveStatus: (task: Task, newStatus: string) => Promise<void> | void;
  onCompleteApproval: (task: Task) => Promise<void> | void;
  onMarkDone: (task: Task) => Promise<void> | void;
  onOpenComments: (task: Task) => void;
  onDragStart?: (task: Task) => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
}

export default function TaskCard({
  task,
  group,
  workflow,
  triggerGroupName,
  stepNamesByBranch,
  onCompleteApproval,
  onMarkDone,
  onOpenComments,
  onDragStart,
  onDragEnd,
  isDragging = false,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const isBranch = task.type === "branch";
  const accent = group?.color ?? "#71717a";

  const hasMeta = Boolean(
    task.notes || task.pic || task.deadline || task.category,
  );

  // Step indicator + tombol Done logic.
  const stepNames =
    isBranch && task.branchId ? stepNamesByBranch.get(task.branchId) ?? [] : [];
  const stepIdx = stepNames.indexOf(task.status);
  const isLastStep = stepIdx >= 0 && stepIdx === stepNames.length - 1;

  async function approve(e: React.MouseEvent) {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await onCompleteApproval(task);
    } finally {
      setBusy(false);
    }
  }

  async function done(e: React.MouseEvent) {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await onMarkDone(task);
    } finally {
      setBusy(false);
    }
  }

  const showApproveBtn =
    !isBranch && triggerGroupName !== null && task.status === triggerGroupName;
  const showDoneBtn = isBranch && isLastStep;
  // Branch task BISA di-drag, tapi hanya bisa drop ke step pipeline-nya.
  const draggable = true;

  return (
    <article
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) return;
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart?.(task);
      }}
      onDragEnd={() => onDragEnd?.()}
      onClick={() => setExpanded((v) => !v)}
      className={`group relative rounded-xl border p-3 backdrop-blur transition ${
        draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
      } ${isDragging ? "opacity-40" : ""}`}
      style={{
        backgroundColor: `${accent}14`,
        borderColor: `${accent}33`,
      }}
    >
      {/* Branch label kecil (hanya untuk branch task) */}
      {isBranch && (
        <div className="mb-1.5 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-rose-300 ring-1 ring-rose-500/20">
            <GitBranch className="h-2.5 w-2.5" />
            Branch
          </span>
          {stepNames.length > 1 && stepIdx >= 0 && (
            <span className="text-[9px] font-medium uppercase tracking-wider text-zinc-500">
              Step {stepIdx + 1}/{stepNames.length}
            </span>
          )}
        </div>
      )}

      {/* Title */}
      <h3 className="text-sm font-semibold leading-snug text-zinc-100">
        {task.title}
      </h3>

      {/* Parent reference (branch only) */}
      {isBranch && task.parentTitle && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-zinc-500">
          <CornerLeftUp className="h-3 w-3" />
          <span className="truncate">{task.parentTitle}</span>
        </p>
      )}

      {/* Indikator komentar — klik buka modal */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenComments(task);
        }}
        className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[11px] text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-300"
        aria-label="Open comments"
      >
        <MessageSquare className="h-3 w-3" />
        {task.commentCount}
      </button>

      {/* Expanded meta */}
      {expanded && hasMeta && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-zinc-800/60 pt-2 text-[11px] text-zinc-400"
        >
          {task.pic && (
            <span className="inline-flex items-center gap-1">
              <User className="h-3 w-3" />
              {task.pic}
            </span>
          )}
          {task.deadline && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {task.deadline}
            </span>
          )}
          {task.category && (
            <span className="inline-flex items-center gap-1">
              <Tag className="h-3 w-3" />
              {task.category}
            </span>
          )}
          {task.notes && (
            <p className="basis-full text-zinc-500">{task.notes}</p>
          )}
        </div>
      )}

      {/* Workflow action button — selalu tampil kalau applicable */}
      {(showApproveBtn || showDoneBtn) && (
        <div className="mt-2.5 flex justify-end">
          {showApproveBtn && (
            <button
              type="button"
              onClick={approve}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-500/30 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              <GitBranch className="h-3 w-3" />
              {workflow.triggerLabel}
            </button>
          )}
          {showDoneBtn && (
            <button
              type="button"
              onClick={done}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3 w-3" />
              Done
            </button>
          )}
        </div>
      )}
    </article>
  );
}
