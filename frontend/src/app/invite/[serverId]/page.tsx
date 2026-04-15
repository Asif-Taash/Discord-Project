"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Lock, Server } from "lucide-react";

import {
  joinServer,
  listPublicServers,
  listServers,
  type ServerDto,
} from "@/features/server/server-api";
import { useAppStore } from "@/store/app-store";

type LoadState = "loading" | "ready" | "error";

function readServerId(param: string | string[] | undefined): string {
  if (Array.isArray(param)) {
    return param[0] ?? "";
  }
  return param ?? "";
}

export default function InvitePage() {
  const params = useParams();
  const router = useRouter();
  const setServers = useAppStore((s) => s.setServers);
  const setActiveServer = useAppStore((s) => s.setActiveServer);

  const serverId = useMemo(
    () => readServerId(params.serverId as string | string[] | undefined),
    [params.serverId],
  );

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [server, setServer] = useState<ServerDto | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isMember, setIsMember] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;

    const loadInvite = async () => {
      if (!serverId.trim()) {
        setLoadState("error");
        setMessage("Davet baglantisi eksik veya hatali.");
        return;
      }

      setLoadState("loading");
      setMessage(null);

      const hasToken = Boolean(localStorage.getItem("accessToken"));
      setIsAuthenticated(hasToken);

      try {
        const [publicServers, memberServers] = await Promise.all([
          listPublicServers(),
          hasToken ? listServers() : Promise.resolve([] as ServerDto[]),
        ]);

        if (disposed) {
          return;
        }

        const memberServer =
          memberServers.find((item) => item.id === serverId) ?? null;
        const publicServer =
          publicServers.find((item) => item.id === serverId) ?? null;

        setServer(memberServer ?? publicServer);
        setIsMember(Boolean(memberServer));
        if (hasToken) {
          setServers(memberServers);
        }
        setLoadState("ready");
      } catch (error) {
        if (disposed) {
          return;
        }

        setLoadState("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Davet bilgileri yuklenemedi.",
        );
      }
    };

    void loadInvite();

    return () => {
      disposed = true;
    };
  }, [serverId, setServers]);

  const openServer = () => {
    setActiveServer(serverId);
    router.push(`/server/${serverId}`);
  };

  const handleJoin = async () => {
    if (!isAuthenticated) {
      setMessage("Katılmak icin once giris yapmalisin.");
      return;
    }

    setIsJoining(true);
    setMessage(null);

    try {
      await joinServer(serverId);
      const memberServers = await listServers();
      setServers(memberServers);
      setActiveServer(serverId);
      router.push(`/server/${serverId}`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Sunucuya katilirken bir hata olustu.",
      );
    } finally {
      setIsJoining(false);
    }
  };

  const title = server?.name ?? "Sunucu daveti";
  const description =
    server?.description ??
    "Bu davet baglantisi bir sunucuya katilman icin olusturuldu.";

  return (
    <main className="min-h-screen bg-[var(--bg-main)] px-4 py-10 text-[var(--text-main)]">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-lg items-center justify-center">
        <section className="w-full rounded-2xl border border-white/10 bg-[var(--bg-elevated)]/90 p-6 shadow-[var(--shadow-panel)]">
          <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-cyan-300/25 bg-cyan-400/10 text-cyan-100">
            <Server className="h-8 w-8" />
          </div>

          {loadState === "loading" ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-cyan-200" />
              <p className="text-sm text-[var(--text-muted)]">
                Davet bilgileri yukleniyor...
              </p>
            </div>
          ) : (
            <>
              <div className="text-center">
                <p className="mb-2 text-xs uppercase tracking-[0.2em] text-cyan-100">
                  Davet baglantisi
                </p>
                <h1 className="text-2xl font-bold text-white">{title}</h1>
                <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
                  {description}
                </p>
              </div>

              {!server && loadState === "ready" ? (
                <div className="mt-5 flex gap-3 rounded-xl border border-amber-300/25 bg-amber-400/10 p-3 text-sm text-amber-100">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Bu sunucu herkese acik listede bulunamadi. Ozel sunucular
                    icin gercek davet kodu sistemi henuz ekli degil.
                  </p>
                </div>
              ) : null}

              {message ? (
                <div className="mt-5 flex gap-3 rounded-xl border border-rose-300/25 bg-rose-400/10 p-3 text-sm text-rose-100">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{message}</p>
                </div>
              ) : null}

              <div className="mt-6 flex flex-col gap-3">
                {isMember ? (
                  <button
                    type="button"
                    onClick={openServer}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-400"
                  >
                    Sunucuya git
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => void handleJoin()}
                    disabled={isJoining || !server}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {isJoining ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                    Sunucuya katil
                  </button>
                ) : (
                  <Link
                    href={`/login?next=/invite/${encodeURIComponent(serverId)}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-400"
                  >
                    Giris yap ve devam et
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}

                <Link
                  href="/dashboard"
                  className="rounded-xl border border-white/10 px-4 py-3 text-center text-sm font-semibold text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
                >
                  Ana sayfaya don
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
