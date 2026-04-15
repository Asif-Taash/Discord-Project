"use client";

import { motion } from "framer-motion";
import { Search, X } from "lucide-react";
import { useMemo } from "react";

import { demoChannels, demoMessages, demoUsers } from "@/lib/mock-data";
import { useDebounce } from "@/hooks/use-debounce";
import { useAppStore } from "@/store/app-store";

export function SearchModal() {
  const search = useAppStore((s) => s.search);
  const closeSearch = useAppStore((s) => s.closeSearch);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const debounced = useDebounce(search.query, 250);

  const results = useMemo(() => {
    if (!debounced) {
      return { users: [], messages: [], channels: [] };
    }
    const query = debounced.toLowerCase();
    return {
      users: demoUsers.filter((user) =>
        user.username.toLowerCase().includes(query),
      ),
      messages: demoMessages.filter((message) =>
        message.content.toLowerCase().includes(query),
      ),
      channels: demoChannels.filter((channel) =>
        channel.name.toLowerCase().includes(query),
      ),
    };
  }, [debounced]);

  if (!search.isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-start bg-black/50 p-4 backdrop-blur-sm md:p-12"
      onClick={closeSearch}
    >
      <motion.div
        initial={{ opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-4 shadow-[var(--shadow-soft)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2">
          <Search size={16} />
          <input
            value={search.query}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
            placeholder="Search messages, users, channels"
            className="w-full bg-transparent text-sm outline-none"
          />
          <button
            onClick={closeSearch}
            aria-label="Close search modal"
            className="rounded-lg p-1 hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <h3 className="text-xs uppercase tracking-[0.15em] text-[var(--text-muted)]">
              Users
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              {results.users.map((item) => (
                <li key={item.id}>{item.username}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs uppercase tracking-[0.15em] text-[var(--text-muted)]">
              Messages
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              {results.messages.map((item) => (
                <li key={item.id}>{item.content.slice(0, 36)}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs uppercase tracking-[0.15em] text-[var(--text-muted)]">
              Channels
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              {results.channels.map((item) => (
                <li key={item.id}>#{item.name}</li>
              ))}
            </ul>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
