"use client";

import { Smile, SendHorizontal } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";

import { createChannelMessage } from "@/features/chat/chat-api";
import { useAppStore } from "@/store/app-store";

export function MessageInput() {
  const [value, setValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const channelId = useAppStore((s) => s.activeChannelId);
  const authUser = useAppStore((s) => s.authUser);
  const addMessage = useAppStore((s) => s.addMessage);
  const containerRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isEmojiPickerOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setIsEmojiPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isEmojiPickerOpen]);

  const emojiOptions = [
    "😀",
    "😄",
    "😂",
    "😍",
    "🥳",
    "👍",
    "👋",
    "🙏",
    "👏",
    "🙌",
    "🔥",
    "💯",
    "🎉",
    "✨",
    "💖",
    "💙",
    "💚",
    "💜",
    "🧡",
    "❤️",
    "🥰",
    "😎",
    "🤔",
    "😅",
    "😭",
    "😡",
    "🤯",
    "🥺",
    "😴",
    "🤝",
    "✌️",
    "💪",
    "🫶",
    "💥",
    "⭐",
    "🌟",
    "⚡",
    "🚀",
    "🎯",
    "🧠",
    "🎮",
    "📌",
    "✅",
    "❌",
    "💡",
  ];

  const insertEmoji = (emoji: string) => {
    const input = inputRef.current;
    if (!input) {
      setValue((current) => `${current}${emoji}`);
      return;
    }

    const isInputFocused = document.activeElement === input;

    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? value.length;
    const nextValue = `${value.slice(0, start)}${emoji}${value.slice(end)}`;

    setValue(nextValue);

    if (isInputFocused) {
      requestAnimationFrame(() => {
        const nextCursor = start + emoji.length;
        input.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const content = value.trim();
    if (!content || !channelId || isSending) return;

    setIsSending(true);
    try {
      const created = await createChannelMessage(channelId, content);
      addMessage({
        id: created.id,
        channelId: created.channel_id,
        author: {
          id: created.author_id,
          username: created.author_username || "Unknown",
          avatarUrl:
            authUser?.id === created.author_id ? authUser.avatarUrl : undefined,
        },
        content: created.content,
        timestamp: created.created_at,
      });
      setValue("");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      ref={containerRef}
      onSubmit={submit}
      className="border-t border-white/10 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
    >
      <div className="relative flex items-center gap-2 rounded-2xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2">
        <button
          type="button"
          onClick={() => setIsEmojiPickerOpen((previous) => !previous)}
          className="rounded-lg p-2 text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white"
          aria-label="Emoji picker"
          aria-expanded={isEmojiPickerOpen}
        >
          <Smile size={18} />
        </button>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Message #general"
          className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--text-muted)]"
        />
        <button
          type="submit"
          disabled={isSending || !channelId}
          className="rounded-lg bg-cyan-300/90 p-2 text-slate-900 transition hover:brightness-110"
          aria-label="Send message"
        >
          <SendHorizontal size={18} />
        </button>

        {isEmojiPickerOpen ? (
          <div className="absolute bottom-full left-0 mb-3 w-72 rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-soft)]">
            <div className="mb-2 text-[11px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
              Emojiler
            </div>
            <div className="grid max-h-56 grid-cols-6 gap-2 overflow-y-auto pr-1">
              {emojiOptions.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => insertEmoji(emoji)}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-lg transition hover:bg-white/10"
                  aria-label={`Insert ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </form>
  );
}
