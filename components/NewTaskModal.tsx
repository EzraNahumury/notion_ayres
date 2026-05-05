"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { BoardGroup, Task } from "@/lib/types";

interface Props {
  open: boolean;
  projectId: string;
  groups: BoardGroup[];
  // Group names yang tidak boleh jadi status awal task (branching/done/merge).
  disallowedManualStatuses: Set<string>;
  defaultStatus?: string;
  onClose: () => void;
  onCreated: (task: Task) => void;
}

export default function NewTaskModal({
  open,
  projectId,
  groups,
  disallowedManualStatuses,
  defaultStatus,
  onClose,
  onCreated,
}: Props) {
  const selectableGroups = groups.filter(
    (g) => !g.hidden && !disallowedManualStatuses.has(g.name),
  );

  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<string>(
    defaultStatus ?? selectableGroups[0]?.name ?? "",
  );
  const [pic, setPic] = useState("");
  const [deadline, setDeadline] = useState("");
  const [category, setCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle("");
      setStatus(defaultStatus ?? selectableGroups[0]?.name ?? "");
      setPic("");
      setDeadline("");
      setCategory("");
      setNotes("");
      setError(null);
    }
    // selectableGroups depends on groups; safe to omit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultStatus]);

  if (!open) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title wajib diisi");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          title: title.trim(),
          status,
          pic: pic.trim() || null,
          deadline: deadline || null,
          category: category.trim() || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal membuat task");
      onCreated(data.task as Task);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat task");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">New Product</h3>
            <p className="text-xs text-zinc-500">Tambah parent task baru ke board.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <Field label="Title *">
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sepatu Ayres REVERTO"
              className={inputCls}
            />
          </Field>

          <Field label="Status awal">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={inputCls}
            >
              {selectableGroups.map((g) => (
                <option key={g.id} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="PIC">
              <input
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Adi"
                className={inputCls}
              />
            </Field>
            <Field label="Deadline">
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="Category">
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Daily / ExerC / Calcio …"
              className={inputCls}
            />
          </Field>

          <Field label="Notes">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className={`${inputCls} resize-none`}
            />
          </Field>
        </div>

        {error && (
          <p className="mt-4 rounded-md bg-rose-500/10 px-3 py-2 text-xs text-rose-300 ring-1 ring-rose-500/20">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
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
            {submitting ? "Saving…" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-600";
