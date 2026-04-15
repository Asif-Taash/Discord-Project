"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { env, toWebSocketUrl } from "@/lib/env";

export interface VoiceChannelMember {
  id: string;
  username: string;
  avatarUrl?: string | null;
  isMuted: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
}

interface VoiceSignalPayload {
  event:
    | "room_join"
    | "room_leave"
    | "voice_presence"
    | "room_state"
    | "toggle_mic"
    | "toggle_camera"
    | "screen_share_start"
    | "screen_share_stop"
    | "join"
    | "leave";
  user_id: string;
  username?: string;
  is_muted?: boolean;
  is_video_enabled?: boolean;
  is_screen_sharing?: boolean;
  members?: Array<{
    user_id: string;
    username?: string;
    is_muted?: boolean;
    is_video_enabled?: boolean;
    is_screen_sharing?: boolean;
  }>;
}

function normalizeEvent(event: string | undefined): string {
  return String(event || "")
    .toLowerCase()
    .replace(/_/g, "-");
}

export function useVoiceChannel(
  channelId: string | null,
  userId: string | null,
  username: string | null,
  avatarByUserId: Record<string, string | null | undefined> = {},
  isJoined = false,
  voiceState: {
    isMuted: boolean;
    isVideoEnabled: boolean;
    isScreenSharing: boolean;
  } = {
    isMuted: false,
    isVideoEnabled: false,
    isScreenSharing: false,
  },
) {
  const [members, setMembers] = useState<VoiceChannelMember[]>([]);
  const socketRef = useRef<WebSocket | null>(null);
  const avatarByUserIdRef = useRef(avatarByUserId);
  const voiceStateRef = useRef(voiceState);
  const joinedRef = useRef(isJoined);
  const previousJoinedRef = useRef(isJoined);

  useEffect(() => {
    avatarByUserIdRef.current = avatarByUserId;
  }, [avatarByUserId]);

  useEffect(() => {
    voiceStateRef.current = voiceState;
  }, [voiceState]);

  useEffect(() => {
    joinedRef.current = isJoined;
  }, [isJoined]);

  const sendRoomJoin = useCallback(() => {
    if (
      socketRef.current &&
      socketRef.current.readyState === WebSocket.OPEN &&
      userId
    ) {
      const currentVoiceState = voiceStateRef.current;
      socketRef.current.send(
        JSON.stringify({
          event: "room_join",
          user_id: userId,
          username: username ?? "",
          is_muted: currentVoiceState.isMuted,
          is_video_enabled: currentVoiceState.isVideoEnabled,
          is_screen_sharing: currentVoiceState.isScreenSharing,
        } satisfies VoiceSignalPayload),
      );
    }
  }, [userId, username]);

  const sendRoomLeave = useCallback(() => {
    if (
      socketRef.current &&
      socketRef.current.readyState === WebSocket.OPEN &&
      userId
    ) {
      socketRef.current.send(
        JSON.stringify({
          event: "room_leave",
          user_id: userId,
          username: username ?? "",
        }),
      );
    }
  }, [userId, username]);

  const connect = useCallback(() => {
    if (!channelId || !userId) return;

    try {
      const socket = new WebSocket(
        `${toWebSocketUrl(env.wsUrl)}/ws/voice/${channelId}`,
      );

      socket.onopen = () => {
        if (joinedRef.current) {
          sendRoomJoin();
        }
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as VoiceSignalPayload;
          const kind = normalizeEvent(data.event);

          if (kind === "room-state") {
            const snapshot = (data.members || []).map((member) => ({
              id: member.user_id,
              username: member.username || "Unknown",
              avatarUrl: avatarByUserIdRef.current[member.user_id] ?? null,
              isMuted: member.is_muted ?? true,
              isVideoEnabled: member.is_video_enabled ?? false,
              isScreenSharing: member.is_screen_sharing ?? false,
            }));

            // Room state is the authoritative source; replace stale members.
            setMembers(snapshot);
            return;
          }

          if (kind === "room-join") {
            setMembers((prev) => {
              const exists = prev.find((m) => m.id === data.user_id);
              if (exists) {
                return prev.map((m) =>
                  m.id === data.user_id
                    ? {
                        ...m,
                        username: data.username || m.username,
                        avatarUrl:
                          avatarByUserIdRef.current[data.user_id] ??
                          m.avatarUrl ??
                          null,
                        isMuted: data.is_muted ?? m.isMuted,
                        isVideoEnabled:
                          data.is_video_enabled ?? m.isVideoEnabled,
                        isScreenSharing:
                          data.is_screen_sharing ?? m.isScreenSharing,
                      }
                    : m,
                );
              }
              return [
                ...prev,
                {
                  id: data.user_id,
                  username: data.username || "Unknown",
                  avatarUrl: avatarByUserIdRef.current[data.user_id] ?? null,
                  isMuted: data.is_muted ?? true,
                  isVideoEnabled: data.is_video_enabled ?? false,
                  isScreenSharing: data.is_screen_sharing ?? false,
                },
              ];
            });
            return;
          }

          if (kind === "room-leave") {
            setMembers((prev) => prev.filter((m) => m.id !== data.user_id));
            return;
          }

          if (
            kind === "voice-presence" ||
            kind === "toggle-mic" ||
            kind === "toggle-camera" ||
            kind === "screen-share-start" ||
            kind === "screen-share-stop"
          ) {
            setMembers((prev) => {
              const existing = prev.find((m) => m.id === data.user_id);

              if (!existing) {
                return [
                  ...prev,
                  {
                    id: data.user_id,
                    username: data.username || "Unknown",
                    avatarUrl: avatarByUserIdRef.current[data.user_id] ?? null,
                    isMuted: data.is_muted ?? true,
                    isVideoEnabled: data.is_video_enabled ?? false,
                    isScreenSharing: data.is_screen_sharing ?? false,
                  },
                ];
              }

              return prev.map((m) =>
                m.id === data.user_id
                  ? {
                      ...m,
                      isMuted: data.is_muted ?? m.isMuted,
                      isVideoEnabled: data.is_video_enabled ?? m.isVideoEnabled,
                      isScreenSharing:
                        data.is_screen_sharing ?? m.isScreenSharing,
                    }
                  : m,
              );
            });
          }
        } catch (error) {
          console.error("Error parsing voice channel message:", error);
        }
      };

      socket.onerror = () => {
        // Intentionally silent: close/reconnect handles lifecycle.
      };

      socketRef.current = socket;
    } catch (error) {
      console.error("Error connecting to voice channel:", error);
    }
  }, [channelId, sendRoomJoin, userId]);

  useEffect(() => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      previousJoinedRef.current = isJoined;
      return;
    }

    if (isJoined && !previousJoinedRef.current) {
      if (userId) {
        const currentVoiceState = voiceStateRef.current;
        setMembers((prev) => {
          const exists = prev.find((member) => member.id === userId);
          const selfMember: VoiceChannelMember = {
            id: userId,
            username: username ?? "You",
            avatarUrl: avatarByUserIdRef.current[userId] ?? null,
            isMuted: currentVoiceState.isMuted,
            isVideoEnabled: currentVoiceState.isVideoEnabled,
            isScreenSharing: currentVoiceState.isScreenSharing,
          };

          if (exists) {
            return prev.map((member) =>
              member.id === userId ? { ...member, ...selfMember } : member,
            );
          }

          return [...prev, selfMember];
        });
      }
      sendRoomJoin();
    }

    if (!isJoined && previousJoinedRef.current) {
      if (userId) {
        setMembers((prev) => prev.filter((member) => member.id !== userId));
      }
      sendRoomLeave();
    }

    previousJoinedRef.current = isJoined;
  }, [isJoined, sendRoomJoin, sendRoomLeave, userId, username]);

  const membersWithAvatars = useMemo(
    () =>
      members.map((member) => ({
        ...member,
        avatarUrl: avatarByUserId[member.id] ?? member.avatarUrl ?? null,
      })),
    [avatarByUserId, members],
  );

  useEffect(() => {
    if (!channelId) {
      return;
    }

    connect();

    return () => {
      const socket = socketRef.current;
      if (socket) {
        if (socket.readyState === WebSocket.OPEN && userId) {
          socket.send(
            JSON.stringify({
              event: "room_leave",
              user_id: userId,
              username: username ?? "",
            }),
          );
        }
        socket.close();
        socketRef.current = null;
      }
    };
  }, [connect, channelId, userId, username]);

  const updateStatus = useCallback(
    (status: {
      isMuted?: boolean;
      isVideoEnabled?: boolean;
      isScreenSharing?: boolean;
    }) => {
      if (!joinedRef.current) {
        return;
      }

      if (
        socketRef.current &&
        socketRef.current.readyState === WebSocket.OPEN
      ) {
        socketRef.current.send(
          JSON.stringify({
            event: "voice_presence",
            user_id: userId,
            username: username ?? "",
            is_muted: status.isMuted,
            is_video_enabled: status.isVideoEnabled,
            is_screen_sharing: status.isScreenSharing,
          }),
        );
      }
    },
    [userId, username],
  );

  return { members: membersWithAvatars, updateStatus };
}
