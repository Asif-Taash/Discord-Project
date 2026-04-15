"use client";

import { useWebRTC } from "@/hooks/use-webrtc";

export function ParticipantGrid() {
  const { participants, localStream, speakingIds } = useWebRTC();

  return (
    <section className="grid grid-cols-2 gap-3 p-3 lg:grid-cols-3">
      <article className="aspect-video rounded-2xl border border-white/10 bg-[var(--bg-soft)] p-2">
        <div className="text-xs text-[var(--text-muted)]">
          You {localStream ? "(live)" : "(preview off)"}
        </div>
        <div className="mt-2 h-[calc(100%-28px)] rounded-xl bg-[var(--bg-main)]" />
      </article>
      {participants.map((participant) => (
        <article
          key={participant.id}
          className="aspect-video rounded-2xl border border-white/10 bg-[var(--bg-soft)] p-2"
        >
          <div className="text-xs text-[var(--text-muted)]">
            Participant{" "}
            {speakingIds.includes(participant.id) ? "- speaking" : ""}
          </div>
          <div className="mt-2 h-[calc(100%-28px)] rounded-xl bg-[var(--bg-main)]" />
        </article>
      ))}
    </section>
  );
}
