import { create } from "zustand";

import type { AppUser, Message, Server, UserStatus } from "@/types/domain";

interface SearchState {
  isOpen: boolean;
  query: string;
}

interface ActiveVoiceSession {
  channelId: string;
  channelName?: string | null;
  serverId?: string | null;
  serverName?: string | null;
}

interface FloatingPosition {
  x: number;
  y: number;
}

interface AppState {
  authUser: AppUser | null;
  activeServerId: string | null;
  activeChannelId: string | null;
  servers: Server[];
  messages: Message[];
  onlineUsers: Record<string, UserStatus>;
  typingUsers: string[];
  voiceUsers: string[];
  cameraEnabled: boolean;
  micEnabled: boolean;
  search: SearchState;
  joinedVoiceChannelId: string | null;
  activeVoiceSession: ActiveVoiceSession | null;
  isActiveVoiceBarCollapsed: boolean;
  activeVoiceBarPosition: FloatingPosition | null;
  setAuthUser: (user: AppUser | null) => void;
  setActiveServer: (id: string) => void;
  setActiveChannel: (id: string) => void;
  setServers: (servers: Server[]) => void;
  addMessage: (message: Message) => void;
  setMessages: (messages: Message[]) => void;
  setOnlineStatus: (userId: string, status: UserStatus) => void;
  startTyping: (userId: string) => void;
  stopTyping: (userId: string) => void;
  joinVoice: (userId: string, channelId: string) => void;
  leaveVoice: (userId: string) => void;
  setJoinedVoiceChannelId: (
    channelId: string | null,
    metadata?: Omit<ActiveVoiceSession, "channelId">,
  ) => void;
  toggleCamera: () => void;
  toggleMic: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  setSearchQuery: (value: string) => void;
  setActiveVoiceBarCollapsed: (value: boolean) => void;
  toggleActiveVoiceBarCollapsed: () => void;
  setActiveVoiceBarPosition: (position: FloatingPosition | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  authUser: null,
  activeServerId: null,
  activeChannelId: null,
  servers: [],
  messages: [],
  onlineUsers: {},
  typingUsers: [],
  voiceUsers: [],
  cameraEnabled: false,
  micEnabled: true,
  search: { isOpen: false, query: "" },
  setAuthUser: (authUser) => set({ authUser }),
  setActiveServer: (activeServerId) => set({ activeServerId }),
  setActiveChannel: (activeChannelId) => set({ activeChannelId }),
  setServers: (servers) => set({ servers }),
  addMessage: (message) =>
    set((state) => {
      if (state.messages.some((item) => item.id === message.id)) {
        return state;
      }
      return { messages: [...state.messages, message] };
    }),
  setMessages: (messages) => set({ messages }),
  setOnlineStatus: (userId, status) =>
    set((state) => ({
      onlineUsers: { ...state.onlineUsers, [userId]: status },
    })),
  startTyping: (userId) =>
    set((state) => ({
      typingUsers: state.typingUsers.includes(userId)
        ? state.typingUsers
        : [...state.typingUsers, userId],
    })),
  stopTyping: (userId) =>
    set((state) => ({
      typingUsers: state.typingUsers.filter((id) => id !== userId),
    })),
  joinedVoiceChannelId: null,
  activeVoiceSession: null,
  isActiveVoiceBarCollapsed: false,
  activeVoiceBarPosition: null,
  setJoinedVoiceChannelId: (channelId, metadata) =>
    set((state) => {
      return {
        joinedVoiceChannelId: channelId,
        activeVoiceSession: channelId
          ? {
              channelId,
              channelName:
                metadata?.channelName ?? state.activeVoiceSession?.channelName,
              serverId:
                metadata?.serverId ?? state.activeVoiceSession?.serverId,
              serverName:
                metadata?.serverName ?? state.activeVoiceSession?.serverName,
            }
          : null,
      };
    }),
  joinVoice: (userId, channelId) => {
    set((state) => {
      const nextVoiceUsers = state.voiceUsers.includes(userId)
        ? state.voiceUsers
        : [...state.voiceUsers, userId];
      return {
        voiceUsers: nextVoiceUsers,
        joinedVoiceChannelId: channelId,
        activeVoiceSession: {
          channelId,
          channelName: state.activeVoiceSession?.channelName,
          serverId: state.activeVoiceSession?.serverId,
          serverName: state.activeVoiceSession?.serverName,
        },
      };
    });
  },
  leaveVoice: (userId) => {
    set((state) => {
      const nextVoiceUsers = state.voiceUsers.filter((id) => id !== userId);
      return {
        voiceUsers: nextVoiceUsers,
        joinedVoiceChannelId: null,
        activeVoiceSession: null,
      };
    });
  },
  toggleCamera: () => set((state) => ({ cameraEnabled: !state.cameraEnabled })),
  toggleMic: () => set((state) => ({ micEnabled: !state.micEnabled })),
  openSearch: () =>
    set((state) => ({ search: { ...state.search, isOpen: true } })),
  closeSearch: () =>
    set((state) => ({ search: { ...state.search, isOpen: false } })),
  setSearchQuery: (query) =>
    set((state) => ({ search: { ...state.search, query } })),
  setActiveVoiceBarCollapsed: (isActiveVoiceBarCollapsed) =>
    set({ isActiveVoiceBarCollapsed }),
  toggleActiveVoiceBarCollapsed: () =>
    set((state) => ({
      isActiveVoiceBarCollapsed: !state.isActiveVoiceBarCollapsed,
    })),
  setActiveVoiceBarPosition: (activeVoiceBarPosition) =>
    set({ activeVoiceBarPosition }),
}));
