"use client";

import { useEffect, useState } from "react";
import { ArrowRight, GitBranch, Plus, Trash2, X } from "lucide-react";
import type { BoardGroup, WorkflowConfig } from "@/lib/types";

// Format payload yang dikirim ke handler.
export interface WorkflowDraft {
  triggerGroupId: string | null;
  branchingGroupId: string | null;
  mergeGroupId: string | null;
  doneGroupId: string | null;
  triggerLabel: string;
  branches: Array<{
    id?: string;
    label: string;
    titlePrefix: string;
    sortOrder: number;
    steps: Array<{ groupId: string; sortOrder: number }>;
  }>;
}

interface Props {
  open: boolean;
  groups: BoardGroup[];
  config: WorkflowConfig;
  onClose: () => void;
  onSaved: (config: WorkflowConfig) => void;
  onSave: (next: WorkflowDraft) => Promise<WorkflowConfig>;
}

interface DraftBranch {
  id?: string;
  label: string;
  titlePrefix: string;
  steps: string[]; // group_id list
}

export default function WorkflowSettingsModal({
  open,
  groups,
  config,
  onClose,
  onSaved,
  onSave,
}: Props) {
  const [triggerLabel, setTriggerLabel] = useState(config.triggerLabel);
  const [triggerGroupId, setTriggerGroupId] = useState<string>(config.triggerGroupId ?? "");
  const [branchingGroupId, setBranchingGroupId] = useState<string>(
    config.branchingGroupId ?? "",
  );
  const [mergeGroupId, setMergeGroupId] = useState<string>(config.mergeGroupId ?? "");
  const [doneGroupId, setDoneGroupId] = useState<string>(config.doneGroupId ?? "");
  const [branches, setBranches] = useState<DraftBranch[]>(
    config.branches.map((b) => ({
      id: b.id,
      label: b.label,
      titlePrefix: b.titlePrefix,
      steps: b.steps.map((s) => s.groupId),
    })),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTriggerLabel(config.triggerLabel);
    setTriggerGroupId(config.triggerGroupId ?? "");
    setBranchingGroupId(config.branchingGroupId ?? "");
    setMergeGroupId(config.mergeGroupId ?? "");
    setDoneGroupId(config.doneGroupId ?? "");
    setBranches(
      config.branches.map((b) => ({
        id: b.id,
        label: b.label,
        titlePrefix: b.titlePrefix,
        steps: b.steps.map((s) => s.groupId),
      })),
    );
    setError(null);
  }, [open, config]);

  if (!open) return null;

  const visibleGroups = groups.filter((g) => !g.hidden);
  const hiddenGroups = groups.filter((g) => g.hidden);
  const groupById = new Map(groups.map((g) => [g.id, g] as const));

  function updateBranch(idx: number, patch: Partial<DraftBranch>) {
    setBranches((arr) => arr.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  }
  function addBranch() {
    setBranches((arr) => [
      ...arr,
      {
        label: "",
        titlePrefix: "",
        steps: [],
      },
    ]);
  }
  function removeBranch(idx: number) {
    setBranches((arr) => arr.filter((_, i) => i !== idx));
  }
  function addStep(idx: number) {
    setBranches((arr) =>
      arr.map((b, i) =>
        i === idx ? { ...b, steps: [...b.steps, visibleGroups[0]?.id ?? ""] } : b,
      ),
    );
  }
  function setStep(branchIdx: number, stepIdx: number, gid: string) {
    setBranches((arr) =>
      arr.map((b, i) =>
        i === branchIdx
          ? {
              ...b,
              steps: b.steps.map((s, j) => (j === stepIdx ? gid : s)),
            }
          : b,
      ),
    );
  }
  function removeStep(branchIdx: number, stepIdx: number) {
    setBranches((arr) =>
      arr.map((b, i) =>
        i === branchIdx
          ? { ...b, steps: b.steps.filter((_, j) => j !== stepIdx) }
          : b,
      ),
    );
  }
  function moveStep(branchIdx: number, stepIdx: number, dir: -1 | 1) {
    setBranches((arr) =>
      arr.map((b, i) => {
        if (i !== branchIdx) return b;
        const next = [...b.steps];
        const j = stepIdx + dir;
        if (j < 0 || j >= next.length) return b;
        [next[stepIdx], next[j]] = [next[j], next[stepIdx]];
        return { ...b, steps: next };
      }),
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!triggerLabel.trim()) {
      setError("Trigger label wajib diisi");
      return;
    }
    for (const b of branches) {
      if (!b.label.trim() || !b.titlePrefix.trim()) {
        setError("Setiap branch wajib punya label & title prefix");
        return;
      }
      if (b.steps.length === 0) {
        setError(`Branch "${b.label}" minimal harus punya 1 step`);
        return;
      }
      if (b.steps.some((s) => !s)) {
        setError(`Setiap step di branch "${b.label}" wajib pilih group`);
        return;
      }
    }
    setSubmitting(true);
    try {
      const result = await onSave({
        triggerGroupId: triggerGroupId || null,
        branchingGroupId: branchingGroupId || null,
        mergeGroupId: mergeGroupId || null,
        doneGroupId: doneGroupId || null,
        triggerLabel: triggerLabel.trim(),
        branches: branches.map((b, i) => ({
          id: b.id,
          label: b.label.trim(),
          titlePrefix: b.titlePrefix.trim(),
          sortOrder: (i + 1) * 10,
          steps: b.steps.map((groupId, j) => ({
            groupId,
            sortOrder: (j + 1) * 10,
          })),
        })),
      });
      onSaved(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="flex max-h-full w-full max-w-3xl flex-col rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <header className="flex items-start justify-between border-b border-zinc-900 p-6">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
              <GitBranch className="h-4 w-4" />
              Workflow Settings
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              Konfigurasi branching: pilih trigger, daftar branch dengan step
              pipeline-nya, lalu auto-merge target setelah semua selesai.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <Section
            title="1 · Trigger"
            description="Saat parent task ada di status ini, tombol akan muncul untuk men-trigger branching."
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Trigger group">
                <Select
                  value={triggerGroupId}
                  onChange={setTriggerGroupId}
                  options={visibleGroups.map((g) => ({ value: g.id, label: g.name }))}
                />
              </Field>
              <Field label="Button label">
                <input
                  value={triggerLabel}
                  onChange={(e) => setTriggerLabel(e.target.value)}
                  className={inputCls}
                  placeholder="Selesai Approval"
                />
              </Field>
            </div>
          </Section>

          <Section
            title="2 · Hidden states"
            description="Group hidden untuk parent (Branching) & branch yang sudah selesai (Done)."
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Branching limbo (parent)">
                <Select
                  value={branchingGroupId}
                  onChange={setBranchingGroupId}
                  options={[
                    ...hiddenGroups.map((g) => ({ value: g.id, label: g.name })),
                    ...visibleGroups.map((g) => ({
                      value: g.id,
                      label: `${g.name} (visible)`,
                    })),
                  ]}
                />
              </Field>
              <Field label="Done limbo (branch)">
                <Select
                  value={doneGroupId}
                  onChange={setDoneGroupId}
                  options={[
                    ...hiddenGroups.map((g) => ({ value: g.id, label: g.name })),
                    ...visibleGroups.map((g) => ({
                      value: g.id,
                      label: `${g.name} (visible)`,
                    })),
                  ]}
                />
              </Field>
            </div>
          </Section>

          <Section
            title="3 · Auto-merge target"
            description="Saat semua branch sudah Done, parent otomatis pindah ke group ini."
          >
            <Field label="Merge target">
              <Select
                value={mergeGroupId}
                onChange={setMergeGroupId}
                options={visibleGroups.map((g) => ({ value: g.id, label: g.name }))}
              />
            </Field>
          </Section>

          <Section
            title="4 · Branches"
            description="Tiap branch punya pipeline (urutan group) yang dilalui branch task. Done aktif di step terakhir."
            action={
              <button
                type="button"
                onClick={addBranch}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 ring-1 ring-zinc-800 transition hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add branch
              </button>
            }
          >
            {branches.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-500">
                Belum ada branch. Tambah minimal satu untuk mengaktifkan workflow.
              </p>
            ) : (
              <div className="space-y-3">
                {branches.map((b, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3"
                  >
                    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                      <Field label="Label">
                        <input
                          value={b.label}
                          onChange={(e) =>
                            updateBranch(idx, { label: e.target.value })
                          }
                          placeholder="Produksi"
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Title prefix">
                        <input
                          value={b.titlePrefix}
                          onChange={(e) =>
                            updateBranch(idx, { titlePrefix: e.target.value })
                          }
                          placeholder="PRODUKSI - "
                          className={inputCls}
                        />
                      </Field>
                      <button
                        type="button"
                        onClick={() => removeBranch(idx)}
                        className="mb-[2px] rounded-md p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                        title="Hapus branch"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                          Pipeline ({b.steps.length} step{b.steps.length === 1 ? "" : "s"})
                        </span>
                        <button
                          type="button"
                          onClick={() => addStep(idx)}
                          className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800"
                        >
                          <Plus className="h-3 w-3" />
                          Add step
                        </button>
                      </div>

                      {b.steps.length === 0 ? (
                        <p className="rounded-md border border-dashed border-zinc-800/80 px-3 py-2 text-center text-[11px] text-zinc-500">
                          Belum ada step. Branch task akan lahir di step pertama →
                          mengalir ke kanan → Done aktif di step terakhir.
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {b.steps.map((stepGroupId, si) => {
                            const g = groupById.get(stepGroupId);
                            return (
                              <div key={si} className="flex items-center gap-1">
                                <div className="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-1">
                                  <span className="text-[10px] text-zinc-500">
                                    {si + 1}
                                  </span>
                                  <select
                                    value={stepGroupId}
                                    onChange={(e) => setStep(idx, si, e.target.value)}
                                    className="bg-transparent text-xs text-zinc-100 outline-none"
                                    style={{ color: g?.color ?? undefined }}
                                  >
                                    <option value="">— pilih —</option>
                                    {visibleGroups.map((vg) => (
                                      <option key={vg.id} value={vg.id}>
                                        {vg.name}
                                      </option>
                                    ))}
                                  </select>
                                  <div className="flex flex-col">
                                    <button
                                      type="button"
                                      onClick={() => moveStep(idx, si, -1)}
                                      disabled={si === 0}
                                      className="text-[8px] text-zinc-500 hover:text-zinc-200 disabled:opacity-30"
                                      aria-label="Naikkan"
                                    >
                                      ◀
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveStep(idx, si, 1)}
                                      disabled={si === b.steps.length - 1}
                                      className="text-[8px] text-zinc-500 hover:text-zinc-200 disabled:opacity-30"
                                      aria-label="Turunkan"
                                    >
                                      ▶
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeStep(idx, si)}
                                    className="text-zinc-500 hover:text-rose-400"
                                    aria-label="Hapus step"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                                {si < b.steps.length - 1 && (
                                  <ArrowRight className="h-3 w-3 text-zinc-600" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>

        {error && (
          <div className="mx-6 mb-3 rounded-md bg-rose-500/10 px-3 py-2 text-xs text-rose-300 ring-1 ring-rose-500/20">
            {error}
          </div>
        )}

        <footer className="flex items-center justify-between border-t border-zinc-900 px-6 py-4">
          <p className="text-[11px] text-zinc-600">
            Perubahan langsung berlaku ke parent yang akan di-trigger berikutnya.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:text-zinc-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-zinc-100 px-4 py-1.5 text-sm font-semibold text-zinc-900 transition hover:bg-white disabled:opacity-50"
            >
              {submitting ? "Saving…" : "Save workflow"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}

function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-zinc-200">{title}</h4>
          {description && (
            <p className="mt-0.5 text-xs text-zinc-500">{description}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </span>
      {children}
    </label>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    >
      <option value="">— pilih —</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const inputCls =
  "w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-600";
