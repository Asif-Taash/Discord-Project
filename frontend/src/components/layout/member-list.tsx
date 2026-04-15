"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Crown,
  Loader2,
  MoreVertical,
  Shield,
  User as UserIcon,
} from "lucide-react";

import { getCurrentUser } from "@/features/auth/auth-api";
import {
  getServerMembers,
  getServerPresence,
  removeMember,
  ServerMemberDto,
  setMemberRole,
} from "@/features/server/server-api";
import {
  getUserAvatarStyle,
  getUserInitials,
  resolveAvatarUrl,
} from "@/lib/avatar";
import { env, toWebSocketUrl } from "@/lib/env";
import { demoUsers } from "@/lib/mock-data";
import { onProfileUpdated } from "@/lib/profile-events";
import { StatusIndicator } from "@/components/presence/status-indicator";

type MemberRole = "owner" | "admin" | "member";
type PresenceStatus = "active" | "inactive";

interface ServerMemberEvent {
  type?: string;
  payload?: {
    server_id?: string;
    user?: {
      id?: string;
      username?: string;
      avatar_url?: string | null;
    };
  };
}

interface PresenceEvent {
  type?: string;
  payload?: {
    server_id?: string;
    user_id?: string;
    status?: PresenceStatus;
  };
}

function PresenceBadge({ status }: { status: PresenceStatus }) {
  const active = status === "active";

  return (
    <span
      className={
        active
          ? "inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-emerald-200"
          : "inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-[var(--text-muted)]"
      }
    >
      <StatusIndicator status={status} />
      {active ? "Aktif" : "Pasif"}
    </span>
  );
}

export function MemberList({ serverId }: { serverId?: string }) {
  const [members, setMembers] = useState<ServerMemberDto[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserAvatarUrl, setCurrentUserAvatarUrl] = useState<
    string | null
  >(null);
  const [presenceByUserId, setPresenceByUserId] = useState<
    Record<string, PresenceStatus>
  >({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!serverId) return;

    const load = async () => {
      setIsLoading(true);
      try {
        const [me, serverMembers, serverPresence] = await Promise.all([
          getCurrentUser(),
          getServerMembers(serverId),
          getServerPresence(serverId),
        ]);

        setCurrentUserId(me.id);
        setCurrentUserAvatarUrl(me.avatar_url || null);
        setMembers(serverMembers);
        setPresenceByUserId(
          serverPresence.active_user_ids.reduce(
            (accumulator, userId) => {
              accumulator[userId] = "active";
              return accumulator;
            },
            {} as Record<string, PresenceStatus>,
          ),
        );
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [serverId]);

  useEffect(() => {
    return onProfileUpdated((detail) => {
      setCurrentUserId((previous) => previous ?? detail.id);
      setCurrentUserAvatarUrl(detail.avatar_url || null);
      setMembers((previous) =>
        previous.map((member) =>
          member.user_id === detail.id
            ? {
                ...member,
                username: detail.username,
                avatar_url: detail.avatar_url || null,
              }
            : member,
        ),
      );
    });
  }, []);

  useEffect(() => {
    if (!serverId) return;

    const socket = new WebSocket(
      `${toWebSocketUrl(env.wsUrl)}/ws/servers/${serverId}/events`,
    );

    socket.onmessage = (event) => {
      let data: ServerMemberEvent | null = null;

      try {
        data = JSON.parse(event.data) as ServerMemberEvent;
      } catch {
        return;
      }

      if (data?.payload?.server_id !== serverId) {
        return;
      }

      const memberEventTypes = new Set([
        "member:joined",
        "member:left",
        "member:removed",
        "member:role_updated",
        "member:profile_updated",
      ]);

      if (!data.type || !memberEventTypes.has(data.type)) {
        return;
      }

      if (data.type === "member:profile_updated" && data.payload?.user?.id) {
        const targetUserId = data.payload.user.id;
        const nextUsername = data.payload.user.username;
        const nextAvatarUrl = data.payload.user.avatar_url ?? null;

        setMembers((previous) =>
          previous.map((member) =>
            member.user_id === targetUserId
              ? {
                  ...member,
                  username: nextUsername || member.username,
                  avatar_url: nextAvatarUrl,
                }
              : member,
          ),
        );

        setOpenMenuId(null);
        return;
      }

      void getServerMembers(serverId)
        .then((serverMembers) => {
          setMembers(serverMembers);
          setOpenMenuId(null);
        })
        .catch(() => {
          // Ignore transient realtime fetch errors; next event or refresh will recover.
        });
    };

    return () => {
      socket.close();
    };
  }, [serverId]);

  useEffect(() => {
    if (!serverId || !currentUserId) return;

    const accessToken = localStorage.getItem("accessToken");
    if (!accessToken) return;

    const presenceSocket = new WebSocket(
      `${toWebSocketUrl(env.wsUrl)}/ws/presence/${serverId}?access_token=${encodeURIComponent(accessToken)}`,
    );

    presenceSocket.onmessage = (event) => {
      let data: PresenceEvent | null = null;

      try {
        data = JSON.parse(event.data) as PresenceEvent;
      } catch {
        return;
      }

      const payload = data?.payload;
      const userId = payload?.user_id;
      const status = payload?.status;

      if (
        data?.type !== "presence:update" ||
        payload?.server_id !== serverId ||
        !userId ||
        !status
      ) {
        return;
      }

      setPresenceByUserId((previous) => ({
        ...previous,
        [userId]: status,
      }));
    };

    return () => {
      presenceSocket.close();
    };
  }, [currentUserId, serverId]);

  const myRole = useMemo(() => {
    if (!currentUserId) return "member" as MemberRole;
    return (members.find((m) => m.user_id === currentUserId)?.member_role ??
      "member") as MemberRole;
  }, [currentUserId, members]);

  const grouped = useMemo(
    () => ({
      admins: members.filter(
        (m) => m.member_role === "owner" || m.member_role === "admin",
      ),
      members: members.filter((m) => m.member_role === "member"),
    }),
    [members],
  );

  const canManage = (target: ServerMemberDto) => {
    if (!currentUserId || target.user_id === currentUserId) return false;
    if (myRole === "owner") return target.member_role !== "owner";
    if (myRole === "admin") return target.member_role === "member";
    return false;
  };

  const getPresenceStatus = (userId: string): PresenceStatus => {
    return presenceByUserId[userId] ?? "inactive";
  };

  const onPromoteOrDemote = async (userId: string, role: MemberRole) => {
    if (!serverId) return;
    await setMemberRole(serverId, userId, role);
    setMembers((prev) =>
      prev.map((m) => (m.user_id === userId ? { ...m, member_role: role } : m)),
    );
    setOpenMenuId(null);
  };

  const onRemove = async (userId: string) => {
    if (!serverId) return;
    await removeMember(serverId, userId);
    setMembers((prev) => prev.filter((m) => m.user_id !== userId));
    setOpenMenuId(null);
  };

  if (!serverId) {
    return (
      <section className="p-3">
        <h3 className="mb-3 text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
          Members
        </h3>
        <ul className="space-y-2">
          {demoUsers.map((user) => (
            <li
              key={user.id}
              className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--bg-soft)] text-xs">
                {getUserInitials(user.username)}
              </span>
              <span className="flex-1 text-sm">{user.username}</span>
              <StatusIndicator status={user.status ?? "offline"} />
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="p-3">
      <h3 className="mb-3 text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
        Admins
      </h3>
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      <ul className="space-y-2">
        {grouped.admins.map((user) => (
          <li
            key={user.user_id}
            className="relative flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5"
          >
            <span
              className="grid h-7 w-7 min-h-7 min-w-7 max-h-7 max-w-7 shrink-0 aspect-square place-items-center overflow-hidden rounded-lg text-[10px] font-semibold"
              style={getUserAvatarStyle(user.user_id)}
            >
              {(
                currentUserId === user.user_id
                  ? resolveAvatarUrl(currentUserAvatarUrl || user.avatar_url)
                  : resolveAvatarUrl(user.avatar_url)
              ) ? (
                <img
                  src={
                    currentUserId === user.user_id
                      ? resolveAvatarUrl(
                          currentUserAvatarUrl || user.avatar_url,
                        ) || ""
                      : resolveAvatarUrl(user.avatar_url) || ""
                  }
                  alt={user.username}
                  className="block h-full w-full rounded-lg object-cover"
                />
              ) : (
                getUserInitials(user.username)
              )}
            </span>
            <span className="flex-1 text-sm">{user.username}</span>
            {user.member_role === "owner" ? (
              <Crown className="h-4 w-4 text-amber-400" />
            ) : (
              <Shield className="h-4 w-4 text-cyan-400" />
            )}
            <PresenceBadge status={getPresenceStatus(user.user_id)} />
            {canManage(user) ? (
              <button
                onClick={() =>
                  setOpenMenuId(
                    openMenuId === user.user_id ? null : user.user_id,
                  )
                }
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            ) : null}
            {openMenuId === user.user_id ? (
              <div className="absolute right-0 top-9 z-20 min-w-36 rounded-md border border-white/10 bg-slate-800 p-1">
                <button
                  className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-white/10"
                  onClick={() => onPromoteOrDemote(user.user_id, "member")}
                >
                  Uye yap
                </button>
                <button
                  className="block w-full rounded px-2 py-1 text-left text-xs text-red-300 hover:bg-red-500/20"
                  onClick={() => onRemove(user.user_id)}
                >
                  Sunucudan cikar
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <h3 className="mb-3 mt-4 text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
        Uyeler
      </h3>
      <ul className="space-y-2">
        {grouped.members.map((user) => (
          <li
            key={user.user_id}
            className="relative flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5"
          >
            <span
              className="grid h-7 w-7 min-h-7 min-w-7 max-h-7 max-w-7 shrink-0 aspect-square place-items-center overflow-hidden rounded-lg text-[10px] font-semibold"
              style={getUserAvatarStyle(user.user_id)}
            >
              {(
                currentUserId === user.user_id
                  ? resolveAvatarUrl(currentUserAvatarUrl || user.avatar_url)
                  : resolveAvatarUrl(user.avatar_url)
              ) ? (
                <img
                  src={
                    currentUserId === user.user_id
                      ? resolveAvatarUrl(
                          currentUserAvatarUrl || user.avatar_url,
                        ) || ""
                      : resolveAvatarUrl(user.avatar_url) || ""
                  }
                  alt={user.username}
                  className="block h-full w-full rounded-lg object-cover"
                />
              ) : (
                getUserInitials(user.username)
              )}
            </span>
            <span className="flex-1 text-sm">{user.username}</span>
            <UserIcon className="h-4 w-4 text-slate-400" />
            <PresenceBadge status={getPresenceStatus(user.user_id)} />
            {canManage(user) ? (
              <button
                onClick={() =>
                  setOpenMenuId(
                    openMenuId === user.user_id ? null : user.user_id,
                  )
                }
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            ) : null}
            {openMenuId === user.user_id ? (
              <div className="absolute right-0 top-9 z-20 min-w-36 rounded-md border border-white/10 bg-slate-800 p-1">
                {myRole === "owner" ? (
                  <button
                    className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-white/10"
                    onClick={() => onPromoteOrDemote(user.user_id, "admin")}
                  >
                    Admin yap
                  </button>
                ) : null}
                <button
                  className="block w-full rounded px-2 py-1 text-left text-xs text-red-300 hover:bg-red-500/20"
                  onClick={() => onRemove(user.user_id)}
                >
                  Sunucudan cikar
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
