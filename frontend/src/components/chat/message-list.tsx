"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, MoreVertical } from "lucide-react";

import {
  deleteChannelMessage,
  updateChannelMessage,
} from "@/features/chat/chat-api";
import {
  getUserAvatarStyle,
  getUserInitials,
  resolveAvatarUrl,
} from "@/lib/avatar";
import { useAppStore } from "@/store/app-store";

export function MessageList({
  currentUserId,
  currentUserRole = "member",
  serverOwnerId,
  memberRolesByUserId,
}: {
  currentUserId?: string | null;
  currentUserRole?: "owner" | "admin" | "member";
  serverOwnerId?: string | null;
  memberRolesByUserId?: Record<string, "owner" | "admin" | "member">;
}) {
  const messages = useAppStore((s) => s.messages);
  const activeChannelId = useAppStore((s) => s.activeChannelId);
  const setMessages = useAppStore((s) => s.setMessages);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;
    listEl.scrollTop = listEl.scrollHeight;
  }, [activeChannelId, messages.length]);

  const canEditMessage = (authorId: string, isDeleted: boolean) => {
    if (isDeleted) return false;
    return Boolean(currentUserId) && currentUserId === authorId;
  };

  const canDeleteMessage = (authorId: string, isDeleted: boolean) => {
    if (isDeleted) return false;
    if (!currentUserId) return false;
    if (currentUserId === authorId) return true;

    const targetRole = memberRolesByUserId?.[authorId];

    if (currentUserRole === "owner") {
      return true;
    }

    if (currentUserRole === "admin") {
      if (authorId === serverOwnerId) return false;
      return targetRole === "member" || !targetRole;
    }

    return false;
  };

  const handleStartEdit = (messageId: string, content: string) => {
    setEditingMessageId(messageId);
    setEditingContent(content);
    setOpenMenuId(null);
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingContent("");
  };

  const handleSaveEdit = async (messageId: string) => {
    if (!activeChannelId) return;
    const nextContent = editingContent.trim();
    if (!nextContent) return;

    setIsSaving(true);
    try {
      const updated = await updateChannelMessage(
        activeChannelId,
        messageId,
        nextContent,
      );
      setMessages(
        messages.map((item) =>
          item.id === messageId ? { ...item, content: updated.content } : item,
        ),
      );
      handleCancelEdit();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (messageId: string) => {
    if (!activeChannelId) return;

    setIsDeleting(true);
    try {
      await deleteChannelMessage(activeChannelId, messageId);
      setMessages(messages.filter((item) => item.id !== messageId));
      setOpenMenuId(null);
      if (editingMessageId === messageId) {
        handleCancelEdit();
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div ref={listRef} className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
      {messages.map((message) => {
        const isOwnMessage =
          Boolean(currentUserId) && message.author.id === currentUserId;
        const isDeleted = Boolean(message.deletedAt);
        const canEdit = canEditMessage(message.author.id, isDeleted);
        const canDelete = canDeleteMessage(message.author.id, isDeleted);
        const isEditing = editingMessageId === message.id;
        const shouldShowActions =
          currentUserRole === "member" ? isOwnMessage : canEdit || canDelete;

        return (
          <motion.article
            key={message.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={[
              "group flex rounded-xl px-3 py-2 transition hover:bg-white/5",
              isOwnMessage ? "justify-end" : "justify-start",
            ].join(" ")}
          >
            <div
              className={[
                "flex max-w-[78%] items-start gap-3",
                isOwnMessage ? "flex-row-reverse text-right" : "",
              ].join(" ")}
            >
              <div
                className="grid h-9 w-9 min-h-9 min-w-9 max-h-9 max-w-9 shrink-0 aspect-square place-items-center overflow-hidden rounded-xl text-xs font-semibold"
                style={getUserAvatarStyle(message.author.id)}
              >
                {resolveAvatarUrl(message.author.avatarUrl) ? (
                  <img
                    src={resolveAvatarUrl(message.author.avatarUrl) || ""}
                    alt={message.author.username}
                    className="block h-full w-full rounded-xl object-cover"
                  />
                ) : (
                  getUserInitials(message.author.username)
                )}
              </div>
              <div
                className={[
                  "rounded-2xl px-3 py-2",
                  isOwnMessage
                    ? "bg-cyan-400/20 ring-1 ring-cyan-300/25"
                    : "bg-white/5 ring-1 ring-white/10",
                ].join(" ")}
              >
                <header className="flex items-start justify-between gap-2">
                  <div
                    className={[
                      "flex items-center gap-2",
                      isOwnMessage ? "justify-end" : "",
                    ].join(" ")}
                  >
                    <strong className="text-sm">
                      {message.author.username}
                    </strong>
                    <time className="text-xs text-[var(--text-muted)]">
                      {new Date(message.timestamp).toLocaleTimeString()}
                    </time>
                  </div>

                  {shouldShowActions ? (
                    <div className="relative" data-message-actions="true">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuId((prev) =>
                            prev === message.id ? null : message.id,
                          )
                        }
                        className={[
                          "rounded-md p-1 text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white focus:opacity-100 focus:outline-none",
                          openMenuId === message.id
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100",
                        ].join(" ")}
                        aria-label="Mesaj islemleri"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {openMenuId === message.id ? (
                        <div className="absolute right-0 top-7 z-20 min-w-36 rounded-md border border-white/10 bg-slate-800 p-1 text-left shadow-lg">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleStartEdit(message.id, message.content)
                              }
                              className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-white/10"
                            >
                              Mesaji Guncelle
                            </button>
                          ) : null}

                          {canDelete ? (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDelete(message.id)}
                              className="block w-full rounded px-2 py-1 text-left text-xs text-rose-200 hover:bg-rose-500/20 disabled:opacity-60"
                            >
                              Mesaji Sil
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </header>

                {isEditing ? (
                  <div className="mt-2 space-y-2">
                    <textarea
                      value={editingContent}
                      onChange={(event) =>
                        setEditingContent(event.target.value)
                      }
                      className="min-h-20 w-full rounded-lg border border-white/10 bg-slate-950/40 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-300/50"
                      maxLength={4000}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="rounded-md border border-white/15 px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-white/5"
                      >
                        Vazgec
                      </button>
                      <button
                        type="button"
                        disabled={isSaving || !editingContent.trim()}
                        onClick={() => void handleSaveEdit(message.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-cyan-400/30 px-2 py-1 text-xs text-cyan-50 hover:bg-cyan-400/40 disabled:opacity-60"
                      >
                        {isSaving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : null}
                        Kaydet
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    className={[
                      "whitespace-pre-wrap break-words text-sm",
                      isDeleted
                        ? "italic text-[var(--text-muted)]"
                        : "text-slate-200",
                    ].join(" ")}
                  >
                    {isDeleted ? "Bu mesaj silindi" : message.content}
                  </p>
                )}
              </div>
            </div>
          </motion.article>
        );
      })}
    </div>
  );
}
