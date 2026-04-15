"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users, UserCircle, AlertCircle, Loader2 } from "lucide-react";

import {
  listPublicServers,
  joinServer,
  ServerDto,
} from "@/features/server/server-api";
import { useAppStore } from "@/store/app-store";

export default function DiscoverPage() {
  const router = useRouter();
  const setServers = useAppStore((s) => s.setServers);
  const setActiveServer = useAppStore((s) => s.setActiveServer);
  const currentServers = useAppStore((s) => s.servers);

  const [publicServers, setPublicServers] = useState<ServerDto[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joiningServerId, setJoiningServerId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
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
    const loadPublicServers = async (showLoader = false) => {
      if (showLoader) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const data = await listPublicServers(searchQuery || undefined);
        setPublicServers(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sunucular yüklenemedi");
      } finally {
        if (showLoader) {
          setIsLoading(false);
        }
      }
    };

    const timer = setTimeout(() => {
      void loadPublicServers(true);
    }, 300);

    const interval = window.setInterval(() => {
      void loadPublicServers(false);
    }, 8000);

    const handleFocusRefresh = () => {
      void loadPublicServers(false);
    };
    window.addEventListener("focus", handleFocusRefresh);

    return () => {
      clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocusRefresh);
    };
  }, [searchQuery]);

  const handleJoinServer = async (serverId: string) => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }

    setJoiningServerId(serverId);
    setJoinError(null);
    try {
      await joinServer(serverId);
      const serverToAdd = publicServers.find((s) => s.id === serverId);
      if (serverToAdd) {
        setServers([...currentServers, serverToAdd]);
        setActiveServer(serverId);
        router.push(`/server/${serverId}`);
      }
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Sunucuya katılırken hata oluştu",
      );
    } finally {
      setJoiningServerId(null);
    }
  };

  const isAlreadyMember = (serverId: string) => {
    return currentServers.some((s) => s.id === serverId);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">
            Sunucuları Keşfet
          </h1>
          <p className="text-slate-400">
            Toplulukla katıl ve yeni insanlarla bağlantı kur
          </p>
        </div>

        {/* Search Bar */}
        <div className="mb-8">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Sunucu ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-800 text-white placeholder-slate-500 rounded-lg border border-slate-700 focus:outline-none focus:border-blue-500 transition"
            />
          </div>
        </div>

        {/* Error Messages */}
        {error && (
          <div className="mb-6 p-4 bg-red-900/20 border border-red-800 rounded-lg flex items-center gap-2 text-red-300">
            <AlertCircle className="w-5 h-5" />
            {error}
          </div>
        )}

        {joinError && (
          <div className="mb-6 p-4 bg-red-900/20 border border-red-800 rounded-lg flex items-center gap-2 text-red-300">
            <AlertCircle className="w-5 h-5" />
            {joinError}
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
        )}

        {/* Empty State */}
        {!isLoading && publicServers.length === 0 && (
          <div className="text-center py-12">
            <div className="mb-4">
              <Search className="w-12 h-12 text-slate-600 mx-auto mb-2" />
            </div>
            <p className="text-slate-400">
              {searchQuery
                ? "Eşleşen sunucu bulunamadı"
                : "Henüz public sunucu yok"}
            </p>
          </div>
        )}

        {/* Server Grid */}
        {!isLoading && publicServers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {publicServers.map((server) => {
              const isMember = isAlreadyMember(server.id);
              const isJoining = joiningServerId === server.id;

              return (
                <div
                  key={server.id}
                  className="bg-slate-800 hover:bg-slate-750 border border-slate-700 rounded-lg overflow-hidden transition group"
                >
                  {/* Server Header */}
                  <div className="h-24 bg-gradient-to-r from-blue-600 to-purple-600 relative overflow-hidden">
                    <div className="absolute inset-0 opacity-0 group-hover:opacity-10 bg-white transition" />
                  </div>

                  {/* Content */}
                  <div className="p-4">
                    {/* Server Name */}
                    <h3 className="text-lg font-semibold text-white mb-1 truncate">
                      {server.name}
                    </h3>

                    {/* Description */}
                    {server.description && (
                      <p className="text-sm text-slate-400 mb-3 line-clamp-2">
                        {server.description}
                      </p>
                    )}

                    {/* Server Info - Placeholder for member count */}
                    <div className="flex items-center gap-4 text-sm text-slate-400 mb-4">
                      <div className="flex items-center gap-1">
                        <Users className="w-4 h-4" />
                        <span>Üyeleri görüntüle</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <UserCircle className="w-4 h-4" />
                        <span className="text-slate-300">Sahibi</span>
                      </div>
                    </div>

                    {/* Join Button */}
                    <button
                      onClick={() => handleJoinServer(server.id)}
                      disabled={isMember || isJoining}
                      className={`w-full py-2 px-3 rounded-lg font-medium transition ${
                        isMember
                          ? "bg-slate-700 text-slate-400 cursor-not-allowed"
                          : isJoining
                            ? "bg-blue-600 text-white"
                            : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                    >
                      {isJoining ? (
                        <span className="flex items-center justify-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Katılınıyor...
                        </span>
                      ) : isMember ? (
                        "Zaten üyemişin"
                      ) : (
                        "Katıl"
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
