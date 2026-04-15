"use client";

import { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface ServerModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}

export function ServerModal({
  open,
  title,
  description,
  onClose,
  children,
}: ServerModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className={cn(
          "w-full max-w-md rounded-2xl border border-cyan-300/20",
          "bg-[linear-gradient(145deg,rgba(10,27,44,0.96),rgba(6,16,32,0.94))]",
          "p-5 shadow-[0_24px_80px_rgba(0,0,0,0.45)]",
        )}
      >
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm text-[var(--text-muted)]">{description}</p>
        ) : null}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
