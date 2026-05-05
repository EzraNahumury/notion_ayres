"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

// =======================================================
// Modern notification system: confirm dialog + toasts.
// Pakai lewat <NotifyProvider> + hook useNotify().
// =======================================================

type ToastVariant = "info" | "success" | "error" | "warning";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
}

export interface ToastOptions {
  title?: string;
  description: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (v: boolean) => void;
}

interface NotifyApi {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  toast: (opts: ToastOptions) => void;
}

const NotifyContext = createContext<NotifyApi | null>(null);

export function useNotify(): NotifyApi {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error("useNotify must be used inside <NotifyProvider>");
  return ctx;
}

export function NotifyProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const idRef = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((arr) => arr.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (opts: ToastOptions) => {
      const id = ++idRef.current;
      const item: ToastItem = {
        id,
        variant: opts.variant ?? "info",
        durationMs: opts.durationMs ?? 4000,
        title: opts.title,
        description: opts.description,
      };
      setToasts((arr) => [...arr, item]);
      window.setTimeout(() => dismissToast(id), item.durationMs);
    },
    [dismissToast],
  );

  const confirm = useCallback(
    (opts: ConfirmOptions): Promise<boolean> => {
      return new Promise((resolve) => {
        setPending({ ...opts, resolve });
      });
    },
    [],
  );

  // Esc / Enter shortcut untuk confirm dialog.
  useEffect(() => {
    if (!pending) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        pending?.resolve(false);
        setPending(null);
      } else if (e.key === "Enter") {
        e.preventDefault();
        pending?.resolve(true);
        setPending(null);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pending]);

  const api = useMemo<NotifyApi>(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <NotifyContext.Provider value={api}>
      {children}

      {/* ==================== Toasts ==================== */}
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <Toast key={t.id} item={t} onDismiss={() => dismissToast(t.id)} />
        ))}
      </div>

      {/* ==================== Confirm Dialog ==================== */}
      {pending && (
        <ConfirmDialog
          opts={pending}
          onResolve={(v) => {
            pending.resolve(v);
            setPending(null);
          }}
        />
      )}
    </NotifyContext.Provider>
  );
}

// -------------------- Toast --------------------

const TOAST_VARIANT_STYLES: Record<
  ToastVariant,
  { bar: string; ring: string; icon: React.ReactNode; title: string }
> = {
  info: {
    bar: "from-zinc-500/20 via-zinc-500/0",
    ring: "ring-zinc-700/60",
    icon: <Info className="h-4 w-4 text-zinc-300" />,
    title: "text-zinc-100",
  },
  success: {
    bar: "from-emerald-500/30 via-emerald-500/0",
    ring: "ring-emerald-500/30",
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-300" />,
    title: "text-emerald-100",
  },
  error: {
    bar: "from-rose-500/30 via-rose-500/0",
    ring: "ring-rose-500/30",
    icon: <AlertCircle className="h-4 w-4 text-rose-300" />,
    title: "text-rose-100",
  },
  warning: {
    bar: "from-amber-500/30 via-amber-500/0",
    ring: "ring-amber-500/30",
    icon: <AlertTriangle className="h-4 w-4 text-amber-300" />,
    title: "text-amber-100",
  },
};

function Toast({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: () => void;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    // Trigger CSS transition pada mount.
    const t = window.setTimeout(() => setVisible(true), 10);
    return () => window.clearTimeout(t);
  }, []);

  const style = TOAST_VARIANT_STYLES[item.variant ?? "info"];

  return (
    <div
      className={`pointer-events-auto relative overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-950/90 p-3 pl-3.5 shadow-2xl ring-1 backdrop-blur transition-all duration-200 ${style.ring} ${
        visible ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"
      }`}
    >
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b ${style.bar.split(" ")[0]} to-transparent`}
        style={{
          background:
            item.variant === "error"
              ? "linear-gradient(to bottom, rgb(244 63 94), transparent)"
              : item.variant === "success"
                ? "linear-gradient(to bottom, rgb(16 185 129), transparent)"
                : item.variant === "warning"
                  ? "linear-gradient(to bottom, rgb(245 158 11), transparent)"
                  : "linear-gradient(to bottom, rgb(113 113 122), transparent)",
        }}
      />
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 shrink-0">{style.icon}</div>
        <div className="min-w-0 flex-1">
          {item.title && (
            <p className={`text-sm font-semibold ${style.title}`}>{item.title}</p>
          )}
          <p className="text-xs text-zinc-400">{item.description}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="-mr-1 -mt-1 rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
          aria-label="Dismiss"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

// -------------------- Confirm Dialog --------------------

function ConfirmDialog({
  opts,
  onResolve,
}: {
  opts: ConfirmOptions;
  onResolve: (v: boolean) => void;
}) {
  const danger = opts.variant === "danger";
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
      onClick={() => onResolve(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <div className="flex items-start gap-3 p-6">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
              danger
                ? "bg-rose-500/10 text-rose-300 ring-rose-500/30"
                : "bg-zinc-800 text-zinc-300 ring-zinc-700"
            }`}
          >
            {danger ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <Info className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-zinc-100">{opts.title}</h3>
            {opts.description && (
              <p className="mt-1 text-sm text-zinc-400">{opts.description}</p>
            )}
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-zinc-900 bg-zinc-950/60 px-6 py-3">
          <button
            type="button"
            onClick={() => onResolve(false)}
            className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 transition hover:text-zinc-100"
          >
            {opts.cancelLabel ?? "Batal"}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => onResolve(true)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              danger
                ? "bg-rose-500 text-rose-50 hover:bg-rose-400"
                : "bg-zinc-100 text-zinc-900 hover:bg-white"
            }`}
          >
            {opts.confirmLabel ?? "OK"}
          </button>
        </footer>
      </div>
    </div>
  );
}
