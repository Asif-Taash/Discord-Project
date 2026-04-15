"use client";

import { motion } from "framer-motion";
import { Home, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { HTMLAttributes, useEffect, useState } from "react";

import { getCurrentUser } from "@/features/auth/auth-api";
import { createServer } from "@/features/server/server-api";
import { ServerModal } from "@/components/server/server-modal";
import {
  getUserAvatarStyle,
  getUserInitials,
  resolveAvatarUrl,
} from "@/lib/avatar";
import { onProfileUpdated } from "@/lib/profile-events";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/app-store";

const MAX_SERVER_COUNT = 10;

function ServerTooltip(props: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={cn(
        "pointer-events-none absolute left-14 z-50 rounded-md bg-black/70 px-2 py-1 text-xs text-white",
        props.className,
      )}
    />
  );
}

export function ServerSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const servers = useAppStore((s) => s.servers);
  const activeServerId = useAppStore((s) => s.activeServerId);
  const authUser = useAppStore((s) => s.authUser);
  const setActiveServer = useAppStore((s) => s.setActiveServer);
  const setAuthUser = useAppStore((s) => s.setAuthUser);
  const setServers = useAppStore((s) => s.setServers);
  const [profileInitials, setProfileInitials] = useState("PR");
  const [profileAvatarSeed, setProfileAvatarSeed] = useState("profile-seed");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newServerName, setNewServerName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const isHomeActive = pathname === "/dashboard" || pathname === "/";
  const visibleServers = isAuthenticated ? servers : [];

  useEffect(() => {
    const syncAuth = () => {
      setIsAuthenticated(Boolean(localStorage.getItem("accessToken")));
    };

    syncAuth();
    window.addEventListener("storage", syncAuth);

    return () => {
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  useEffect(() => {
    const loadProfileInitials = async () => {
      try {
        const user = await getCurrentUser();
        const initials = getUserInitials(user.username, "PR");
        setProfileInitials(initials || "PR");
        setProfileAvatarSeed(user.id || user.username || "profile-seed");
        setProfileAvatarUrl(resolveAvatarUrl(user.avatar_url));
        setAuthUser({
          id: user.id,
          username: user.username,
          avatarUrl: resolveAvatarUrl(user.avatar_url) || undefined,
        });
      } catch {
        setProfileInitials("PR");
        setProfileAvatarSeed("profile-seed");
        setProfileAvatarUrl(null);
      }
    };

    void loadProfileInitials();
  }, [setAuthUser]);

  useEffect(() => {
    if (!authUser) return;

    setProfileInitials(getUserInitials(authUser.username, "PR") || "PR");
    setProfileAvatarSeed(authUser.id || authUser.username || "profile-seed");
    setProfileAvatarUrl(resolveAvatarUrl(authUser.avatarUrl) || null);
  }, [authUser]);

  useEffect(() => {
    return onProfileUpdated((detail) => {
      setAuthUser({
        id: detail.id,
        username: detail.username,
        avatarUrl: resolveAvatarUrl(detail.avatar_url) || undefined,
      });
    });
  }, [setAuthUser]);

  const handleCreateServer = async () => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    const name = newServerName.trim();
    if (name.length < 2) {
      setCreateError("Sunucu adi en az 2 karakter olmali.");
      return;
    }

    setCreateError(null);
    setIsCreating(true);

    try {
      const created = await createServer({ name });
      const nextServers = [
        ...servers,
        { id: created.id, name: created.name, ownerId: created.owner_id },
      ];
      setServers(nextServers);
      setActiveServer(created.id);
      setNewServerName("");
      setIsCreateModalOpen(false);
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : "Sunucu olusturulamadi",
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleServerSelect = (serverId: string) => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    setActiveServer(serverId);
    if (pathname !== `/server/${serverId}`) {
      router.push(`/server/${serverId}`);
    }
  };

  return (
    <aside className="relative flex h-full w-16 flex-col items-center gap-2 rounded-r-3xl border-r border-white/10 bg-[var(--bg-elevated)]/80 py-3 sm:w-18 sm:gap-3 sm:py-4">
      <Link
        href="/dashboard"
        className={cn(
          "group relative grid h-11 w-11 place-items-center rounded-2xl border border-white/10 transition sm:h-12 sm:w-12",
          isHomeActive
            ? "bg-cyan-300 text-slate-900"
            : "bg-[var(--bg-soft)] text-[var(--text-main)] hover:bg-[var(--bg-soft-2)]",
        )}
        aria-label="Ana sayfa"
      >
        <Home size={18} />
        <ServerTooltip className="opacity-0 transition group-hover:opacity-100">
          Ana Sayfa
        </ServerTooltip>
      </Link>

      {visibleServers.map((server) => {
        const active = !isHomeActive && activeServerId === server.id;
        return (
          <motion.button
            key={server.id}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleServerSelect(server.id)}
            className={cn(
              "group relative grid h-11 w-11 place-items-center rounded-2xl text-[11px] font-semibold transition sm:h-12 sm:w-12 sm:text-xs",
              active
                ? "bg-cyan-300 text-slate-900"
                : "bg-[var(--bg-soft)] text-[var(--text-main)] hover:bg-[var(--bg-soft-2)]",
            )}
          >
            {server.name.slice(0, 2).toUpperCase()}
            <ServerTooltip className="opacity-0 transition group-hover:opacity-100">
              {server.name}
            </ServerTooltip>
          </motion.button>
        );
      })}

      {visibleServers.length < MAX_SERVER_COUNT ? (
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            if (!isAuthenticated) {
              router.push("/login");
              return;
            }

            setCreateError(null);
            setIsCreateModalOpen(true);
          }}
          className="group relative grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-cyan-200/35 bg-cyan-300/10 text-cyan-100 transition hover:bg-cyan-300/20 sm:h-12 sm:w-12"
          aria-label="Sunucu olustur"
        >
          <Plus size={18} />
          <ServerTooltip className="opacity-0 transition group-hover:opacity-100">
            Sunucu Olustur
          </ServerTooltip>
        </motion.button>
      ) : null}

      <div className="mt-auto" />
      <Link
        href={isAuthenticated ? "/settings" : "/login"}
        className="grid h-11 w-11 min-h-11 min-w-11 max-h-11 max-w-11 shrink-0 aspect-square place-items-center overflow-hidden rounded-2xl border border-white/10 text-sm font-semibold transition hover:brightness-110 sm:h-12 sm:w-12 sm:min-h-12 sm:min-w-12 sm:max-h-12 sm:max-w-12 sm:text-[15px]"
        style={getUserAvatarStyle(profileAvatarSeed)}
      >
        {!isAuthenticated ? (
          <UserPlus size={18} />
        ) : profileAvatarUrl ? (
          <img
            src={resolveAvatarUrl(profileAvatarUrl) || ""}
            alt="Profil"
            className="block h-full w-full object-cover"
          />
        ) : (
          profileInitials
        )}
      </Link>

      <ServerModal
        open={isCreateModalOpen}
        title="Yeni Sunucu Olustur"
        description="Sunucuna bir isim ver ve ekibinle hemen basla."
        onClose={() => {
          if (isCreating) return;
          setIsCreateModalOpen(false);
          setCreateError(null);
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreateServer();
          }}
        >
          <label className="block text-sm text-[var(--text-muted)]">
            Sunucu Adi
            <input
              autoFocus
              value={newServerName}
              onChange={(event) => setNewServerName(event.target.value)}
              maxLength={120}
              className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none ring-cyan-300/0 transition focus:ring-2"
              placeholder="Orn. Product Team"
            />
          </label>

          {createError ? (
            <p className="mt-3 text-sm text-rose-200">{createError}</p>
          ) : null}

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                if (isCreating) return;
                setIsCreateModalOpen(false);
                setCreateError(null);
              }}
              className="rounded-xl border border-white/15 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
            >
              Vazgec
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isCreating ? "Olusturuluyor..." : "Olustur"}
            </button>
          </div>
        </form>
      </ServerModal>
    </aside>
  );
}
