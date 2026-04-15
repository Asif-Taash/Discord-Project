"use client";

import {
  Mic,
  MicOff,
  MonitorUp,
  PhoneCall,
  Video,
  VideoOff,
} from "lucide-react";

import { useAppStore } from "@/store/app-store";

export function VoicePanel() {
  const micEnabled = useAppStore((s) => s.micEnabled);
  const cameraEnabled = useAppStore((s) => s.cameraEnabled);
  const toggleMic = useAppStore((s) => s.toggleMic);
  const toggleCamera = useAppStore((s) => s.toggleCamera);

  // Dummy participant data for demonstration
  const participants = [
    { id: 1, name: "Sen (Katıldın)", self: true },
    { id: 2, name: "Kullanıcı 2", self: false },
    { id: 3, name: "Kullanıcı 3", self: false },
  ];

  // Only show other participants if user has joined (simulate with self in participants)
  const joined = participants.some((p) => p.self);
  const visibleParticipants = joined
    ? participants.filter((p) => p.self || !p.self)
    : [];

  return (
    <div className="m-3 rounded-2xl border border-white/10 bg-[var(--bg-soft)] p-3">
      <p className="text-xs uppercase tracking-[0.15em] text-[var(--text-muted)]">
        Voice room
      </p>
      <div className="mt-2 flex items-center justify-between">
        <button className="rounded-xl bg-emerald-300 px-3 py-2 text-xs font-semibold text-slate-900 transition hover:brightness-110">
          <PhoneCall size={14} className="mr-1 inline" /> Join
        </button>
        <div className="flex gap-2">
          <button
            onClick={toggleMic}
            className="rounded-lg bg-white/8 p-2 transition hover:bg-white/15"
            aria-label="Toggle microphone"
          >
            {micEnabled ? <Mic size={16} /> : <MicOff size={16} />}
          </button>
          <button
            onClick={toggleCamera}
            className="rounded-lg bg-white/8 p-2 transition hover:bg-white/15"
            aria-label="Toggle camera"
          >
            {cameraEnabled ? <Video size={16} /> : <VideoOff size={16} />}
          </button>
          <button
            className="rounded-lg bg-white/8 p-2 transition hover:bg-white/15"
            aria-label="Share screen"
          >
            <MonitorUp size={16} />
          </button>
        </div>
      </div>
      {/* Participant list, only visible if joined */}
      {joined && (
        <div className="mt-4">
          <p className="text-xs text-[var(--text-muted)] mb-1">Katılımcılar:</p>
          <ul className="text-sm">
            {visibleParticipants.map((p) => (
              <li
                key={p.id}
                className={p.self ? "font-bold text-emerald-400" : ""}
              >
                {p.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
