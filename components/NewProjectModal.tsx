"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Project } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (project: Project) => void;
}

const COLOR_PRESETS = [
  "#6366F1",
  "#8B5CF6",
  "#A855F7",
  "#F59E0B",
  "#10B981",
  "#EC4899",
  "#06B6D4",
  "#14B8A6",
  "#F43F5E",
];

// Beberapa karakter butuh ️ supaya selalu render sebagai emoji warna,
// bukan glyph text monokrom kecil.
const EMOJI_PRESETS = [
  "✂️",
  "🧵",
  "🪡",
  "👟",
  "👕",
  "🧥",
  "🧢",
  "🎽",
  "🩳",
  "🎒",
  "💼",
  "👜",
  "📦",
  "🛍️",
  "🏷️",
  "🎨",
  "🖌️",
  "✨",
  "⭐️",
  "🔥",
  "💎",
  "🚀",
];

export default function NewProjectModal({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState<string>(EMOJI_PRESETS[0]);
  const [color, setColor] = useState(COLOR_PRESETS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setEmoji(EMOJI_PRESETS[0]);
      setColor(COLOR_PRESETS[0]);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Name wajib diisi");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), emoji, color }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal membuat project");
      onCreated(data.project as Project);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat project");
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
            <h3 className="text-base font-semibold text-zinc-100">New Project</h3>
            <p className="text-xs text-zinc-500">
              Setiap project punya board sendiri (10 default kolom otomatis dibuat).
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
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Project name *
            </span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project Marketing 2026 / Sepatu Lokal Series …"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-600"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Emoji
            </span>
            <div className="grid grid-cols-8 gap-2">
              {EMOJI_PRESETS.map((e) => (
                <button
                  type="button"
                  key={e}
                  onClick={() => setEmoji(e)}
                  className={`emoji flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border text-lg transition ${
                    emoji === e
                      ? "border-zinc-600 bg-zinc-800"
                      : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Color
            </span>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full border transition ${
                    color === c
                      ? "ring-2 ring-zinc-100 ring-offset-2 ring-offset-zinc-950"
                      : "ring-0"
                  }`}
                  style={{ backgroundColor: c, borderColor: `${c}66` }}
                  aria-label={`Pilih ${c}`}
                />
              ))}
            </div>
          </div>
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
