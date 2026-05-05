"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquare, Pencil, Send, Trash2, X } from "lucide-react";
import type { Task, TaskComment } from "@/lib/types";
import { useNotify } from "./Notify";

const DISPLAY_NAME_KEY = "retail_board.displayName";

interface Props {
  open: boolean;
  task: Task | null;
  onClose: () => void;
  // Callback untuk update count di Board (tanpa refresh seluruh list).
  onCountChange?: (taskId: string, delta: number) => void;
}

export default function CommentsModal({
  open,
  task,
  onClose,
  onCountChange,
}: Props) {
  const notify = useNotify();
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [author, setAuthor] = useState("");
  const [editingAuthor, setEditingAuthor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  // Load display name dari localStorage.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = window.localStorage.getItem(DISPLAY_NAME_KEY);
    if (stored) setAuthor(stored);
  }, []);

  // Fetch comments tiap modal dibuka untuk task baru.
  useEffect(() => {
    if (!open || !task) return;
    let cancelled = false;
    setLoading(true);
    setComments([]);
    setDraft("");
    fetch(`/api/tasks/${task.id}/comments`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setComments(data.comments ?? []);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, task]);

  // Auto-scroll ke bawah saat comments bertambah.
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [comments.length]);

  if (!open || !task) return null;

  const trimmedAuthor = author.trim();

  function persistAuthor(name: string) {
    setAuthor(name);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DISPLAY_NAME_KEY, name);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || !task) return;
    if (!trimmedAuthor) {
      setEditingAuthor(true);
      notify.toast({
        variant: "warning",
        description: "Set display name dulu sebelum komen.",
      });
      return;
    }
    if (!draft.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: trimmedAuthor, body: draft.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal kirim");
      setComments((arr) => [...arr, data.comment]);
      setDraft("");
      onCountChange?.(task.id, 1);
    } catch (err) {
      notify.toast({
        variant: "error",
        description: err instanceof Error ? err.message : "Error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(c: TaskComment) {
    const ok = await notify.confirm({
      title: "Hapus komentar?",
      description: "Komentar akan dihapus permanen.",
      confirmLabel: "Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/comments/${c.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      notify.toast({
        variant: "error",
        description: data.error ?? "Gagal hapus",
      });
      return;
    }
    setComments((arr) => arr.filter((x) => x.id !== c.id));
    if (task) onCountChange?.(task.id, -1);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-900 p-5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              <MessageSquare className="h-3 w-3" />
              Comments
            </p>
            <h3 className="mt-0.5 truncate text-sm font-semibold text-zinc-100">
              {task.title}
            </h3>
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

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="text-center text-xs text-zinc-500">Memuat…</p>
          ) : comments.length === 0 ? (
            <p className="text-center text-xs text-zinc-500">
              Belum ada komentar. Jadi yang pertama 👇
            </p>
          ) : (
            <ul className="space-y-4">
              {comments.map((c) => (
                <CommentItem key={c.id} comment={c} onDelete={handleDelete} />
              ))}
              <div ref={listEndRef} />
            </ul>
          )}
        </div>

        <form
          onSubmit={submit}
          className="border-t border-zinc-900 bg-zinc-950/80 p-4"
        >
          <div className="flex items-start gap-2.5">
            <Avatar name={trimmedAuthor || "?"} />
            <div className="min-w-0 flex-1">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit(e as unknown as React.FormEvent);
                  }
                }}
                placeholder="Add a comment…"
                rows={2}
                className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-600"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !draft.trim()}
              className="mt-0.5 rounded-lg bg-zinc-100 p-2 text-zinc-900 transition hover:bg-white disabled:opacity-30"
              aria-label="Send"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span>Posting as:</span>
            {editingAuthor ? (
              <input
                autoFocus
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                onBlur={() => {
                  setEditingAuthor(false);
                  persistAuthor(author.trim() || "");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setEditingAuthor(false);
                    persistAuthor(author.trim() || "");
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setEditingAuthor(false);
                  }
                }}
                placeholder="Nama kamu"
                className="w-32 rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-100 outline-none focus:border-zinc-500"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingAuthor(true)}
                className="inline-flex items-center gap-1 rounded-md px-1 text-zinc-300 hover:bg-zinc-900"
              >
                <strong className="font-medium">{trimmedAuthor || "(set name)"}</strong>
                <Pencil className="h-2.5 w-2.5 text-zinc-500" />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

function CommentItem({
  comment,
  onDelete,
}: {
  comment: TaskComment;
  onDelete: (c: TaskComment) => void;
}) {
  return (
    <li className="group flex gap-2.5">
      <Avatar name={comment.author} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-zinc-200">
            {comment.author}
          </span>
          <span className="text-[10px] text-zinc-500">
            {relativeTime(comment.createdAt)}
          </span>
          <button
            type="button"
            onClick={() => onDelete(comment)}
            className="ml-auto rounded p-0.5 text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:text-rose-400"
            aria-label="Delete"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-zinc-300">
          {comment.body}
        </p>
      </div>
    </li>
  );
}

function Avatar({ name }: { name: string }) {
  const letter = (name?.trim()?.[0] ?? "?").toUpperCase();
  // hue dari kode karakter — stable per nama
  const hue = name
    ? Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0) % 360
    : 0;
  return (
    <div
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white ring-1 ring-black/30"
      style={{ backgroundColor: `hsl(${hue} 50% 35%)` }}
    >
      {letter}
    </div>
  );
}

function relativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso.replace(" ", "T")).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return "baru saja";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} hari lalu`;
  return new Date(iso.replace(" ", "T")).toLocaleDateString();
}
