"use client";

import { useEffect } from "react";

import { MessageInput } from "@/components/chat/message-input";
import { MessageList } from "@/components/chat/message-list";
import { ChannelSidebar } from "@/components/channel/channel-sidebar";
import { MemberList } from "@/components/layout/member-list";
import { TypingIndicator } from "@/components/presence/typing-indicator";
import { SearchModal } from "@/components/search/search-modal";
import { ServerSidebar } from "@/components/server/server-sidebar";
import { ParticipantGrid } from "@/components/video/participant-grid";
import { VoicePanel } from "@/components/voice/voice-panel";
import { listChannelMessages } from "@/features/chat/chat-api";
import { listServers } from "@/features/server/server-api";
import { demoMessages, demoServers } from "@/lib/mock-data";
import { useWebSocketEvents } from "@/hooks/use-websocket-events";
import { useAppStore } from "@/store/app-store";

export function AppShell({
  showVideoGrid = false,
  serverId,
  channelId,
}: {
  showVideoGrid?: boolean;
  serverId: string;
  channelId: string;
}) {
  const typingUsers = useAppStore((s) => s.typingUsers);
  const setActiveServer = useAppStore((s) => s.setActiveServer);
  const setActiveChannel = useAppStore((s) => s.setActiveChannel);
  const setMessages = useAppStore((s) => s.setMessages);
  const setServers = useAppStore((s) => s.setServers);
  const openSearch = useAppStore((s) => s.openSearch);

  useWebSocketEvents(`/ws/servers/${serverId}/channels/${channelId}`);

  useEffect(() => {
    const loadServers = async () => {
      try {
        const items = await listServers();
        setServers(
          items.map((item) => ({
            id: item.id,
            name: item.name,
            ownerId: item.owner_id,
          })),
        );
      } catch {
        setServers(demoServers);
      }
    };

    void loadServers();
    setActiveServer(serverId);
    setActiveChannel(channelId);

    let isDisposed = false;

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
        if (!isDisposed) {
          setMessages(demoMessages);
        }
      }
    };

    void loadMessages();

    const refreshInterval = window.setInterval(() => {
      void loadMessages();
    }, 3000);

    const keyHandler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      }
    };

    window.addEventListener("keydown", keyHandler);
    return () => {
      isDisposed = true;
      window.clearInterval(refreshInterval);
      window.removeEventListener("keydown", keyHandler);
    };
  }, [
    channelId,
    openSearch,
    serverId,
    setActiveChannel,
    setActiveServer,
    setMessages,
    setServers,
  ]);

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[var(--bg-main)] text-[var(--text-main)]">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(38,208,255,0.08),transparent_30%,rgba(19,241,201,0.05))]" />
      <ServerSidebar />
      <ChannelSidebar />

      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <div>
            <p className="text-sm font-semibold"># general</p>
            <p className="text-xs text-[var(--text-muted)]">
              Design sync and product updates
            </p>
          </div>
          <button
            onClick={openSearch}
            className="rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-white"
          >
            Search (Ctrl + K)
          </button>
        </header>
        <MessageList />
        <TypingIndicator users={typingUsers} />
        <MessageInput />
        {showVideoGrid ? <ParticipantGrid /> : null}
      </main>

      <aside className="hidden w-76 flex-col border-l border-white/10 bg-[var(--bg-elevated)]/40 lg:flex">
        <VoicePanel />
        <MemberList />
      </aside>

      <SearchModal />
    </div>
  );
}
