"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { ActiveVoiceBar } from "@/components/voice/ActiveVoiceBar";
import { VoiceAudioRenderer } from "@/components/voice/VoiceAudioRenderer";
import { VoiceProvider } from "@/components/voice/VoiceProvider";
import { env, toWebSocketUrl } from "@/lib/env";

export default function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const canAccessAsGuest = pathname === "/dashboard";

    if (!token && !canAccessAsGuest) {
      router.replace("/login");
    }
  }, [pathname, router]);

  useEffect(() => {
    const accessToken = localStorage.getItem("accessToken");
    if (!accessToken) {
      return;
    }

    const socket = new WebSocket(
      `${toWebSocketUrl(env.wsUrl)}/ws/presence?access_token=${encodeURIComponent(accessToken)}`,
    );

    return () => {
      socket.close();
    };
  }, []);

  return (
    <VoiceProvider>
      {children}
      <VoiceAudioRenderer />
      <ActiveVoiceBar />
    </VoiceProvider>
  );
}
