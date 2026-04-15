"use client";

import { ChevronDown, Hash, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ServerModal } from "@/components/server/server-modal";
import { getCurrentUser } from "@/features/auth/auth-api";
import {
  MAX_CATEGORIES_PER_SERVER,
  MAX_CHANNELS_PER_SERVER,
  createCategory,
  createChannel,
  deleteServer,
  leaveServer,
  listCategories,
  listChannels,
} from "@/features/server/server-api";
import { demoChannels } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { env, toWebSocketUrl } from "@/lib/env";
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

function normalizeVoiceEvent(event: string | undefined): string {
  return String(event || "")
    .toLowerCase()
    .replace(/_/g, "-");
}

export function ChannelSidebar() {
  const activeServerId = useAppStore((s) => s.activeServerId);
  const activeChannelId = useAppStore((s) => s.activeChannelId);
  const servers = useAppStore((s) => s.servers);
  const setServers = useAppStore((s) => s.setServers);
  const setActiveServer = useAppStore((s) => s.setActiveServer);
  const setActiveChannel = useAppStore((s) => s.setActiveChannel);
  const [isServerMenuOpen, setIsServerMenuOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isChannelModalOpen, setIsChannelModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelTopic, setNewChannelTopic] = useState("");
  const [newChannelType, setNewChannelType] = useState<"text" | "voice">(
    "text",
  );
  const [newChannelCategoryId, setNewChannelCategoryId] = useState("");
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [voiceCounts, setVoiceCounts] = useState<Record<string, number>>({});
  const voiceMembersRef = useRef<Record<string, Set<string>>>({});

  useEffect(() => {
    const loadCurrentUser = async () => {
      try {
        const user = await getCurrentUser();
        setCurrentUserId(user.id);
      } catch {
        setCurrentUserId(null);
      }
    };

    void loadCurrentUser();
  }, []);

  useEffect(() => {
    const loadServerStructure = async () => {
      if (!activeServerId) {
        setCategories([]);
        setChannels([]);
        return;
      }

      try {
        const [categoryItems, channelItems] = await Promise.all([
          listCategories(activeServerId),
          listChannels(activeServerId),
        ]);

        setCategories(
          categoryItems
            .map((item) => ({
              id: item.id,
              name: item.name,
              position: item.position,
            }))
            .sort((a, b) => a.position - b.position),
        );
        setChannels(
          channelItems
            .map((item) => ({
              id: item.id,
              categoryId: item.category_id,
              name: item.name,
              isVoice: item.is_voice,
              position: item.position,
            }))
            .sort((a, b) => a.position - b.position),
        );
      } catch {
        const fallbackChannels = demoChannels.filter(
          (channel) => channel.serverId === activeServerId,
        );
        const uniqueCategoryNames = Array.from(
          new Set(fallbackChannels.map((channel) => channel.category)),
        );
        const fallbackCategories = uniqueCategoryNames.map((name, index) => ({
          id: `demo-${index}`,
          name,
          position: index,
        }));
        const categoryByName = new Map(
          fallbackCategories.map((category) => [category.name, category.id]),
        );

        setCategories(fallbackCategories);
        setChannels(
          fallbackChannels.map((channel, index) => ({
            id: channel.id,
            categoryId: categoryByName.get(channel.category) ?? null,
            name: channel.name,
            isVoice: Boolean(channel.isVoice),
            position: index,
          })),
        );
      }
    };

    void loadServerStructure();
  }, [activeServerId]);

  useEffect(() => {
    if (channels.length === 0) return;
    const hasActiveChannel = channels.some(
      (channel) => channel.id === activeChannelId,
    );
    if (!hasActiveChannel) {
      setActiveChannel(channels[0].id);
    }
  }, [activeChannelId, channels, setActiveChannel]);

  useEffect(() => {
    const voiceChannels = channels.filter((channel) => channel.isVoice);

    if (voiceChannels.length === 0) {
      voiceMembersRef.current = {};
      setVoiceCounts({});
      return;
    }

    const sockets: WebSocket[] = [];
    const nextMembersByChannel: Record<string, Set<string>> = {};

    const syncCounts = () => {
      setVoiceCounts(
        Object.fromEntries(
          Object.entries(nextMembersByChannel).map(([channelId, members]) => [
            channelId,
            members.size,
          ]),
        ),
      );
    };

    for (const channel of voiceChannels) {
      nextMembersByChannel[channel.id] = new Set(
        voiceMembersRef.current[channel.id] || [],
      );

      const socket = new WebSocket(
        `${toWebSocketUrl(env.wsUrl)}/ws/voice/${channel.id}`,
      );

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as {
            event?: string;
            user_id?: string;
            members?: Array<{ user_id?: string }>;
          };

          const kind = normalizeVoiceEvent(data.event);
          const members = nextMembersByChannel[channel.id];

          if (kind === "room-state") {
            members.clear();
            for (const member of data.members || []) {
              if (member.user_id) {
                members.add(member.user_id);
              }
            }
            syncCounts();
            return;
          }

          const userId = String(data.user_id || "");
          if (!userId) {
            return;
          }

          if (kind === "room-join") {
            members.add(userId);
            syncCounts();
            return;
          }

          if (kind === "room-leave") {
            members.delete(userId);
            syncCounts();
          }
        } catch {
          // Ignore malformed voice payloads.
        }
      };

      socket.onerror = () => {
        // Keep silent; the count will self-correct on the next room_state.
      };

      sockets.push(socket);
    }

    voiceMembersRef.current = nextMembersByChannel;
    syncCounts();

    return () => {
      for (const socket of sockets) {
        socket.close();
      }
    };
  }, [channels]);

  const activeServer =
    servers.find((server) => server.id === activeServerId) ?? null;
  const isOwner = Boolean(
    activeServer && currentUserId && activeServer.ownerId === currentUserId,
  );

  const groups = [
    ...categories
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((category) => ({
        id: category.id,
        title: category.name,
        channels: orderChannelsByType(
          channels.filter((channel) => channel.categoryId === category.id),
        ),
      }))
      .filter((group) => group.channels.length > 0),
    {
      id: "uncategorized",
      title: "Genel",
      channels: orderChannelsByType(
        channels.filter((channel) => !channel.categoryId),
      ),
    },
  ].filter((group) => group.channels.length > 0);

  const handleServerAction = async () => {
    if (!activeServerId) return;

    setActionError(null);
    setIsProcessingAction(true);

    try {
      if (isOwner) {
        await deleteServer(activeServerId);
      } else {
        await leaveServer(activeServerId);
      }

      const nextServers = servers.filter(
        (server) => server.id !== activeServerId,
      );
      setServers(nextServers);
      setActiveServer(nextServers[0]?.id ?? null);
      setIsServerMenuOpen(false);
      setIsLeaveModalOpen(false);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : isOwner
            ? "Sunucu silinemedi"
            : "Sunucudan ayrilinamadi",
      );
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!activeServerId) return;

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
      const created = await createCategory(activeServerId, {
        name,
        position: categories.length,
      });
      setCategories((prev) =>
        [
          ...prev,
          { id: created.id, name: created.name, position: created.position },
        ].sort((a, b) => a.position - b.position),
      );
      setNewCategoryName("");
      setIsCategoryModalOpen(false);
    } catch (error) {
      setCategoryError(
        error instanceof Error ? error.message : "Kategori olusturulamadi",
      );
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleCreateChannel = async () => {
    if (!activeServerId) return;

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
      const created = await createChannel(activeServerId, {
        name,
        topic: newChannelTopic.trim() || undefined,
        is_voice: newChannelType === "voice",
        category_id: newChannelCategoryId || null,
        position: channels.length,
      });

      setChannels((prev) => {
        const next = [
          ...prev,
          {
            id: created.id,
            categoryId: created.category_id,
            name: created.name,
            isVoice: created.is_voice,
            position: created.position,
          },
        ].sort((a, b) => a.position - b.position);

        return next;
      });

      if (!activeChannelId) {
        setActiveChannel(created.id);
      }

      setNewChannelName("");
      setNewChannelTopic("");
      setNewChannelType("text");
      setNewChannelCategoryId("");
      setIsChannelModalOpen(false);
    } catch (error) {
      setChannelError(
        error instanceof Error ? error.message : "Kanal olusturulamadi",
      );
    } finally {
      setIsCreatingChannel(false);
    }
  };

  return (
    <aside className="hidden h-full w-64 border-r border-white/10 bg-[var(--bg-elevated)]/50 p-3 md:block">
      <div className="space-y-4">
        <div className="relative mb-1 px-2">
          <button
            type="button"
            onClick={() => setIsServerMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)] hover:text-[var(--text-main)]"
          >
            {activeServer?.name ?? "Server"}
            <ChevronDown
              size={12}
              className={cn(
                "transition-transform",
                isServerMenuOpen ? "rotate-180" : "rotate-0",
              )}
            />
          </button>

          {isServerMenuOpen ? (
            <div className="absolute left-2 top-5 z-20 min-w-44 rounded-xl border border-white/10 bg-[var(--bg-elevated)] p-1 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setIsLeaveModalOpen(true);
                  setIsServerMenuOpen(false);
                }}
                className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-rose-200 transition hover:bg-rose-400/10"
              >
                {isOwner ? "Sunucuyu Sil" : "Sunucudan Ayril"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryError(null);
                  setIsCategoryModalOpen(true);
                  setIsServerMenuOpen(false);
                }}
                className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-xs text-cyan-100 transition hover:bg-cyan-400/10"
              >
                Kategori Ayarlari
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannelError(null);
                  setIsChannelModalOpen(true);
                  setIsServerMenuOpen(false);
                }}
                className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-xs text-cyan-100 transition hover:bg-cyan-400/10"
              >
                Kanal Ayarlari
              </button>
            </div>
          ) : null}
        </div>

        {groups.map((group) => (
          <div key={group.id}>
            <h3 className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
              {group.title}
            </h3>
            <div className="space-y-1">
              {group.channels.map((channel) => {
                const active = channel.id === activeChannelId;
                const voiceCount = voiceCounts[channel.id] ?? 0;
                return (
                  <button
                    key={channel.id}
                    onClick={() => setActiveChannel(channel.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-xl px-2 py-2 text-sm transition",
                      active
                        ? "bg-cyan-300/20 text-cyan-100"
                        : "text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-main)]",
                    )}
                  >
                    {channel.isVoice ? (
                      <Volume2 size={15} />
                    ) : (
                      <Hash size={15} />
                    )}
                    <span className="flex-1 text-left">{channel.name}</span>
                    {channel.isVoice ? (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                        {voiceCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <ServerModal
        open={isLeaveModalOpen}
        title={isOwner ? "Sunucuyu Sil" : "Sunucudan Ayril"}
        description={
          isOwner
            ? "Bu sunucunun sahibisin. Ayrilmak yerine sunucuyu silebilirsin."
            : "Bu sunucudan ayrildiginda kanal mesajlarina erisemezsin."
        }
        onClose={() => {
          if (isProcessingAction) return;
          setIsLeaveModalOpen(false);
          setActionError(null);
        }}
      >
        {actionError ? (
          <p className="text-sm text-rose-200">{actionError}</p>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">
            {isOwner
              ? "Devam edersen bu sunucu ve bagli icerikler kalici olarak silinir."
              : "Devam etmek istiyor musun?"}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (isProcessingAction) return;
              setIsLeaveModalOpen(false);
              setActionError(null);
            }}
            className="rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgec
          </button>
          <button
            type="button"
            onClick={() => void handleServerAction()}
            disabled={isProcessingAction}
            className="rounded-xl bg-rose-400 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isProcessingAction
              ? isOwner
                ? "Siliniyor..."
                : "Ayriliniyor..."
              : isOwner
                ? "Sunucuyu Sil"
                : "Ayril"}
          </button>
        </div>
      </ServerModal>

      <ServerModal
        open={isCategoryModalOpen}
        title="Kategori Ayarlari"
        description={`Yeni kategori olustur. Limit: ${MAX_CATEGORIES_PER_SERVER}`}
        onClose={() => {
          if (isCreatingCategory) return;
          setIsCategoryModalOpen(false);
          setCategoryError(null);
        }}
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Kategori Adi
          <input
            autoFocus
            value={newCategoryName}
            onChange={(event) => setNewCategoryName(event.target.value)}
            maxLength={100}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            placeholder="Orn. Duyurular"
          />
        </label>

        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Kategori sayisi: {categories.length}/{MAX_CATEGORIES_PER_SERVER}
        </p>

        {categoryError ? (
          <p className="mt-3 text-sm text-rose-200">{categoryError}</p>
        ) : null}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (isCreatingCategory) return;
              setIsCategoryModalOpen(false);
              setCategoryError(null);
            }}
            className="rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgec
          </button>
          <button
            type="button"
            onClick={() => void handleCreateCategory()}
            disabled={isCreatingCategory}
            className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isCreatingCategory ? "Olusturuluyor..." : "Kategori Olustur"}
          </button>
        </div>
      </ServerModal>

      <ServerModal
        open={isChannelModalOpen}
        title="Kanal Ayarlari"
        description={`Sohbet veya ses kanali olustur. Limit: ${MAX_CHANNELS_PER_SERVER}`}
        onClose={() => {
          if (isCreatingChannel) return;
          setIsChannelModalOpen(false);
          setChannelError(null);
        }}
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Kanal Adi
          <input
            autoFocus
            value={newChannelName}
            onChange={(event) => setNewChannelName(event.target.value)}
            maxLength={120}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            placeholder="Orn. genel"
          />
        </label>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-sm text-[var(--text-muted)]">
            Kanal Turu
            <select
              value={newChannelType}
              onChange={(event) =>
                setNewChannelType(event.target.value as "text" | "voice")
              }
              className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            >
              <option value="text">Sohbet</option>
              <option value="voice">Sesli</option>
            </select>
          </label>

          <label className="text-sm text-[var(--text-muted)]">
            Kategori
            <select
              value={newChannelCategoryId}
              onChange={(event) => setNewChannelCategoryId(event.target.value)}
              className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            >
              <option value="">Kategori Yok</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-3 block text-sm text-[var(--text-muted)]">
          Konu (opsiyonel)
          <input
            value={newChannelTopic}
            onChange={(event) => setNewChannelTopic(event.target.value)}
            maxLength={255}
            className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
            placeholder="Orn. Sprint planlama"
          />
        </label>

        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Kanal sayisi: {channels.length}/{MAX_CHANNELS_PER_SERVER}
        </p>

        {channelError ? (
          <p className="mt-3 text-sm text-rose-200">{channelError}</p>
        ) : null}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (isCreatingChannel) return;
              setIsChannelModalOpen(false);
              setChannelError(null);
            }}
            className="rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
          >
            Vazgec
          </button>
          <button
            type="button"
            onClick={() => void handleCreateChannel()}
            disabled={isCreatingChannel}
            className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isCreatingChannel ? "Olusturuluyor..." : "Kanal Olustur"}
          </button>
        </div>
      </ServerModal>
    </aside>
  );
}
