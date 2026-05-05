"use client";

import { useMemo } from "react";
import { GitBranch, GitMerge, Sparkles, Target, X } from "lucide-react";
import type { BoardGroup, WorkflowConfig } from "@/lib/types";

interface Props {
  open: boolean;
  groups: BoardGroup[];
  workflow: WorkflowConfig;
  onClose: () => void;
}

const CARD_W = 196;
const CARD_H = 68;
const H_GAP = 64;
const V_GAP = 36;
const PAD = 60;

type NodeRole = "pre" | "trigger" | "branch" | "merge" | "post";

interface DiagramNode {
  key: string;          // unik di diagram
  group: BoardGroup;
  x: number;            // pixel
  y: number;
  role: NodeRole;
  branchLabel?: string; // untuk role=branch
  stepIndex?: number;   // untuk role=branch
  stepCount?: number;
}

interface DiagramEdge {
  from: string;
  to: string;
}

export default function WorkflowDiagram({
  open,
  groups,
  workflow,
  onClose,
}: Props) {
  const layout = useMemo(() => {
    const groupById = new Map(groups.map((g) => [g.id, g] as const));
    const trigger = workflow.triggerGroupId
      ? groupById.get(workflow.triggerGroupId)
      : null;
    const merge = workflow.mergeGroupId
      ? groupById.get(workflow.mergeGroupId)
      : null;
    const branchingId = workflow.branchingGroupId;
    const doneId = workflow.doneGroupId;

    const branchStepIds = new Set<string>();
    for (const b of workflow.branches) {
      for (const s of b.steps) branchStepIds.add(s.groupId);
    }

    // Pre-trigger: visible groups dengan sort_order < trigger sort_order,
    // bukan branch step, bukan merge.
    const preChain = trigger
      ? groups
          .filter(
            (g) =>
              !g.hidden &&
              g.sortOrder < trigger.sortOrder &&
              !branchStepIds.has(g.id) &&
              g.id !== merge?.id &&
              g.id !== branchingId &&
              g.id !== doneId,
          )
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : [];

    // Post-merge.
    const postChain = merge
      ? groups
          .filter(
            (g) =>
              !g.hidden &&
              g.sortOrder > merge.sortOrder &&
              !branchStepIds.has(g.id) &&
              g.id !== trigger?.id &&
              g.id !== branchingId &&
              g.id !== doneId,
          )
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : [];

    // Hitung kolom (cx) untuk tiap node.
    const nodes: DiagramNode[] = [];
    const edges: DiagramEdge[] = [];
    let cx = 0;

    function colX(c: number) {
      return PAD + c * (CARD_W + H_GAP);
    }
    function rowY(r: number) {
      return PAD + r * (CARD_H + V_GAP);
    }

    // Pre-chain di row 0.
    let prevKey: string | null = null;
    for (const g of preChain) {
      const key = `n_${g.id}`;
      nodes.push({
        key,
        group: g,
        x: colX(cx),
        y: rowY(0),
        role: "pre",
      });
      if (prevKey) edges.push({ from: prevKey, to: key });
      prevKey = key;
      cx++;
    }

    let triggerKey: string | null = null;
    if (trigger) {
      triggerKey = `n_${trigger.id}`;
      nodes.push({
        key: triggerKey,
        group: trigger,
        x: colX(cx),
        y: rowY(0),
        role: "trigger",
      });
      if (prevKey) edges.push({ from: prevKey, to: triggerKey });
      cx++;
    }

    // Branches di row 1..N
    const branchStartCx = cx;
    let maxBranchEndCx = branchStartCx;
    workflow.branches.forEach((b, bIdx) => {
      const row = bIdx + 1;
      let bcx = branchStartCx;
      let prevStepKey: string | null = null;
      b.steps.forEach((s, sIdx) => {
        const g = groupById.get(s.groupId);
        if (!g) return;
        const key = `n_b_${b.id}_${s.id}`;
        nodes.push({
          key,
          group: g,
          x: colX(bcx),
          y: rowY(row),
          role: "branch",
          branchLabel: b.label,
          stepIndex: sIdx + 1,
          stepCount: b.steps.length,
        });
        if (sIdx === 0 && triggerKey) {
          edges.push({ from: triggerKey, to: key });
        } else if (prevStepKey) {
          edges.push({ from: prevStepKey, to: key });
        }
        prevStepKey = key;
        bcx++;
      });
      maxBranchEndCx = Math.max(maxBranchEndCx, bcx);

      // Last step → merge (kita pasang nanti setelah merge node ada).
    });

    cx = Math.max(cx + 1, maxBranchEndCx);

    let mergeKey: string | null = null;
    if (merge) {
      mergeKey = `n_${merge.id}`;
      nodes.push({
        key: mergeKey,
        group: merge,
        x: colX(cx),
        y: rowY(0),
        role: "merge",
      });
      // Edges dari last step tiap branch → merge
      workflow.branches.forEach((b) => {
        if (b.steps.length === 0) return;
        const lastStep = b.steps[b.steps.length - 1];
        edges.push({
          from: `n_b_${b.id}_${lastStep.id}`,
          to: mergeKey!,
        });
      });
      cx++;
    }

    // Post-chain di row 0.
    prevKey = mergeKey;
    for (const g of postChain) {
      const key = `n_${g.id}`;
      nodes.push({
        key,
        group: g,
        x: colX(cx),
        y: rowY(0),
        role: "post",
      });
      if (prevKey) edges.push({ from: prevKey, to: key });
      prevKey = key;
      cx++;
    }

    // Total dimensi canvas.
    const cols = cx;
    const rows = workflow.branches.length + 1;
    const totalW = PAD * 2 + cols * CARD_W + (cols - 1) * H_GAP;
    const totalH = PAD * 2 + rows * CARD_H + (rows - 1) * V_GAP;

    return { nodes, edges, totalW, totalH };
  }, [groups, workflow]);

  if (!open) return null;

  const { nodes, edges, totalW, totalH } = layout;

  const nodeByKey = new Map(nodes.map((n) => [n.key, n] as const));
  const isComplete =
    workflow.triggerGroupId &&
    workflow.branchingGroupId &&
    workflow.mergeGroupId &&
    workflow.doneGroupId &&
    workflow.branches.length > 0 &&
    workflow.branches.every((b) => b.steps.length > 0);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-zinc-950">
      <header className="flex items-center justify-between gap-4 border-b border-zinc-900 bg-zinc-950/95 px-8 py-4 backdrop-blur">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            <GitBranch className="h-3 w-3" />
            Workflow Diagram
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-zinc-100">
            Visualisasi alur branching & auto-merge
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <Legend />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {!isComplete && (
        <div className="border-b border-amber-500/20 bg-amber-500/5 px-8 py-2 text-xs text-amber-300">
          Workflow belum lengkap — diagram hanya menampilkan bagian yang sudah
          dikonfigurasi.
        </div>
      )}

      <div
        className="board-scroll flex-1 overflow-auto"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          backgroundPosition: "0 0, 0 0",
        }}
      >
        {nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center p-12 text-center text-zinc-500">
            <div>
              <p className="text-sm">
                Belum ada alur untuk ditampilkan. Atur workflow dulu.
              </p>
            </div>
          </div>
        ) : (
          <div
            className="relative"
            style={{ width: totalW, height: totalH, minWidth: "100%" }}
          >
            {/* Edges (SVG) */}
            <svg
              className="pointer-events-none absolute inset-0"
              width={totalW}
              height={totalH}
              viewBox={`0 0 ${totalW} ${totalH}`}
            >
              <defs>
                <marker
                  id="wf-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#52525b" />
                </marker>
                <marker
                  id="wf-arrow-active"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#a1a1aa" />
                </marker>
              </defs>
              {edges.map((e, idx) => {
                const a = nodeByKey.get(e.from);
                const b = nodeByKey.get(e.to);
                if (!a || !b) return null;
                const x1 = a.x + CARD_W;
                const y1 = a.y + CARD_H / 2;
                const x2 = b.x;
                const y2 = b.y + CARD_H / 2;
                const dx = (x2 - x1) / 2;
                const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                return (
                  <path
                    key={idx}
                    d={path}
                    fill="none"
                    stroke="#52525b"
                    strokeWidth={1.5}
                    markerEnd="url(#wf-arrow)"
                  />
                );
              })}
            </svg>

            {/* Nodes (HTML cards) */}
            {nodes.map((n) => (
              <NodeCard key={n.key} node={n} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function NodeCard({ node }: { node: DiagramNode }) {
  const accent = node.group.color;
  const roleMeta: Record<NodeRole, { label: string; icon: React.ReactNode }> = {
    pre: { label: "", icon: null },
    post: { label: "", icon: null },
    trigger: {
      label: "Trigger",
      icon: <Sparkles className="h-3 w-3" />,
    },
    branch: {
      label: node.branchLabel
        ? `${node.branchLabel} · step ${node.stepIndex}/${node.stepCount}`
        : "Branch",
      icon: <GitBranch className="h-3 w-3" />,
    },
    merge: {
      label: "Auto-merge target",
      icon: <GitMerge className="h-3 w-3" />,
    },
  };
  const meta = roleMeta[node.role];

  return (
    <div
      className="absolute rounded-2xl border p-3 backdrop-blur transition"
      style={{
        left: node.x,
        top: node.y,
        width: CARD_W,
        height: CARD_H,
        backgroundColor: `${accent}15`,
        borderColor: `${accent}55`,
        boxShadow: `inset 3px 0 0 0 ${accent}66`,
      }}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{
            backgroundColor: accent,
            boxShadow: `0 0 0 3px ${accent}22`,
          }}
        />
        <span className="text-[10px] font-medium uppercase tracking-wider" style={{ color: accent }}>
          {node.group.name}
        </span>
      </div>
      {meta.label && (
        <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-zinc-900/60 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-zinc-400 ring-1 ring-zinc-800">
          {meta.icon}
          {meta.label}
        </div>
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="hidden items-center gap-3 text-[10px] text-zinc-500 md:flex">
      <span className="inline-flex items-center gap-1">
        <Sparkles className="h-3 w-3 text-amber-400" /> Trigger
      </span>
      <span className="inline-flex items-center gap-1">
        <GitBranch className="h-3 w-3 text-rose-400" /> Branch
      </span>
      <span className="inline-flex items-center gap-1">
        <GitMerge className="h-3 w-3 text-cyan-400" /> Merge
      </span>
      <span className="inline-flex items-center gap-1">
        <Target className="h-3 w-3 text-zinc-400" /> Linear
      </span>
    </div>
  );
}
