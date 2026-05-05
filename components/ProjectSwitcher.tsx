"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Home, Plus } from "lucide-react";
import type { Project } from "@/lib/types";

interface Props {
  current: Project;
  projects: Project[];
  onCreateClick: () => void;
}

export default function ProjectSwitcher({
  current,
  projects,
  onCreateClick,
}: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (!ref.current) return;
      if (!ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-zinc-900"
      >
        <div
          className="emoji flex h-9 w-9 items-center justify-center rounded-xl text-base ring-1"
          style={{
            backgroundColor: `${current.color}1a`,
            color: current.color,
            boxShadow: `inset 0 0 0 1px ${current.color}33`,
          }}
        >
          {current.emoji ?? "📁"}
        </div>
        <div className="min-w-0">
          <h1 className="flex items-center gap-1 text-lg font-semibold tracking-tight text-zinc-100">
            <span className="max-w-[260px] truncate">{current.name}</span>
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          </h1>
          <p className="text-xs text-zinc-500">Switch / manage project</p>
        </div>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-40 mt-2 w-72 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
            onClick={() => setOpen(false)}
          >
            <Home className="h-3.5 w-3.5" />
            All projects
          </Link>
          <div className="my-1 border-t border-zinc-900" />
          <ul className="max-h-64 overflow-y-auto py-1">
            {projects.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/p/${p.id}`}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition ${
                    p.id === current.id
                      ? "bg-zinc-900 text-zinc-100"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                  }`}
                >
                  <span
                    className="emoji flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sm"
                    style={{
                      backgroundColor: `${p.color}1a`,
                      color: p.color,
                    }}
                  >
                    {p.emoji ?? "📁"}
                  </span>
                  <span className="truncate">{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-zinc-900 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCreateClick();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
            >
              <Plus className="h-3.5 w-3.5" />
              New project
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
