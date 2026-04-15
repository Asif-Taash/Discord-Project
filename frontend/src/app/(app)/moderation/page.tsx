export default function ModerationPage() {
  return (
    <section className="min-h-screen bg-[var(--bg-main)] p-8 text-[var(--text-main)]">
      <div className="mx-auto max-w-4xl rounded-3xl border border-white/10 bg-[var(--bg-elevated)]/80 p-6">
        <h1 className="text-2xl font-semibold">Moderation Panel</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Review reports, bans, and muted users.
        </p>
      </div>
    </section>
  );
}
