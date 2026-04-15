"use client";

import { useMemo } from "react";

import { useAppStore } from "@/store/app-store";
import { useVoiceSession } from "./VoiceProvider";

export function VoiceAudioRenderer() {
  const joinedVoiceChannelId = useAppStore((s) => s.joinedVoiceChannelId);
  const { currentUser, members, participants } = useVoiceSession();

  const mutedMemberIds = useMemo(
    () =>
      new Set(
        members
          .filter((member) => member.isMuted)
          .map((member) => String(member.id)),
      ),
    [members],
  );

  const currentUserId = String(currentUser?.id ?? "");
  const remoteAudioStreams = useMemo(() => {
    if (!joinedVoiceChannelId) {
      return [];
    }

    return participants.flatMap((participant) => {
      const participantId = String(participant.id);
      if (participantId === currentUserId || mutedMemberIds.has(participantId)) {
        return [];
      }

      const hasLiveAudio = participant.stream
        .getAudioTracks()
        .some((track) => track.readyState === "live" && track.enabled);

      if (!hasLiveAudio) {
        return [];
      }

      return [{ id: participantId, stream: participant.stream }];
    });
  }, [currentUserId, joinedVoiceChannelId, mutedMemberIds, participants]);

  return (
    <div className="hidden" aria-hidden="true">
      {remoteAudioStreams.map((item) => (
        <audio
          key={item.id}
          autoPlay
          playsInline
          ref={(node) => {
            if (node && item.stream && node.srcObject !== item.stream) {
              node.srcObject = item.stream;
              void node.play().catch(() => {});
            }
          }}
        />
      ))}
    </div>
  );
}
