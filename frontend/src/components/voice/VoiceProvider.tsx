"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { getCurrentUser, type CurrentUser } from "@/features/auth/auth-api";
import {
  useVoiceChannel,
  type VoiceChannelMember,
} from "@/hooks/use-voice-channel";
import { useWebRTC, type ParticipantStream } from "@/hooks/use-webrtc";
import { useAppStore } from "@/store/app-store";

interface VoiceSessionContextValue {
  currentUser: CurrentUser | null;
  localStream: MediaStream | null;
  participants: ParticipantStream[];
  members: VoiceChannelMember[];
  isMuted: boolean;
  isVideoOn: boolean;
  isCameraBusy: boolean;
  isScreenSharing: boolean;
  prepareLocalAudio: (enabled?: boolean) => Promise<MediaStream | null>;
  setIsMuted: (value: boolean) => void;
  setIsVideoOn: (value: boolean) => void;
  setIsCameraBusy: (value: boolean) => void;
  toggleRtcMic: (enabled: boolean) => void;
  toggleRtcCamera: (enabled: boolean) => Promise<boolean>;
  toggleScreenShare: () => Promise<boolean>;
  updateStatus: (status: {
    isMuted?: boolean;
    isVideoEnabled?: boolean;
    isScreenSharing?: boolean;
  }) => void;
  leaveVoiceSession: () => void;
}

const VoiceSessionContext = createContext<VoiceSessionContextValue | null>(null);

export function VoiceProvider({ children }: { children: ReactNode }) {
  const joinedVoiceChannelId = useAppStore((s) => s.joinedVoiceChannelId);
  const setJoinedVoiceChannelId = useAppStore((s) => s.setJoinedVoiceChannelId);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isCameraBusy, setIsCameraBusy] = useState(false);

  useEffect(() => {
    let disposed = false;

    const loadCurrentUser = async () => {
      try {
        const user = await getCurrentUser();
        if (!disposed) {
          setCurrentUser(user);
        }
      } catch {
        if (!disposed) {
          setCurrentUser(null);
        }
      }
    };

    void loadCurrentUser();

    return () => {
      disposed = true;
    };
  }, []);

  const {
    localStream,
    participants,
    isScreenSharing,
    prepareLocalAudio,
    toggleMic: toggleRtcMic,
    toggleCamera: toggleRtcCamera,
    toggleScreenShare,
  } = useWebRTC({
    channelId: joinedVoiceChannelId,
    userId: currentUser?.id ?? null,
    username: currentUser?.username ?? null,
    joined: Boolean(joinedVoiceChannelId),
    micEnabled: !isMuted,
    cameraEnabled: isVideoOn,
    screenSharingEnabled: false,
  });

  const { members, updateStatus } = useVoiceChannel(
    joinedVoiceChannelId,
    currentUser?.id ?? null,
    currentUser?.username ?? null,
    {},
    Boolean(joinedVoiceChannelId),
    {
      isMuted,
      isVideoEnabled: isVideoOn,
      isScreenSharing,
    },
  );

  const leaveVoiceSession = useCallback(() => {
    setJoinedVoiceChannelId(null);
  }, [setJoinedVoiceChannelId]);

  const value = useMemo<VoiceSessionContextValue>(
    () => ({
      currentUser,
      localStream,
      participants,
      members,
      isMuted,
      isVideoOn,
      isCameraBusy,
      isScreenSharing,
      prepareLocalAudio,
      setIsMuted,
      setIsVideoOn,
      setIsCameraBusy,
      toggleRtcMic,
      toggleRtcCamera,
      toggleScreenShare,
      updateStatus,
      leaveVoiceSession,
    }),
    [
      currentUser,
      isCameraBusy,
      isMuted,
      isScreenSharing,
      isVideoOn,
      leaveVoiceSession,
      localStream,
      members,
      participants,
      prepareLocalAudio,
      toggleRtcCamera,
      toggleRtcMic,
      toggleScreenShare,
      updateStatus,
    ],
  );

  return (
    <VoiceSessionContext.Provider value={value}>
      {children}
    </VoiceSessionContext.Provider>
  );
}

export function useVoiceSession() {
  const context = useContext(VoiceSessionContext);
  if (!context) {
    throw new Error("useVoiceSession must be used inside VoiceProvider");
  }
  return context;
}
