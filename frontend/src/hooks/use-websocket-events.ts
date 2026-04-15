"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/store/app-store";

import { env, toWebSocketUrl } from "@/lib/env";

interface SocketEvent {
  type:
    | "message:new"
    | "typing:start"
    | "typing:stop"
    | "presence:update"
    | "voice:join"
    | "voice:leave";
  payload: Record<string, unknown>;
}

export function useWebSocketEvents(path: string) {
  const socketRef = useRef<WebSocket | null>(null);
  const addMessage = useAppStore((s) => s.addMessage);
  const startTyping = useAppStore((s) => s.startTyping);
  const stopTyping = useAppStore((s) => s.stopTyping);
  const setOnlineStatus = useAppStore((s) => s.setOnlineStatus);
  const joinVoice = useAppStore((s) => s.joinVoice);
  const leaveVoice = useAppStore((s) => s.leaveVoice);
  const setJoinedVoiceChannelId = useAppStore((s) => s.setJoinedVoiceChannelId);

  useEffect(() => {
    const ws = new WebSocket(`${toWebSocketUrl(env.wsUrl)}${path}`);
    socketRef.current = ws;

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data) as SocketEvent;
      if (data.type === "message:new") {
        addMessage(data.payload as never);
      }
      if (data.type === "typing:start") {
        startTyping(String(data.payload.userId));
      }
      if (data.type === "typing:stop") {
        stopTyping(String(data.payload.userId));
      }
      if (data.type === "presence:update") {
        setOnlineStatus(
          String(data.payload.userId),
          String(data.payload.status) as never,
        );
      }
      if (data.type === "voice:join") {
        joinVoice(String(data.payload.userId), String(data.payload.channelId));
        setJoinedVoiceChannelId(String(data.payload.channelId));
      }
      if (data.type === "voice:leave") {
        leaveVoice(String(data.payload.userId));
        setJoinedVoiceChannelId(null);
      }
    };

    return () => {
      ws.close();
      socketRef.current = null;
    };
  }, [
    path,
    addMessage,
    joinVoice,
    leaveVoice,
    setOnlineStatus,
    startTyping,
    stopTyping,
  ]);

  const send = (event: SocketEvent) => {
    socketRef.current?.send(JSON.stringify(event));
  };

  return { send };
}
