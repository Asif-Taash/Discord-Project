import { ReactNode } from "react";

import { env } from "@/lib/env";

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--bg-main)] text-[var(--text-main)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(38,208,255,0.15),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(19,241,201,0.12),transparent_42%)]" />
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl items-center justify-center px-6 py-12">
        <div className="grid w-full gap-8 rounded-[28px] border border-white/10 bg-[rgba(13,21,38,0.8)] p-8 shadow-[var(--shadow-soft)] backdrop-blur-xl md:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <p className="inline-flex rounded-full border border-cyan-300/40 bg-cyan-300/10 px-3 py-1 text-xs uppercase tracking-[0.18em] text-cyan-100">
              {env.appName}
            </p>
            <h1 className="text-4xl font-semibold leading-tight">{title}</h1>
            <p className="max-w-md text-sm text-[var(--text-muted)]">
              {subtitle}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)]/80 p-6">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
