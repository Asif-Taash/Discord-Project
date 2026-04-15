"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  AlertCircle,
  LogOut,
  Sparkles,
  ArrowRight,
  Globe,
  Search,
  Users,
  UserCheck,
} from "lucide-react";

import {
  joinServer,
  listPublicServers,
  listServers,
  ServerDto,
} from "@/features/server/server-api";
import { logout } from "@/features/auth/auth-api";
import { ServerSidebar } from "@/components/server/server-sidebar";
import { useAppStore } from "@/store/app-store";

export default function DashboardPage() {
  const router = useRouter();
  const setServers = useAppStore((s) => s.setServers);
  const setActiveServer = useAppStore((s) => s.setActiveServer);
  const authUser = useAppStore((s) => s.authUser);

  const [memberServers, setMemberServers] = useState<ServerDto[]>([]);
  const [publicServers, setPublicServers] = useState<ServerDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joiningServerId, setJoiningServerId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);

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
    const loadServers = async (showLoader = false) => {
      if (showLoader) {
        setIsLoading(true);
      }
      try {
        setError(null);
        const publicList = await listPublicServers();
        const members = isAuthenticated ? await listServers() : [];

        setMemberServers(members);
        setPublicServers(publicList);
        setServers(members);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sunucular yüklenemedi");
      } finally {
        if (showLoader) {
          setIsLoading(false);
        }
      }
    };

    void loadServers(true);

    const interval = window.setInterval(() => {
      void loadServers(false);
    }, 8000);

    const handleFocusRefresh = () => {
      void loadServers(false);
    };
    window.addEventListener("focus", handleFocusRefresh);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocusRefresh);
    };
  }, [isAuthenticated, setServers]);

  const handleServerClick = (serverId: string) => {
    setActiveServer(serverId);
    router.push(`/server/${serverId}`);
  };

  const handleJoinServer = async (serverId: string) => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    setJoiningServerId(serverId);
    setJoinError(null);

    try {
      await joinServer(serverId);

      const joinedServer = publicServers.find((item) => item.id === serverId);
      if (joinedServer) {
        const updatedMembers = [...memberServers, joinedServer];
        setMemberServers(updatedMembers);
        setServers(updatedMembers);
      }

      setActiveServer(serverId);
      router.push(`/server/${serverId}`);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Sunucuya katılırken hata oluştu",
      );
    } finally {
      setJoiningServerId(null);
    }
  };

  const isMember = (serverId: string) => {
    return memberServers.some((server) => server.id === serverId);
  };

  const filteredPublicServers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return publicServers;
    }

    return publicServers.filter((server) => {
      const name = server.name.toLowerCase();
      const description = (server.description || "").toLowerCase();
      return name.includes(query) || description.includes(query);
    });
  }, [publicServers, searchQuery]);

  const joinedCount = memberServers.length;
  const discoverableCount = Math.max(publicServers.length - joinedCount, 0);

  const handleLogout = async () => {
    try {
      await logout();
      localStorage.removeItem("accessToken");
      router.push("/login");
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  return (
    <div className="relative flex h-[100dvh] min-h-[100dvh] w-full overflow-hidden bg-[var(--bg-main)] text-[var(--text-main)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(38,208,255,0.12),transparent_42%),radial-gradient(circle_at_bottom_right,rgba(19,241,201,0.08),transparent_38%)]" />
      <ServerSidebar />

      <main className="relative z-10 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 md:px-8">
          <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-white/10 bg-[var(--bg-elevated)]/70 p-4 shadow-[var(--shadow-panel)] backdrop-blur sm:mb-8 sm:flex-row sm:items-center sm:p-5">
            <div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">
                Dashboard
              </h1>
              <p className="text-sm text-[var(--text-muted)]">
                Hoşgeldiniz, {authUser?.username || "Misafir"}
              </p>
            </div>
            {isAuthenticated ? (
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-sm text-rose-200 transition hover:bg-rose-400/20 sm:px-4"
              >
                <LogOut className="h-4 w-4" />
                <span>Çıkış</span>
              </button>
            ) : null}
          </div>

          <section>
            <div className="mb-5 flex flex-col items-start justify-between gap-3 sm:mb-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-bold text-white sm:text-2xl">
                  Genel Açık Sunucular
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  {publicServers.length} sunucu listeleniyor
                </p>
              </div>
              <span className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[var(--bg-elevated)]/70 px-3 py-2 text-xs text-[var(--text-muted)] lg:inline-flex">
                <Sparkles className="h-4 w-4 text-cyan-200" />
                Katılmak istediğin sunucuyu doğrudan bu listeden aç
              </span>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-3 md:mb-6 md:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-2xl border border-cyan-300/25 bg-cyan-400/10 p-4">
                <div className="mb-1 flex items-center gap-2 text-cyan-100">
                  <Globe className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wide">
                    Toplam Public
                  </span>
                </div>
                <p className="text-2xl font-bold text-white">
                  {publicServers.length}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-300/25 bg-emerald-400/10 p-4">
                <div className="mb-1 flex items-center gap-2 text-emerald-100">
                  <UserCheck className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wide">
                    Üye Olduğun
                  </span>
                </div>
                <p className="text-2xl font-bold text-white">{joinedCount}</p>
              </div>
              <div className="rounded-2xl border border-indigo-300/25 bg-indigo-400/10 p-4 md:col-span-2 xl:col-span-1">
                <div className="mb-1 flex items-center gap-2 text-indigo-100">
                  <Users className="h-4 w-4" />
                  <span className="text-xs uppercase tracking-wide">
                    Katılabileceğin
                  </span>
                </div>
                <p className="text-2xl font-bold text-white">
                  {discoverableCount}
                </p>
              </div>
            </div>

            <div className="mb-5 md:mb-6">
              <label className="relative block">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Sunucu adına veya açıklamasına göre ara..."
                  className="w-full rounded-2xl border border-white/10 bg-[var(--bg-elevated)]/70 py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-[var(--text-muted)] focus:border-cyan-300/40 focus:ring-2 focus:ring-cyan-300/15"
                />
              </label>
            </div>

            {error && (
              <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-rose-200">
                <AlertCircle className="h-5 w-5" />
                {error}
              </div>
            )}

            {joinError && (
              <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-rose-200">
                <AlertCircle className="h-5 w-5" />
                {joinError}
              </div>
            )}

            {isLoading && (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-cyan-300" />
              </div>
            )}

            {!isLoading && publicServers.length === 0 && (
              <div className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)]/60 p-12 text-center">
                <Globe className="mx-auto mb-3 h-12 w-12 text-[var(--text-muted)]" />
                <p className="mb-2 text-[var(--text-muted)]">
                  Henüz genel açık sunucu görünmüyor
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Yeni oluşturulan public sunucular otomatik olarak burada
                  listelenir.
                </p>
              </div>
            )}

            {!isLoading &&
              publicServers.length > 0 &&
              filteredPublicServers.length === 0 && (
                <div className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)]/60 p-10 text-center">
                  <Search className="mx-auto mb-3 h-10 w-10 text-[var(--text-muted)]" />
                  <p className="mb-1 text-[var(--text-main)]">
                    Aramana uygun sunucu bulunamadı
                  </p>
                  <p className="text-sm text-[var(--text-muted)]">
                    Farklı bir anahtar kelime ile tekrar dene.
                  </p>
                </div>
              )}

            {!isLoading && filteredPublicServers.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredPublicServers.map((server) => (
                  <div
                    key={server.id}
                    className="group overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(18,28,45,0.92),rgba(12,20,34,0.92))] p-4 transition hover:-translate-y-0.5 hover:border-cyan-300/40 hover:shadow-[var(--shadow-panel)]"
                  >
                    <div className="relative -mx-4 -mt-4 mb-4 h-16 overflow-hidden rounded-t-2xl bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600">
                      <div className="absolute inset-0 opacity-0 transition group-hover:opacity-10 bg-white" />
                      <div className="absolute right-3 top-3 rounded-full border border-white/30 bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                        Public
                      </div>
                    </div>

                    <h3 className="mb-1 truncate text-lg font-semibold text-white">
                      {server.name}
                    </h3>

                    {server.description && (
                      <p className="mb-3 line-clamp-2 text-sm text-[var(--text-muted)]">
                        {server.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <span className="text-xs text-[var(--text-muted)]">
                        {isMember(server.id) ? "Zaten üyesin" : "Katılım açık"}
                      </span>
                      {isMember(server.id) ? (
                        <button
                          onClick={() => handleServerClick(server.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/35 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-100 transition hover:bg-cyan-400/20"
                        >
                          Sunucuya git
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          onClick={() => void handleJoinServer(server.id)}
                          disabled={joiningServerId === server.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/35 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-100 transition hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {joiningServerId === server.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Katılınıyor
                            </>
                          ) : (
                            "Katıl"
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
