"use client";
// Basit mobil tespiti (user agent)
function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Mobi|Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Mobile/i.test(
    navigator.userAgent,
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Hash,
  Loader2,
  LogOut,
  MoreVertical,
  Users,
  Volume2,
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Share2,
} from "lucide-react";

import { getCurrentUser } from "@/features/auth/auth-api";
import type { CurrentUser } from "@/features/auth/auth-api";
import { listChannelMessages } from "@/features/chat/chat-api";
import {
  MAX_CATEGORIES_PER_SERVER,
  MAX_CHANNELS_PER_SERVER,
  createCategory,
  createChannel,
  deleteChannel,
  deleteServer,
  getServer,
  getServerMembers,
  leaveServer,
  listServers,
  listCategories,
  listChannels,
  ServerDetailDto,
  updateChannel,
  updateServer,
} from "@/features/server/server-api";
import { MessageInput } from "@/components/chat/message-input";
import { MessageList } from "@/components/chat/message-list";
import { MemberList } from "@/components/layout/member-list";
import InviteModal from "@/components/server/invite-modal";
import { ServerModal } from "@/components/server/server-modal";
import { ServerSettingsMenu } from "@/components/server/server-settings-modal";
import { ServerSidebar } from "@/components/server/server-sidebar";
import { useVoiceSession } from "@/components/voice/VoiceProvider";

import {
  getUserAvatarStyle,
  getUserInitials,
  resolveAvatarUrl,
} from "@/lib/avatar";
import { env, toWebSocketUrl } from "@/lib/env";
import { onProfileUpdated } from "@/lib/profile-events";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/app-store";

interface CategoryItem {
  id: string;
  name: string;
  position: number;
}

interface ChannelItem {
  id: string;
  categoryId: string | null;
  name: string;
  isVoice: boolean;
  position: number;
}

const orderChannelsByType = (items: ChannelItem[]) =>
  items
    .slice()
    .sort(
      (left, right) =>
        Number(left.isVoice) - Number(right.isVoice) ||
        left.position - right.position,
    );

type ServerRole = "owner" | "admin" | "member";

interface ServerEventPayload {
  type?: string;
  payload?: {
    server_id?: string;
    user_id?: string;
    member_role?: ServerRole;
    user?: {
      id?: string;
      username?: string;
      avatar_url?: string | null;
    };
    server?: {
      id: string;
      name: string;
      description: string | null;
      owner_id: string;
      is_public: boolean;
      created_at: string;
    };
    category_id?: string;
    channel_id?: string;
    category?: {
      id: string;
      name: string;
      position: number;
    };
    channel?: {
      id: string;
      category_id: string | null;
      name: string;
      is_voice: boolean;
      position: number;
    };
  };
}

interface VoiceChannelPresenceMember {
  id: string;
  username: string;
  avatarUrl?: string | null;
  isMuted: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
}

function normalizeVoiceEvent(event: string | undefined): string {
  return String(event || "")
    .toLowerCase()
    .replace(/_/g, "-");
}

export default function ServerPage() {
  // Davet modalı için state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const params = useParams();
  const router = useRouter();
  const serverId = params.id as string;

  const setActiveServer = useAppStore((state) => state.setActiveServer);
  const setActiveChannel = useAppStore((state) => state.setActiveChannel);
  const activeChannelId = useAppStore((state) => state.activeChannelId);
  const addMessage = useAppStore((state) => state.addMessage);
  const setMessages = useAppStore((state) => state.setMessages);
  const servers = useAppStore((state) => state.servers);
  const setServers = useAppStore((state) => state.setServers);
  const [server, setServer] = useState<ServerDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<ServerRole>("member");
  const [memberRolesByUserId, setMemberRolesByUserId] = useState<
    Record<string, ServerRole>
  >({});
  const [memberAvatarUrlsByUserId, setMemberAvatarUrlsByUserId] = useState<
    Record<string, string | null>
  >({});
  const [isServerMenuOpen, setIsServerMenuOpen] = useState(false);
  const [isServerSettingsOpen, setIsServerSettingsOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isChannelModalOpen, setIsChannelModalOpen] = useState(false);
  const [isChannelEditModalOpen, setIsChannelEditModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isMobileChannelsOpen, setIsMobileChannelsOpen] = useState(false);
  const [isMobileMembersOpen, setIsMobileMembersOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [channelEditError, setChannelEditError] = useState<string | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [isSavingServerSettings, setIsSavingServerSettings] = useState(false);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);
  const [isUpdatingChannel, setIsUpdatingChannel] = useState(false);
  const [isDeletingChannel, setIsDeletingChannel] = useState(false);
  const [openChannelActionId, setOpenChannelActionId] = useState<string | null>(
    null,
  );
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editingChannelName, setEditingChannelName] = useState("");
  const [editingChannelCategoryId, setEditingChannelCategoryId] = useState("");
  const [serverNameInput, setServerNameInput] = useState("");
  const [serverIsPublicInput, setServerIsPublicInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelType, setNewChannelType] = useState<"text" | "voice">(
    "text",
  );
  const [newChannelCategoryId, setNewChannelCategoryId] = useState("");
  const [isChannelTypeListOpen, setIsChannelTypeListOpen] = useState(false);
  const [isChannelCategoryListOpen, setIsChannelCategoryListOpen] =
    useState(false);
  const [isEditChannelCategoryListOpen, setIsEditChannelCategoryListOpen] =
    useState(false);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const joinedVoiceChannelId = useAppStore((s) => s.joinedVoiceChannelId);
  const setJoinedVoiceChannelId = useAppStore((s) => s.setJoinedVoiceChannelId);
  const [voiceJoinError, setVoiceJoinError] = useState<string | null>(null);
  const [expandedVoiceChannelIds, setExpandedVoiceChannelIds] = useState<
    string[]
  >([]);
  const [expandedVoiceMembersByChannel, setExpandedVoiceMembersByChannel] =
    useState<Record<string, VoiceChannelPresenceMember[]>>({});
  const [hydratedVoiceChannelIds, setHydratedVoiceChannelIds] = useState<
    string[]
  >([]);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const channelTypeListRef = useRef<HTMLDivElement | null>(null);
  const channelCategoryListRef = useRef<HTMLDivElement | null>(null);
  const editChannelCategoryListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const [
          serverData,
          userData,
          categoryItems,
          channelItems,
          memberServers,
        ] = await Promise.all([
          getServer(serverId),
          getCurrentUser(),
          listCategories(serverId),
          listChannels(serverId),
          listServers(),
        ]);

        const members = await getServerMembers(serverId);
        const membership = members.find(
          (member) => member.user_id === userData.id,
        );

        setServer(serverData);
        setServerNameInput(serverData.name);
        setServerIsPublicInput(serverData.is_public);
        setCurrentUser(userData);
        setCurrentUserRole(membership?.member_role ?? "member");
        setMemberRolesByUserId(
          members.reduce<Record<string, ServerRole>>((acc, member) => {
            acc[member.user_id] = member.member_role;
            return acc;
          }, {}),
        );
        setMemberAvatarUrlsByUserId(
          members.reduce<Record<string, string | null>>((acc, member) => {
            acc[member.user_id] = member.avatar_url || null;
            return acc;
          }, {}),
        );
        setServers(
          memberServers.map((item) => ({
            id: item.id,
            name: item.name,
            ownerId: item.owner_id,
          })),
        );
        setActiveServer(serverId);
        setCategories(
          Array.from(
            new Map(
              categoryItems.map((item) => [
                item.id,
                {
                  id: item.id,
                  name: item.name,
                  position: item.position,
                },
              ]),
            ).values(),
          ).sort((left, right) => left.position - right.position),
        );
        setChannels(
          Array.from(
            new Map(
              channelItems.map((item) => [
                item.id,
                {
                  id: item.id,
                  categoryId: item.category_id,
                  name: item.name,
                  isVoice: item.is_voice,
                  position: item.position,
                },
              ]),
            ).values(),
          ).sort((left, right) => left.position - right.position),
        );
        setActiveChannel(channelItems[0]?.id ?? "general");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sunucu yüklenemedi");
      } finally {
        setIsLoading(false);
      }
    };

    void loadData();
  }, [serverId, setActiveChannel, setActiveServer]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        !menuRef.current.contains(event.target)
      ) {
        setIsServerMenuOpen(false);
      }

      if (
        channelTypeListRef.current &&
        event.target instanceof Node &&
        !channelTypeListRef.current.contains(event.target)
      ) {
        setIsChannelTypeListOpen(false);
      }

      if (
        channelCategoryListRef.current &&
        event.target instanceof Node &&
        !channelCategoryListRef.current.contains(event.target)
      ) {
        setIsChannelCategoryListOpen(false);
      }

      if (
        editChannelCategoryListRef.current &&
        event.target instanceof Node &&
        !editChannelCategoryListRef.current.contains(event.target)
      ) {
        setIsEditChannelCategoryListOpen(false);
      }

      if (
        event.target instanceof Element &&
        !event.target.closest("[data-channel-actions='true']")
      ) {
        setOpenChannelActionId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsServerMenuOpen(false);
        setIsChannelTypeListOpen(false);
        setIsChannelCategoryListOpen(false);
        setIsEditChannelCategoryListOpen(false);
        setIsMobileChannelsOpen(false);
        setIsMobileMembersOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    return onProfileUpdated((detail) => {
      setCurrentUser((previous) => {
        if (!previous || previous.id !== detail.id) {
          return previous;
        }

        return {
          ...previous,
          username: detail.username,
          avatar_url: detail.avatar_url,
          banner_url: detail.banner_url,
          accent_color: detail.accent_color,
        };
      });

      setMessages(
        useAppStore.getState().messages.map((message) =>
          message.author.id === detail.id
            ? {
                ...message,
                author: {
                  ...message.author,
                  username: detail.username,
                  avatarUrl: detail.avatar_url || undefined,
                },
              }
            : message,
        ),
      );
    });
  }, [setMessages]);

  useEffect(() => {
    const socket = new WebSocket(
      `${toWebSocketUrl(env.wsUrl)}/ws/servers/${serverId}/events`,
    );

    socket.onmessage = (event) => {
      let payload: ServerEventPayload | null = null;

      try {
        payload = JSON.parse(event.data) as ServerEventPayload;
      } catch {
        return;
      }

      if (
        payload?.type === "server:deleted" &&
        payload?.payload?.server_id === serverId
      ) {
        setActiveChannel("general");
        setActiveServer("");
        router.replace("/dashboard");
        return;
      }

      if (payload?.type === "server:updated" && payload?.payload?.server) {
        const updatedServer = payload.payload.server;

        setServer((previous) => {
          if (!previous || previous.id !== updatedServer.id) {
            return previous;
          }

          return {
            ...previous,
            name: updatedServer.name,
            description: updatedServer.description,
            is_public: updatedServer.is_public,
          };
        });

        setServerNameInput(updatedServer.name);
        setServerIsPublicInput(updatedServer.is_public);
        setServers(
          useAppStore.getState().servers.map((item) =>
            item.id === updatedServer.id
              ? {
                  ...item,
                  name: updatedServer.name,
                  is_public: updatedServer.is_public,
                }
              : item,
          ),
        );
        return;
      }

      if (payload?.type === "category:created" && payload?.payload?.category) {
        const createdCategory = payload.payload.category;
        setCategories((previous) => {
          const exists = previous.some(
            (item) => item.id === createdCategory.id,
          );
          if (exists) return previous;

          return [...previous, createdCategory].sort(
            (left, right) => left.position - right.position,
          );
        });
        return;
      }

      if (
        payload?.type === "category:deleted" &&
        payload?.payload?.category_id
      ) {
        const deletedCategoryId = payload.payload.category_id;

        setCategories((previous) =>
          previous.filter((item) => item.id !== deletedCategoryId),
        );
        setChannels((previous) =>
          previous.map((channel) =>
            channel.categoryId === deletedCategoryId
              ? { ...channel, categoryId: null }
              : channel,
          ),
        );
        return;
      }

      if (payload?.type === "channel:created" && payload?.payload?.channel) {
        const createdChannel = payload.payload.channel;

        setChannels((previous) => {
          const exists = previous.some((item) => item.id === createdChannel.id);
          if (exists) return previous;

          return [
            ...previous,
            {
              id: createdChannel.id,
              categoryId: createdChannel.category_id,
              name: createdChannel.name,
              isVoice: createdChannel.is_voice,
              position: createdChannel.position,
            },
          ].sort((left, right) => left.position - right.position);
        });
        return;
      }

      if (payload?.type === "channel:updated" && payload?.payload?.channel) {
        const updatedChannel = payload.payload.channel;

        setChannels((previous) => {
          const exists = previous.some((item) => item.id === updatedChannel.id);

          if (!exists) {
            return [
              ...previous,
              {
                id: updatedChannel.id,
                categoryId: updatedChannel.category_id,
                name: updatedChannel.name,
                isVoice: updatedChannel.is_voice,
                position: updatedChannel.position,
              },
            ].sort((left, right) => left.position - right.position);
          }

          return previous
            .map((channel) =>
              channel.id === updatedChannel.id
                ? {
                    ...channel,
                    categoryId: updatedChannel.category_id,
                    name: updatedChannel.name,
                    isVoice: updatedChannel.is_voice,
                    position: updatedChannel.position,
                  }
                : channel,
            )
            .sort((left, right) => left.position - right.position);
        });
        return;
      }

      if (payload?.type === "channel:deleted" && payload?.payload?.channel_id) {
        const deletedChannelId = payload.payload.channel_id;

        setChannels((previous) =>
          previous.filter((channel) => channel.id !== deletedChannelId),
        );
        return;
      }

      if (
        payload?.type === "member:profile_updated" &&
        payload?.payload?.user
      ) {
        const updatedUser = payload.payload.user;
        if (!updatedUser.id) {
          return;
        }

        setMemberAvatarUrlsByUserId((previous) => ({
          ...previous,
          [String(updatedUser.id)]: updatedUser.avatar_url || null,
        }));

        if (updatedUser.id === String(currentUser?.id ?? "")) {
          setCurrentUser((previous) => {
            if (!previous) return previous;
            return {
              ...previous,
              username: updatedUser.username || previous.username,
              avatar_url: updatedUser.avatar_url ?? previous.avatar_url,
            };
          });
        }

        setMessages(
          useAppStore.getState().messages.map((item) =>
            item.author.id === updatedUser.id
              ? {
                  ...item,
                  author: {
                    ...item.author,
                    username: updatedUser.username || item.author.username,
                    avatarUrl: updatedUser.avatar_url || undefined,
                  },
                }
              : item,
          ),
        );
        return;
      }

      if (
        payload?.type === "member:joined" ||
        payload?.type === "member:left" ||
        payload?.type === "member:removed" ||
        payload?.type === "member:role_updated"
      ) {
        void getServerMembers(serverId)
          .then((members) => {
            setMemberRolesByUserId(
              members.reduce<Record<string, ServerRole>>((acc, member) => {
                acc[member.user_id] = member.member_role;
                return acc;
              }, {}),
            );

            const myMembership = members.find(
              (member) => member.user_id === currentUser?.id,
            );
            if (myMembership) {
              setCurrentUserRole(myMembership.member_role);
            }
          })
          .catch(() => {
            // Ignore transient member sync failures.
          });
      }
    };

    return () => {
      socket.close();
    };
  }, [
    activeChannelId,
    currentUser?.id,
    router,
    serverId,
    setActiveChannel,
    setActiveServer,
    setServers,
  ]);

  useEffect(() => {
    const selectedChannel = channels.find(
      (channel) => channel.id === activeChannelId,
    );

    if (!selectedChannel || selectedChannel.isVoice) {
      setMessages([]);
      return;
    }

    let isDisposed = false;
    const channelId = selectedChannel.id;

    const loadMessages = async () => {
      try {
        const items = await listChannelMessages(channelId);
        if (isDisposed) return;

        setMessages(
          items.map((item) => ({
            id: item.id,
            channelId: item.channel_id,
            author: {
              id: item.author_id,
              username: item.author_username || "Unknown",
              avatarUrl: item.author_avatar_url || undefined,
            },
            content: item.content,
            timestamp: item.created_at,
            editedAt: item.edited_at ?? null,
            deletedAt: item.deleted_at ?? null,
          })),
        );
      } catch {
        if (isDisposed) return;
        setMessages([]);
      }
    };

    void loadMessages();

    const pollInterval = window.setInterval(() => {
      void loadMessages();
    }, 3000);

    const ws = new WebSocket(
      `${toWebSocketUrl(env.wsUrl)}/ws/servers/${serverId}/channels/${channelId}`,
    );
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          payload?: {
            id?: string;
            channelId?: string;
            author?: {
              id?: string;
              username?: string;
              avatar_url?: string | null;
            };
            content?: string;
            timestamp?: string;
            editedAt?: string | null;
            deletedAt?: string | null;
          };
        };

        if (!data.payload?.id) {
          return;
        }

        if (data.payload.channelId !== channelId) {
          return;
        }

        if (data.type === "message:updated") {
          setMessages(
            useAppStore.getState().messages.map((item) =>
              item.id === data.payload?.id
                ? {
                    ...item,
                    content: data.payload?.content || item.content,
                    editedAt: data.payload?.editedAt ?? item.editedAt ?? null,
                  }
                : item,
            ),
          );
          return;
        }

        if (data.type === "message:deleted") {
          setMessages(
            useAppStore.getState().messages.map((item) =>
              item.id === data.payload?.id
                ? {
                    ...item,
                    content: data.payload?.content || "Bu mesaj silindi",
                    deletedAt:
                      data.payload?.deletedAt ?? new Date().toISOString(),
                  }
                : item,
            ),
          );
          return;
        }

        if (data.type !== "message:new") {
          return;
        }

        addMessage({
          id: data.payload.id,
          channelId: data.payload.channelId,
          author: {
            id: data.payload.author?.id || "unknown",
            username: data.payload.author?.username || "Unknown",
            avatarUrl: data.payload.author?.avatar_url || undefined,
          },
          content: data.payload.content || "",
          timestamp: data.payload.timestamp || new Date().toISOString(),
          deletedAt: null,
        });
      } catch {
        // Ignore malformed socket events.
      }
    };

    return () => {
      isDisposed = true;
      window.clearInterval(pollInterval);
      ws.close();
    };
  }, [
    activeChannelId,
    addMessage,
    channels,
    currentUser?.avatar_url,
    currentUser?.id,
    serverId,
    setMessages,
  ]);

  const isOwner = Boolean(
    currentUser && server && server.owner_id === currentUser.id,
  );
  const canViewServerSettings = currentUserRole === "owner";
  const canManageCategories =
    currentUserRole === "owner" || currentUserRole === "admin";
  const canManageChannels =
    currentUserRole === "owner" || currentUserRole === "admin";
  const hasAnySettingsAccess =
    canViewServerSettings || canManageCategories || canManageChannels;

  const channelGroups = [
    {
      id: "uncategorized",
      title: "",
      channels: orderChannelsByType(
        channels.filter((channel) => !channel.categoryId),
      ),
    },
    ...categories
      .slice()
      .sort((left, right) => left.position - right.position)
      .map((category) => ({
        id: category.id,
        title: category.name,
        channels: orderChannelsByType(
          channels.filter((channel) => channel.categoryId === category.id),
        ),
      })),
  ].filter((group) => group.channels.length > 0);

  const activeChannel = channels.find(
    (channel) => channel.id === activeChannelId,
  );

  useEffect(() => {
    if (!activeChannelId) return;

    const hasActiveChannel = channels.some(
      (channel) => channel.id === activeChannelId,
    );
    if (hasActiveChannel) return;

    const fallbackChannelId = channels[0]?.id ?? "general";
    if (activeChannelId !== fallbackChannelId) {
      setActiveChannel(fallbackChannelId);
    }
  }, [activeChannelId, channels, setActiveChannel]);

  const {
    localStream,
    participants,
    isScreenSharing,
    prepareLocalAudio,
    toggleRtcMic,
    toggleRtcCamera,
    toggleScreenShare,
    members: voiceSessionMembers,
    updateStatus,
    isMuted,
    setIsMuted,
    isVideoOn,
    setIsVideoOn,
    isCameraBusy,
    setIsCameraBusy,
    leaveVoiceSession,
  } = useVoiceSession();
  const voiceChannelMembers = useMemo(
    () =>
      voiceSessionMembers.map((member) => ({
        ...member,
        avatarUrl:
          memberAvatarUrlsByUserId[member.id] ?? member.avatarUrl ?? null,
      })),
    [memberAvatarUrlsByUserId, voiceSessionMembers],
  );
  useEffect(() => {
    if (!joinedVoiceChannelId || voiceChannelMembers.length === 0) {
      return;
    }

    const joinedUserIds = new Set(
      voiceChannelMembers.map((member) => String(member.id)),
    );
    setExpandedVoiceMembersByChannel((previous) => {
      let changed = false;
      const next = Object.fromEntries(
        Object.entries(previous).map(([channelId, members]) => {
          if (channelId === joinedVoiceChannelId) {
            return [channelId, members];
          }

          const filtered = members.filter(
            (member) => !joinedUserIds.has(String(member.id)),
          );
          if (filtered.length !== members.length) {
            changed = true;
          }
          return [channelId, filtered];
        }),
      );

      return changed ? next : previous;
    });
  }, [joinedVoiceChannelId, voiceChannelMembers]);

  // Kullanıcı sadece katıldığı sesli kanalın OK listesinde görünmeli
  let displayedVoiceMembers = voiceChannelMembers;
  if (activeChannel?.isVoice && joinedVoiceChannelId === activeChannelId) {
    displayedVoiceMembers = [
      {
        id: currentUser?.id ?? "me",
        username: currentUser?.username ?? "Sen",
        avatarUrl: currentUser?.avatar_url || null,
        isMuted,
        isVideoEnabled: isVideoOn,
        isScreenSharing,
      },
      ...voiceChannelMembers.filter(
        (member) => member.id !== String(currentUser?.id ?? ""),
      ),
    ];
  } else if (activeChannel?.isVoice) {
    displayedVoiceMembers = voiceChannelMembers.filter(
      (member) => member.id !== String(currentUser?.id ?? ""),
    );
  }

  useEffect(() => {
    const expandedChannelIds = expandedVoiceChannelIds.filter((channelId) => {
      const channel = channels.find((item) => item.id === channelId);
      return channel?.isVoice;
    });

    if (expandedChannelIds.length === 0) {
      setExpandedVoiceMembersByChannel({});
      setHydratedVoiceChannelIds([]);
      return;
    }

    const socketChannelIds = expandedChannelIds.filter(
      (channelId) =>
        channelId !== activeChannelId || joinedVoiceChannelId !== channelId,
    );

    setExpandedVoiceMembersByChannel((previous) =>
      Object.fromEntries(
        Object.entries(previous).filter(([channelId]) =>
          socketChannelIds.includes(channelId),
        ),
      ),
    );

    const sockets = socketChannelIds.map((expandedChannelId) => {
      const socket = new WebSocket(
        `${toWebSocketUrl(env.wsUrl)}/ws/voice/${expandedChannelId}`,
      );

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            event?: string;
            user_id?: string;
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
          };

          const kind = normalizeVoiceEvent(data.event);

          if (kind === "room-state") {
            const snapshot = (data.members || []).map((member) => ({
              id: member.user_id,
              username: member.username || "Unknown",
              avatarUrl: memberAvatarUrlsByUserId[member.user_id] ?? null,
              isMuted: member.is_muted ?? true,
              isVideoEnabled: member.is_video_enabled ?? false,
              isScreenSharing: member.is_screen_sharing ?? false,
            }));
            setExpandedVoiceMembersByChannel((previous) => {
              const snapshotUserIds = new Set(
                snapshot.map((member) => member.id),
              );

              return {
                ...Object.fromEntries(
                  Object.entries(previous).map(([channelId, members]) => [
                    channelId,
                    channelId === expandedChannelId
                      ? members
                      : members.filter(
                          (member) => !snapshotUserIds.has(member.id),
                        ),
                  ]),
                ),
                [expandedChannelId]: snapshot,
              };
            });
            setHydratedVoiceChannelIds((previous) =>
              previous.includes(expandedChannelId)
                ? previous
                : [...previous, expandedChannelId],
            );
            return;
          }

          if (kind === "room-join") {
            const joinedUserId = String(data.user_id || "");
            if (!joinedUserId) return;

            setExpandedVoiceMembersByChannel((previousByChannel) => {
              const previous = previousByChannel[expandedChannelId] ?? [];
              const exists = previous.some(
                (member) => member.id === joinedUserId,
              );
              const nextMember: VoiceChannelPresenceMember = {
                id: joinedUserId,
                username: data.username || "Unknown",
                avatarUrl: memberAvatarUrlsByUserId[joinedUserId] ?? null,
                isMuted: data.is_muted ?? true,
                isVideoEnabled: data.is_video_enabled ?? false,
                isScreenSharing: data.is_screen_sharing ?? false,
              };

              if (exists) {
                const nextMembers = previous.map((member) =>
                  member.id === joinedUserId
                    ? { ...member, ...nextMember }
                    : member,
                );
                return {
                  ...Object.fromEntries(
                    Object.entries(previousByChannel).map(
                      ([channelId, members]) => [
                        channelId,
                        channelId === expandedChannelId
                          ? members
                          : members.filter(
                              (member) => member.id !== joinedUserId,
                            ),
                      ],
                    ),
                  ),
                  [expandedChannelId]: nextMembers,
                };
              }

              const nextMembers = [...previous, nextMember];
              return {
                ...Object.fromEntries(
                  Object.entries(previousByChannel).map(
                    ([channelId, members]) => [
                      channelId,
                      channelId === expandedChannelId
                        ? members
                        : members.filter(
                            (member) => member.id !== joinedUserId,
                          ),
                    ],
                  ),
                ),
                [expandedChannelId]: nextMembers,
              };
            });
            return;
          }

          if (kind === "room-leave") {
            const leftUserId = String(data.user_id || "");
            if (!leftUserId) return;
            setExpandedVoiceMembersByChannel((previousByChannel) => {
              const previous = previousByChannel[expandedChannelId] ?? [];
              const nextMembers = previous.filter(
                (member) => member.id !== leftUserId,
              );
              return {
                ...previousByChannel,
                [expandedChannelId]: nextMembers,
              };
            });
            return;
          }

          if (
            kind === "voice-presence" ||
            kind === "toggle-mic" ||
            kind === "toggle-camera" ||
            kind === "screen-share-start" ||
            kind === "screen-share-stop"
          ) {
            const targetUserId = String(data.user_id || "");
            if (!targetUserId) return;

            setExpandedVoiceMembersByChannel((previousByChannel) => {
              const previous = previousByChannel[expandedChannelId] ?? [];
              return {
                ...previousByChannel,
                [expandedChannelId]: previous.map((member) =>
                  member.id === targetUserId
                    ? {
                        ...member,
                        isMuted: data.is_muted ?? member.isMuted,
                        isVideoEnabled:
                          data.is_video_enabled ?? member.isVideoEnabled,
                        isScreenSharing:
                          data.is_screen_sharing ?? member.isScreenSharing,
                      }
                    : member,
                ),
              };
            });
          }
        } catch {
          // Ignore malformed payloads.
        }
      };

      return socket;
    });

    return () => {
      for (const socket of sockets) {
        socket.close();
      }
    };
  }, [
    activeChannelId,
    channels,
    expandedVoiceChannelIds,
    joinedVoiceChannelId,
    memberAvatarUrlsByUserId,
  ]);

  const currentUserId = String(currentUser?.id ?? "me");
  const participantStreamById = new Map(
    participants.map((participant) => [
      String(participant.id),
      participant.stream,
    ]),
  );
  const activeVideoTiles =
    joinedVoiceChannelId === activeChannelId
      ? displayedVoiceMembers.flatMap((member) => {
          const memberId = String(member.id);
          const isLocal = memberId === currentUserId;
          const stream = isLocal
            ? localStream
            : (participantStreamById.get(memberId) ?? null);

          // Eğer stream yoksa veya video/screen share track'leri tamamen kapalıysa tile gösterme
          if (!stream) {
            return [];
          }

          // Tüm video ve ekran paylaşımı track'leri kapalıysa veya "ended" ise tile gösterme
          const videoTracks = stream.getVideoTracks();
          const hasLiveVideo = videoTracks.some(
            (track) => track.readyState === "live" && track.enabled,
          );
          if (
            (!member.isVideoEnabled && !member.isScreenSharing) ||
            !hasLiveVideo
          ) {
            return [];
          }

          return [
            {
              id: memberId,
              username: member.username,
              stream,
              isLocal,
              isScreenSharing: member.isScreenSharing,
            },
          ];
        })
      : [];

  // Removed useEffect blocks that reset hasJoinedVoice and isVideoOn on activeChannel or activeChannelId change.

  const closeServerMenu = () => setIsServerMenuOpen(false);

  const openServerSettings = () => {
    if (!canViewServerSettings) return;
    setActionError(null);
    if (server) {
      setServerNameInput(server.name);
      setServerIsPublicInput(server.is_public);
    }
    setIsServerSettingsOpen(true);
    closeServerMenu();
  };

  const handleSaveServerSettings = async () => {
    if (!server) return;

    const nextName = serverNameInput.trim();
    if (nextName.length < 2) {
      setActionError("Sunucu adı en az 2 karakter olmalı.");
      return;
    }

    if (!isOwner) {
      setActionError("Bu ayarı sadece sunucu sahibi değiştirebilir.");
      return;
    }

    setActionError(null);
    setIsSavingServerSettings(true);

    try {
      const updated = await updateServer(serverId, {
        name: nextName,
        is_public: serverIsPublicInput,
      });

      setServer(updated);
      setServers(
        servers.map((item) =>
          item.id === updated.id
            ? {
                ...item,
                name: updated.name,
                is_public: updated.is_public,
              }
            : item,
        ),
      );
      setIsServerSettingsOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Sunucu ayarları güncellenemedi",
      );
    } finally {
      setIsSavingServerSettings(false);
    }
  };

  const openCategorySettings = () => {
    if (!canManageCategories) return;
    setCategoryError(null);
    setIsCategoryModalOpen(true);
    closeServerMenu();
  };

  const openChannelSettings = () => {
    if (!canManageChannels) return;
    setChannelError(null);
    setIsChannelTypeListOpen(false);
    setIsChannelCategoryListOpen(false);
    setIsChannelModalOpen(true);
    closeServerMenu();
  };

  const handleServerAction = async () => {
    if (!server) return;

    setActionError(null);
    setIsProcessingAction(true);

    try {
      if (isOwner) {
        await deleteServer(serverId);
      } else {
        await leaveServer(serverId);
      }

      router.push("/dashboard");
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isOwner
            ? "Sunucu silinemedi"
            : "Sunucudan ayrılırken hata oluştu",
      );
    } finally {
      setIsProcessingAction(false);
    }
  };

  const requestServerAction = () => {
    if (isOwner) {
      setActionError(null);
      setIsDeleteConfirmOpen(true);
      return;
    }

    void handleServerAction();
  };

  const handleCreateCategory = async () => {
    if (!server) return;

    if (!canManageCategories) {
      setCategoryError("Bu ayarı acma yetkin yok.");
      return;
    }

    if (categories.length >= MAX_CATEGORIES_PER_SERVER) {
      setCategoryError(
        `Bu sunucuda en fazla ${MAX_CATEGORIES_PER_SERVER} kategori olusturabilirsin.`,
      );
      return;
    }

    const name = newCategoryName.trim();
    if (name.length < 1) {
      setCategoryError("Kategori adi bos olamaz.");
      return;
    }

    setCategoryError(null);
    setIsCreatingCategory(true);

    try {
      const created = await createCategory(serverId, {
        name,
        position: categories.length,
      });

      setCategories((previous) =>
        Array.from(
          new Map(
            [...previous, created].map((item) => [
              item.id,
              {
                id: item.id,
                name: item.name,
                position: item.position,
              },
            ]),
          ).values(),
        ).sort((left, right) => left.position - right.position),
      );
      setNewCategoryName("");
      setIsCategoryModalOpen(false);
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : "Kategori olusturulamadi",
      );
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleCreateChannel = async () => {
    if (!server) return;

    if (!canManageChannels) {
      setChannelError("Bu ayarı acma yetkin yok.");
      return;
    }

    if (channels.length >= MAX_CHANNELS_PER_SERVER) {
      setChannelError(
        `Bu sunucuda en fazla ${MAX_CHANNELS_PER_SERVER} kanal olusturabilirsin.`,
      );
      return;
    }

    const name = newChannelName.trim();
    if (name.length < 1) {
      setChannelError("Kanal adi bos olamaz.");
      return;
    }

    setChannelError(null);
    setIsCreatingChannel(true);

    try {
      const created = await createChannel(serverId, {
        name,
        category_id: newChannelCategoryId || null,
        is_voice: newChannelType === "voice",
        position: channels.length,
      });

      const createdChannel: ChannelItem = {
        id: created.id,
        categoryId: created.category_id,
        name: created.name,
        isVoice: created.is_voice,
        position: created.position,
      };

      setChannels((previous) =>
        Array.from(
          new Map(
            [...previous, createdChannel].map((channel) => [
              channel.id,
              channel,
            ]),
          ).values(),
        ).sort((left, right) => left.position - right.position),
      );

      setNewChannelName("");
      setNewChannelType("text");
      setNewChannelCategoryId("");
      setIsChannelTypeListOpen(false);
      setIsChannelCategoryListOpen(false);
      setIsChannelModalOpen(false);
    } catch (err) {
      setChannelError(
        err instanceof Error ? err.message : "Kanal olusturulamadi",
      );
    } finally {
      setIsCreatingChannel(false);
    }
  };

  const openEditChannel = (channel: ChannelItem) => {
    if (!canManageChannels) return;
    setChannelEditError(null);
    setEditingChannelId(channel.id);
    setEditingChannelName(channel.name);
    setEditingChannelCategoryId(channel.categoryId ?? "");
    setIsEditChannelCategoryListOpen(false);
    setIsChannelEditModalOpen(true);
    setOpenChannelActionId(null);
  };

  const handleUpdateChannel = async () => {
    if (!editingChannelId) return;

    const nextName = editingChannelName.trim();
    if (nextName.length < 1) {
      setChannelEditError("Kanal adi bos olamaz.");
      return;
    }

    setChannelEditError(null);
    setIsUpdatingChannel(true);

    try {
      const updated = await updateChannel(serverId, editingChannelId, {
        name: nextName,
        category_id: editingChannelCategoryId || null,
      });

      setChannels((previous) =>
        previous.map((channel) =>
          channel.id === updated.id
            ? {
                ...channel,
                name: updated.name,
                categoryId: updated.category_id,
              }
            : channel,
        ),
      );

      setIsChannelEditModalOpen(false);
      setEditingChannelId(null);
    } catch (err) {
      setChannelEditError(
        err instanceof Error ? err.message : "Kanal guncellenemedi",
      );
    } finally {
      setIsUpdatingChannel(false);
    }
  };

  const handleDeleteChannel = async () => {
    if (!editingChannelId) return;

    setChannelEditError(null);
    setIsDeletingChannel(true);

    try {
      await deleteChannel(serverId, editingChannelId);

      const remainingChannels = channels.filter(
        (channel) => channel.id !== editingChannelId,
      );
      setChannels(remainingChannels);

      if (activeChannelId === editingChannelId) {
        setActiveChannel(remainingChannels[0]?.id ?? "general");
      }

      setIsChannelEditModalOpen(false);
      setEditingChannelId(null);
    } catch (err) {
      setChannelEditError(
        err instanceof Error ? err.message : "Kanal silinemedi",
      );
    } finally {
      setIsDeletingChannel(false);
    }
  };

  const handleChannelSelect = (channelId: string) => {
    setActiveChannel(channelId);
    setIsMobileChannelsOpen(false);
  };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-900">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (error || !server) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-slate-900">
        <AlertCircle className="h-12 w-12 text-red-500" />
        <p className="text-slate-300">{error || "Sunucu bulunamadı"}</p>
        <button
          onClick={() => router.push("/dashboard")}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white transition hover:bg-blue-700"
        >
          Ana Sayfaya Dön
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex h-[100dvh] min-h-[100dvh] w-full overflow-hidden bg-[var(--bg-main)] text-[var(--text-main)]">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(38,208,255,0.08),transparent_30%,rgba(19,241,201,0.05))]" />
      <ServerSidebar />

      {isMobileChannelsOpen ? (
        <button
          type="button"
          aria-label="Kanal panelini kapat"
          onClick={() => setIsMobileChannelsOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/65 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      {/* Channel Sidebar */}
      <div
        className={cn(
          "z-40 flex w-64 flex-col border-r border-white/10 bg-[var(--bg-elevated)]/85 transition-transform duration-200",
          "fixed inset-y-0 left-0 lg:relative lg:inset-auto lg:z-10",
          isMobileChannelsOpen ? "translate-x-0" : "-translate-x-full",
          "lg:translate-x-0",
        )}
      >
        {/* Server Header */}
        <div
          className="relative border-b border-white/10 px-4 hover:bg-white/5"
          ref={menuRef}
        >
          <div className="flex h-14 w-full items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!hasAnySettingsAccess) return;
                setIsServerMenuOpen((previous) => !previous);
              }}
              aria-expanded={isServerMenuOpen}
              aria-disabled={!hasAnySettingsAccess}
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2 text-left transition h-12",
                hasAnySettingsAccess ? "cursor-pointer" : "cursor-default",
              )}
            >
              <h2 className="truncate font-bold text-white">{server.name}</h2>
              {hasAnySettingsAccess ? (
                <ChevronDown
                  className={cn(
                    "h-5 w-5 text-[var(--text-muted)] transition-transform",
                    isServerMenuOpen ? "rotate-180" : "rotate-0",
                  )}
                />
              ) : null}
            </button>

            {/* Davet Et Butonu - Tek ikonda kişi ve artı */}
            {(server.is_public ||
              currentUserRole === "owner" ||
              currentUserRole === "admin") && (
              <button
                type="button"
                className="ml-2 flex items-center gap-1.5 rounded-3xl bg-[#181a20] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg ring-1 ring-cyan-900/40 border border-cyan-500/60 hover:bg-[#23272f] hover:text-cyan-200 hover:border-cyan-400 transition focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
                style={{
                  boxShadow: "0 2px 8px 0 rgba(0,0,0,0.18)",
                }}
                onClick={() => setIsInviteModalOpen(true)}
                aria-label="Sunucuya davet et"
              >
                {/* Tek ikonda kişi ve artı (User Plus - Heroicons) */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="h-4 w-4 text-cyan-300"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4.5 20.25v-1.5A2.25 2.25 0 016.75 16.5h4.5"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 16.5v6m3-3h-6"
                  />
                </svg>
                <span className="ml-1">Davet Et</span>
              </button>
            )}
            <InviteModal
              open={isInviteModalOpen}
              onClose={() => setIsInviteModalOpen(false)}
              inviteLink={
                typeof window !== "undefined" && server?.id
                  ? `${window.location.origin}/invite/${server.id}`
                  : ""
              }
            />
          </div>

          <ServerSettingsMenu
            open={isServerMenuOpen}
            canViewServerSettings={canViewServerSettings}
            canViewCategorySettings={canManageCategories}
            canViewChannelSettings={canManageChannels}
            onServerSettings={openServerSettings}
            onCategorySettings={openCategorySettings}
            onChannelSettings={openChannelSettings}
          />
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-2">
          {channelGroups.length === 0 ? (
            <div className="px-2 py-2 text-xs text-[var(--text-muted)]">
              Henuz kanal yok.
            </div>
          ) : (
            channelGroups.map((group) => (
              <div key={group.id} className="mb-3">
                {group.title ? (
                  <div className="mb-2 px-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
                    {group.title}
                  </div>
                ) : null}
                <div className="space-y-1">
                  {group.channels.map((channel) => {
                    const isActive = channel.id === activeChannelId;
                    const isVoiceExpanded =
                      channel.isVoice &&
                      expandedVoiceChannelIds.includes(channel.id);
                    const isExpandedChannelActiveVoice =
                      isVoiceExpanded &&
                      activeChannel?.isVoice &&
                      activeChannel.id === channel.id &&
                      joinedVoiceChannelId === channel.id;
                    const visibleVoiceMembers = isExpandedChannelActiveVoice
                      ? displayedVoiceMembers
                      : (expandedVoiceMembersByChannel[channel.id] ?? []);
                    const isVoiceMembersHydrated =
                      isExpandedChannelActiveVoice ||
                      hydratedVoiceChannelIds.includes(channel.id);
                    return (
                      <div
                        key={channel.id}
                        className={cn(
                          "group rounded px-1 py-0.5 transition",
                          isActive ? "bg-cyan-300/20" : "hover:bg-white/10",
                        )}
                      >
                        <div className="flex items-center gap-1">
                          {channel.isVoice ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setExpandedVoiceChannelIds((previous) =>
                                  previous.includes(channel.id)
                                    ? previous.filter((id) => id !== channel.id)
                                    : [...previous, channel.id],
                                );
                              }}
                              className="grid h-5 w-5 place-items-center rounded text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white"
                              aria-label={
                                isVoiceExpanded
                                  ? "Uye listesini gizle"
                                  : "Uye listesini goster"
                              }
                            >
                              <ChevronRight
                                className={cn(
                                  "h-3.5 w-3.5 transition-transform",
                                  isVoiceExpanded ? "rotate-90" : "rotate-0",
                                )}
                              />
                            </button>
                          ) : (
                            <span className="block h-5 w-5" />
                          )}

                          <button
                            type="button"
                            onClick={() => handleChannelSelect(channel.id)}
                            className={cn(
                              "flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left transition",
                              isActive
                                ? "text-cyan-100"
                                : "text-slate-300 hover:text-white",
                            )}
                          >
                            <span className="grid h-5 w-5 place-items-center text-[var(--text-muted)]">
                              {channel.isVoice ? (
                                <Volume2 className="h-4 w-4" />
                              ) : (
                                <Hash className="h-4 w-4" />
                              )}
                            </span>
                            <span className="truncate">{channel.name}</span>
                          </button>

                          {canManageChannels ? (
                            <div
                              className="relative"
                              data-channel-actions="true"
                            >
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setOpenChannelActionId((previous) =>
                                    previous === channel.id ? null : channel.id,
                                  );
                                }}
                                className={cn(
                                  "rounded p-1 text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white",
                                  openChannelActionId === channel.id
                                    ? "opacity-100"
                                    : "opacity-0 group-hover:opacity-100",
                                )}
                                aria-label="Kanal ayarlari"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>

                              {openChannelActionId === channel.id ? (
                                <div
                                  className="absolute right-0 top-8 z-30 w-40 rounded-xl border border-white/10 bg-[var(--bg-elevated)] p-1 shadow-xl"
                                  data-channel-actions="true"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openEditChannel(channel)}
                                    className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-cyan-100 transition hover:bg-cyan-400/10"
                                  >
                                    Kanali Duzenle
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        {isVoiceExpanded ? (
                          <div className="ml-8 mt-1 space-y-1 pb-1">
                            {!isVoiceMembersHydrated ? (
                              <div className="px-2 py-1 text-xs text-[var(--text-muted)]">
                                Yukleniyor...
                              </div>
                            ) : visibleVoiceMembers.length > 0 ? (
                              visibleVoiceMembers.map((member) => (
                                <div
                                  key={member.id}
                                  className="flex items-center gap-2 rounded px-2 py-1 text-xs text-[var(--text-muted)]"
                                >
                                  <div
                                    className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full"
                                    style={getUserAvatarStyle(
                                      member.id || member.username,
                                    )}
                                  >
                                    {resolveAvatarUrl(member.avatarUrl) ? (
                                      <img
                                        src={
                                          resolveAvatarUrl(member.avatarUrl) ||
                                          ""
                                        }
                                        alt={member.username}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <span className="text-[10px] font-semibold text-white">
                                        {getUserInitials(member.username, "?")}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={cn(
                                      "h-1.5 w-1.5 rounded-full",
                                      member.isMuted
                                        ? "bg-rose-400"
                                        : "bg-emerald-400",
                                    )}
                                  />
                                  <span className="truncate">
                                    {member.username}
                                  </span>
                                </div>
                              ))
                            ) : (
                              <div className="px-2 py-1 text-xs text-[var(--text-muted)]">
                                Bu kanalda kimse yok.
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </nav>

        {/* Leave Button */}
        <div className="border-t border-white/10 p-2">
          <button
            onClick={requestServerAction}
            className="flex w-full items-center justify-center gap-2 rounded bg-red-900/20 px-3 py-2 text-red-300 transition hover:bg-red-900/40"
          >
            <LogOut className="h-4 w-4" />
            <span className="text-sm">
              {isOwner ? "Sunucuyu Sil" : "Sunucudan Ayrıl"}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <div className="flex min-h-14 items-center justify-between gap-2 border-b border-white/10 bg-[var(--bg-elevated)]/65 px-3 py-2 sm:px-4 md:px-6">
          <button
            type="button"
            onClick={() => {
              setIsMobileMembersOpen(false);
              setIsMobileChannelsOpen(true);
            }}
            className="mr-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            <Hash className="h-4 w-4" />
            Kanallar
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="flex min-w-0 items-center gap-2 text-base font-bold text-white sm:text-lg">
              {activeChannel ? (
                <>
                  {activeChannel.isVoice ? (
                    <Volume2 className="h-4 w-4 text-cyan-200" />
                  ) : (
                    <Hash className="h-4 w-4 text-cyan-200" />
                  )}
                  <span className="truncate">{activeChannel.name}</span>
                </>
              ) : (
                <>
                  <Hash className="h-4 w-4 text-cyan-200" />
                  <span className="truncate">Kanal Sec</span>
                </>
              )}
            </h1>
            <p className="hidden text-sm text-[var(--text-muted)] sm:block">
              {server.description || "Hoş geldiniz"}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsMobileChannelsOpen(false);
              setIsMobileMembersOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            <Users className="h-4 w-4" />
            Üyeler
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Chat Area */}
          <div className="flex flex-1 flex-col">
            {activeChannel?.isVoice ? (
              <div className="flex h-full flex-col bg-[#202225]">
                <div className="flex h-14 items-center justify-between border-b border-[#1a1b1e] bg-[#2b2d31] px-5">
                  <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#f2f3f5]">
                    <Volume2 className="h-4 w-4 shrink-0 text-[#b5bac1]" />
                    <span className="truncate">{activeChannel.name}</span>
                  </div>
                  <div className="rounded-full bg-[#1f2023] px-3 py-1 text-xs font-medium text-[#b5bac1]">
                    {displayedVoiceMembers.length} bagli
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 overflow-hidden">
                  <section className="flex min-w-0 flex-1 flex-col bg-[#313338]">
                    <div className="min-h-0 flex-1 p-5">
                      {joinedVoiceChannelId !== activeChannelId ? (
                        <div className="flex h-full items-center justify-center rounded-2xl border border-[#232428] bg-[#2b2d31]">
                          <div className="text-center">
                            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#3a3d44]">
                              <Phone className="h-5 w-5 text-[#c4c9ce]" />
                            </div>
                            <h3 className="text-lg font-semibold text-[#f2f3f5]">
                              Ses kanalina katil
                            </h3>
                            <p className="mt-1 text-sm text-[#b5bac1]">
                              Gorusme ekranini acmak icin katil.
                            </p>
                          </div>
                        </div>
                      ) : activeVideoTiles.length > 0 ? (
                        <div className="grid min-h-0 h-full grid-cols-1 gap-4 overflow-y-auto lg:grid-cols-2">
                          {activeVideoTiles.map((tile) => (
                            <article
                              key={tile.id}
                              className="rounded-2xl border border-[#232428] bg-[#1e1f22] p-3 shadow-[0_14px_28px_rgba(0,0,0,0.28)]"
                            >
                              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-[#f2f3f5]">
                                <span className="truncate">
                                  {tile.isLocal ? "Sen" : tile.username}
                                </span>
                                {tile.isScreenSharing ? (
                                  <span className="rounded bg-[#3b82f6]/25 px-1.5 py-0.5 text-[10px] text-[#dbeafe]">
                                    Ekran paylasimi
                                  </span>
                                ) : null}
                              </div>
                              <video
                                autoPlay
                                muted={tile.isLocal}
                                playsInline
                                ref={(node) => {
                                  if (
                                    node &&
                                    tile.stream &&
                                    node.srcObject !== tile.stream
                                  ) {
                                    node.srcObject = tile.stream;
                                    void node.play().catch(() => {});
                                  }
                                }}
                                className="h-64 w-full rounded-xl bg-[#101113] object-cover lg:h-[22rem]"
                              />
                            </article>
                          ))}
                        </div>
                      ) : (
                        // Ekran paylaşımı veya video yoksa, üyeler gridini göster
                        <div className="flex h-full items-center justify-center overflow-y-auto">
                          <div className="flex w-full max-w-5xl flex-wrap justify-center gap-6 py-4">
                            {displayedVoiceMembers.map((member) => (
                              <article
                                key={member.id}
                                className="flex w-40 flex-col items-center rounded-2xl border border-[#232428] bg-[#2b2d31] px-4 py-5 text-center"
                              >
                                <div
                                  className="relative h-24 w-24 overflow-hidden rounded-full"
                                  style={getUserAvatarStyle(
                                    member.id || member.username,
                                  )}
                                >
                                  {resolveAvatarUrl(member.avatarUrl) ? (
                                    <img
                                      src={
                                        resolveAvatarUrl(member.avatarUrl) || ""
                                      }
                                      alt={member.username}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="grid h-full w-full place-items-center text-2xl font-bold text-white">
                                      {getUserInitials(member.username, "?")}
                                    </span>
                                  )}
                                  <span
                                    className={cn(
                                      "absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-[#2b2d31]",
                                      member.isMuted
                                        ? "bg-[#da373c]"
                                        : "bg-[#23a55a]",
                                    )}
                                  />
                                </div>
                                <p className="mt-3 w-full truncate text-sm font-semibold text-[#f2f3f5]">
                                  {member.id === currentUserId
                                    ? "Sen"
                                    : member.username}
                                </p>
                                <p className="mt-1 text-xs text-[#b5bac1]">
                                  {member.isMuted ? "Mic kapali" : "Mic acik"}
                                </p>
                              </article>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[#232428] bg-[#2b2d31] px-4 py-3">
                      <div className="mx-auto flex w-full max-w-xl items-end justify-center gap-4">
                        {joinedVoiceChannelId === activeChannelId ? (
                          <>
                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMuted = !isMuted;
                                  setIsMuted(nextMuted);
                                  toggleRtcMic(!nextMuted);
                                  updateStatus({ isMuted: nextMuted });
                                }}
                                className={cn(
                                  "inline-flex h-12 w-12 items-center justify-center rounded-full transition",
                                  isMuted
                                    ? "bg-[#da373c] text-white hover:bg-[#a12828]"
                                    : "bg-[#4e5058] text-[#f2f3f5] hover:bg-[#61646f]",
                                )}
                                aria-label={isMuted ? "Sesi Ac" : "Sesi Kapat"}
                              >
                                {isMuted ? (
                                  <MicOff className="h-5 w-5" />
                                ) : (
                                  <Mic className="h-5 w-5" />
                                )}
                              </button>
                              <span className="text-[11px] text-[#b5bac1]">
                                Mic
                              </span>
                            </div>

                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (isCameraBusy) {
                                    return;
                                  }

                                  setIsCameraBusy(true);
                                  try {
                                    const nextVideoOn = !isVideoOn;
                                    const cameraEnabled =
                                      await toggleRtcCamera(nextVideoOn);
                                    setIsVideoOn(cameraEnabled);
                                    updateStatus({
                                      isVideoEnabled: cameraEnabled,
                                    });
                                  } finally {
                                    setIsCameraBusy(false);
                                  }
                                }}
                                disabled={isCameraBusy}
                                className={cn(
                                  "inline-flex h-12 w-12 items-center justify-center rounded-full transition",
                                  isVideoOn
                                    ? "bg-[#5865f2] text-white hover:bg-[#4752c4]"
                                    : "bg-[#4e5058] text-[#f2f3f5] hover:bg-[#61646f]",
                                  isCameraBusy
                                    ? "cursor-not-allowed opacity-70"
                                    : "",
                                )}
                                aria-label={
                                  isVideoOn ? "Kamerayi Kapat" : "Kamerayi Ac"
                                }
                              >
                                {isVideoOn ? (
                                  <Video className="h-5 w-5" />
                                ) : (
                                  <VideoOff className="h-5 w-5" />
                                )}
                              </button>
                              <span className="text-[11px] text-[#b5bac1]">
                                Kamera
                              </span>
                            </div>

                            {!isMobileDevice() && (
                              <div className="flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const sharing = await toggleScreenShare();
                                    updateStatus({ isScreenSharing: sharing });
                                  }}
                                  className={cn(
                                    "inline-flex h-12 w-12 items-center justify-center rounded-full transition",
                                    isScreenSharing
                                      ? "bg-[#3b82f6] text-white hover:bg-[#2563eb]"
                                      : "bg-[#4e5058] text-[#f2f3f5] hover:bg-[#61646f]",
                                  )}
                                  aria-label="Ekran Paylas"
                                >
                                  <Share2 className="h-5 w-5" />
                                </button>
                                <span className="text-[11px] text-[#b5bac1]">
                                  Paylas
                                </span>
                              </div>
                            )}

                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  leaveVoiceSession();
                                  setVoiceJoinError(null);
                                }}
                                className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#da373c] text-white transition hover:bg-[#a12828]"
                                aria-label="Kanaldan Ayril"
                              >
                                <PhoneOff className="h-5 w-5" />
                              </button>
                              <span className="text-[11px] text-[#b5bac1]">
                                Ayril
                              </span>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              setVoiceJoinError(null);
                              const audioReady = await prepareLocalAudio(true);
                              if (!audioReady) {
                                setVoiceJoinError(
                                  "Sesli kanala katılmak için mikrofon erişimi ve secure context gerekir. Sayfayı HTTPS ile açıp izinleri kontrol et.",
                                );
                                return;
                              }

                              setJoinedVoiceChannelId(activeChannelId, {
                                channelName: activeChannel?.name ?? null,
                                serverId,
                                serverName: server?.name ?? null,
                              });
                              setIsMuted(false);
                              toggleRtcMic(true);
                              updateStatus({ isMuted: false });
                            }}
                            className="inline-flex items-center gap-2 rounded-full bg-[#23a55a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1f8b4d]"
                            aria-label="Kanala Katil"
                          >
                            <Phone className="h-4 w-4" />
                            Katil
                          </button>
                        )}
                        {voiceJoinError ? (
                          <p className="mt-2 max-w-xs text-center text-xs text-[#f87171]">
                            {voiceJoinError}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            ) : (
              <>
                <MessageList
                  currentUserId={currentUser?.id ?? null}
                  currentUserRole={currentUserRole}
                  serverOwnerId={server?.owner_id ?? null}
                  memberRolesByUserId={memberRolesByUserId}
                />
                <MessageInput />
              </>
            )}
          </div>

          {/* Members Panel */}
          <div className="hidden w-72 flex-col border-l border-white/10 bg-[var(--bg-elevated)]/65 lg:flex">
            <div className="flex h-14 items-center border-b border-white/10 px-4">
              <h3 className="font-semibold text-white">Sunucu Üyeleri</h3>
            </div>
            <MemberList serverId={serverId} />
          </div>
        </div>
      </div>

      {isMobileMembersOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Üyeler panelini kapat"
            onClick={() => setIsMobileMembersOpen(false)}
            className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
          />

          <div className="absolute right-0 top-0 flex h-full w-[85vw] max-w-sm flex-col border-l border-white/10 bg-[var(--bg-elevated)] shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
              <h3 className="font-semibold text-white">Sunucu Üyeleri</h3>
              <button
                type="button"
                onClick={() => setIsMobileMembersOpen(false)}
                className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white"
              >
                Kapat
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <MemberList serverId={serverId} />
            </div>
          </div>
        </div>
      ) : null}

      <ServerModal
        open={isDeleteConfirmOpen}
        title="Sunucuyu Sil"
        description="Bu işlem geri alınamaz. Eminsen devam et."
        onClose={() => {
          if (isProcessingAction) return;
          setIsDeleteConfirmOpen(false);
        }}
      >
        <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3">
          <div className="flex items-start gap-2 text-rose-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-sm leading-5">
              Sunucuyu silersen tüm kanallar, mesajlar ve ayarlar kalıcı olarak
              kaldırılır.
            </p>
          </div>
        </div>

        {actionError ? (
          <p className="mt-3 text-sm text-rose-200">{actionError}</p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              void handleServerAction();
            }}
            disabled={isProcessingAction}
            className="w-full rounded-xl bg-rose-500/85 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isProcessingAction ? "Siliniyor..." : "Evet, Sunucuyu Sil"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isProcessingAction || isSavingServerSettings) return;
              setIsDeleteConfirmOpen(false);
              setActionError(null);
            }}
            className="w-full rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgeç
          </button>
        </div>
      </ServerModal>

      <ServerModal
        open={isServerSettingsOpen}
        title="Sunucu Ayarları"
        description="Sunucu bilgilerini görüntüle ve ayarlarını buradan güncelle."
        onClose={() => {
          if (isProcessingAction || isSavingServerSettings) return;
          setIsServerSettingsOpen(false);
          setActionError(null);
        }}
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Sunucu Adı
          <input
            value={serverNameInput}
            onChange={(event) => setServerNameInput(event.target.value)}
            maxLength={120}
            disabled={!isOwner || isSavingServerSettings}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2 disabled:cursor-not-allowed disabled:opacity-70"
            placeholder="Orn. Product Team"
          />
        </label>

        <div className="mt-3 mb-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="text-sm text-[var(--text-muted)]">Görünürlük</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={!isOwner || isSavingServerSettings}
              onClick={() => setServerIsPublicInput(true)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-70",
                serverIsPublicInput
                  ? "border-cyan-300/60 bg-cyan-300/20 text-cyan-100"
                  : "border-white/15 text-[var(--text-muted)] hover:bg-white/5",
              )}
            >
              Genel
            </button>
            <button
              type="button"
              disabled={!isOwner || isSavingServerSettings}
              onClick={() => setServerIsPublicInput(false)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-70",
                !serverIsPublicInput
                  ? "border-cyan-300/60 bg-cyan-300/20 text-cyan-100"
                  : "border-white/15 text-[var(--text-muted)] hover:bg-white/5",
              )}
            >
              Özel
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Sunucu Adı
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {server.name}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Rol
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {currentUserRole === "owner"
                ? "Sahibi"
                : currentUserRole === "admin"
                  ? "Admin"
                  : "Uye"}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Kategori Sayısı
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {categories.length}/{MAX_CATEGORIES_PER_SERVER}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Kanal Sayısı
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {channels.length}/{MAX_CHANNELS_PER_SERVER}
            </p>
          </div>
        </div>

        {server.description ? (
          <p className="mt-3 text-sm text-[var(--text-muted)]">
            {server.description}
          </p>
        ) : null}

        {actionError ? (
          <p className="mt-3 text-sm text-rose-200">{actionError}</p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleSaveServerSettings()}
            disabled={!isOwner || isSavingServerSettings}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSavingServerSettings ? "Kaydediliyor..." : "Ayarları Kaydet"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isProcessingAction || isSavingServerSettings) return;
              setIsServerSettingsOpen(false);
              setActionError(null);
            }}
            className="w-full rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgeç
          </button>
        </div>
      </ServerModal>

      <ServerModal
        open={isCategoryModalOpen}
        title="Kategori Ayarları"
        description={`Yeni kategori oluştur. Limit: ${MAX_CATEGORIES_PER_SERVER}`}
        onClose={() => {
          if (isCreatingCategory) return;
          setIsCategoryModalOpen(false);
          setCategoryError(null);
        }}
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Kategori Adı
          <input
            autoFocus
            value={newCategoryName}
            onChange={(event) => setNewCategoryName(event.target.value)}
            maxLength={100}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            placeholder="Orn. Duyurular"
          />
        </label>

        {categoryError ? (
          <p className="mt-3 text-sm text-rose-200">{categoryError}</p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCreateCategory()}
            disabled={isCreatingCategory}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isCreatingCategory ? "Oluşturuluyor..." : "Kategori Oluştur"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isCreatingCategory) return;
              setIsCategoryModalOpen(false);
              setCategoryError(null);
            }}
            className="w-full rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgeç
          </button>
        </div>
      </ServerModal>

      <ServerModal
        open={isChannelModalOpen}
        title="Kanal Ayarları"
        description={`Sohbet veya ses kanalı oluştur. Limit: ${MAX_CHANNELS_PER_SERVER}`}
        onClose={() => {
          if (isCreatingChannel) return;
          setIsChannelTypeListOpen(false);
          setIsChannelCategoryListOpen(false);
          setIsChannelModalOpen(false);
          setChannelError(null);
        }}
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Kanal Adı
          <input
            autoFocus
            value={newChannelName}
            onChange={(event) => setNewChannelName(event.target.value)}
            maxLength={100}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            placeholder="Orn. genel"
          />
        </label>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div
            className="block text-sm text-[var(--text-muted)]"
            ref={channelTypeListRef}
          >
            Tür
            <div className="relative mt-2">
              <button
                type="button"
                onClick={() => {
                  setIsChannelCategoryListOpen(false);
                  setIsChannelTypeListOpen((previous) => !previous);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(27,40,66,0.95),rgba(21,33,55,0.95))] px-3 py-2 text-left text-sm text-white transition hover:border-cyan-300/40"
              >
                <span>
                  {newChannelType === "text" ? "Metin Kanalı" : "Ses Kanalı"}
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-[var(--text-muted)] transition-transform",
                    isChannelTypeListOpen ? "rotate-180" : "rotate-0",
                  )}
                />
              </button>

              {isChannelTypeListOpen ? (
                <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(10,27,44,0.98),rgba(6,16,32,0.97))] p-1 shadow-[0_18px_50px_rgba(0,0,0,0.45)] space-y-1">
                  {[
                    { value: "text", label: "Metin Kanalı" },
                    { value: "voice", label: "Ses Kanalı" },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setNewChannelType(option.value as "text" | "voice");
                        setIsChannelTypeListOpen(false);
                      }}
                      className={cn(
                        "w-full rounded-lg px-3 py-2 text-left text-sm transition",
                        newChannelType === option.value
                          ? "bg-cyan-300/20 text-cyan-100"
                          : "text-white/90 hover:bg-white/10",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div
            className="block text-sm text-[var(--text-muted)]"
            ref={channelCategoryListRef}
          >
            Kategori
            <div className="relative mt-2">
              <button
                type="button"
                onClick={() => {
                  setIsChannelTypeListOpen(false);
                  setIsChannelCategoryListOpen((previous) => !previous);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(27,40,66,0.95),rgba(21,33,55,0.95))] px-3 py-2 text-left text-sm text-white transition hover:border-cyan-300/40"
              >
                <span className="truncate">
                  {newChannelCategoryId
                    ? (categories.find(
                        (category) => category.id === newChannelCategoryId,
                      )?.name ?? "Kategorisiz")
                    : "Kategorisiz"}
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-[var(--text-muted)] transition-transform",
                    isChannelCategoryListOpen ? "rotate-180" : "rotate-0",
                  )}
                />
              </button>

              {isChannelCategoryListOpen ? (
                <div className="absolute z-30 mt-2 max-h-52 w-full overflow-y-auto rounded-xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(10,27,44,0.98),rgba(6,16,32,0.97))] p-1 shadow-[0_18px_50px_rgba(0,0,0,0.45)] space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNewChannelCategoryId("");
                      setIsChannelCategoryListOpen(false);
                    }}
                    className={cn(
                      "w-full rounded-lg px-3 py-2 text-left text-sm transition",
                      newChannelCategoryId === ""
                        ? "bg-cyan-300/20 text-cyan-100"
                        : "text-white/90 hover:bg-white/10",
                    )}
                  >
                    Kategorisiz
                  </button>
                  {categories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => {
                        setNewChannelCategoryId(category.id);
                        setIsChannelCategoryListOpen(false);
                      }}
                      className={cn(
                        "w-full rounded-lg px-3 py-2 text-left text-sm transition",
                        newChannelCategoryId === category.id
                          ? "bg-cyan-300/20 text-cyan-100"
                          : "text-white/90 hover:bg-white/10",
                      )}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {channelError ? (
          <p className="mt-3 text-sm text-rose-200">{channelError}</p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCreateChannel()}
            disabled={isCreatingChannel}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isCreatingChannel ? "Oluşturuluyor..." : "Kanal Oluştur"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isCreatingChannel) return;
              setIsChannelModalOpen(false);
              setChannelError(null);
            }}
            className="w-full rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgeç
          </button>
        </div>
      </ServerModal>

      <ServerModal
        open={isChannelEditModalOpen}
        title="Kanal Ayarlari"
        description="Kanal adini degistir, kategorisini sec veya kanali sil."
        onClose={() => {
          if (isUpdatingChannel || isDeletingChannel) return;
          setIsEditChannelCategoryListOpen(false);
          setIsChannelEditModalOpen(false);
          setChannelEditError(null);
          setEditingChannelId(null);
        }}
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Kanal Adi
          <input
            autoFocus
            value={editingChannelName}
            onChange={(event) => setEditingChannelName(event.target.value)}
            maxLength={100}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
          />
        </label>

        <div
          className="mt-3 block text-sm text-[var(--text-muted)]"
          ref={editChannelCategoryListRef}
        >
          Kategori
          <div className="relative mt-2">
            <button
              type="button"
              onClick={() =>
                setIsEditChannelCategoryListOpen((previous) => !previous)
              }
              className="flex w-full items-center justify-between rounded-xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(27,40,66,0.95),rgba(21,33,55,0.95))] px-3 py-2 text-left text-sm text-white transition hover:border-cyan-300/40"
            >
              <span className="truncate">
                {editingChannelCategoryId
                  ? (categories.find(
                      (category) => category.id === editingChannelCategoryId,
                    )?.name ?? "Kategorisiz")
                  : "Kategorisiz"}
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 text-[var(--text-muted)] transition-transform",
                  isEditChannelCategoryListOpen ? "rotate-180" : "rotate-0",
                )}
              />
            </button>

            {isEditChannelCategoryListOpen ? (
              <div className="absolute z-30 mt-2 max-h-52 w-full overflow-y-auto rounded-xl border border-cyan-300/20 bg-[linear-gradient(145deg,rgba(10,27,44,0.98),rgba(6,16,32,0.97))] p-1 shadow-[0_18px_50px_rgba(0,0,0,0.45)] space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingChannelCategoryId("");
                    setIsEditChannelCategoryListOpen(false);
                  }}
                  className={cn(
                    "w-full rounded-lg px-3 py-2 text-left text-sm transition",
                    editingChannelCategoryId === ""
                      ? "bg-cyan-300/20 text-cyan-100"
                      : "text-white/90 hover:bg-white/10",
                  )}
                >
                  Kategorisiz
                </button>
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setEditingChannelCategoryId(category.id);
                      setIsEditChannelCategoryListOpen(false);
                    }}
                    className={cn(
                      "w-full rounded-lg px-3 py-2 text-left text-sm transition",
                      editingChannelCategoryId === category.id
                        ? "bg-cyan-300/20 text-cyan-100"
                        : "text-white/90 hover:bg-white/10",
                    )}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {channelEditError ? (
          <p className="mt-3 text-sm text-rose-200">{channelEditError}</p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleUpdateChannel()}
            disabled={isUpdatingChannel || isDeletingChannel}
            className="col-span-2 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isUpdatingChannel ? "Kaydediliyor..." : "Kaydet"}
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteChannel()}
            disabled={isUpdatingChannel || isDeletingChannel}
            className="w-full rounded-xl bg-rose-500/80 px-3 py-2 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isDeletingChannel ? "Siliniyor..." : "Sil"}
          </button>
        </div>
      </ServerModal>
    </div>
  );
}
