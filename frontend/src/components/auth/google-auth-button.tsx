"use client";

import { env } from "@/lib/env";

export function GoogleAuthButton({ mode }: { mode: "login" | "register" }) {
  const modeLabel = mode === "register" ? "kayit" : "giris";

  const handleGoogleAuth = () => {
    const baseUrl = env.googleAuthUrl.startsWith("/")
      ? new URL(env.googleAuthUrl, window.location.origin).toString()
      : env.googleAuthUrl;
    const connector = baseUrl.includes("?") ? "&" : "?";
    window.location.href = `${baseUrl}${connector}mode=${mode}`;
  };

  return (
    <button
      type="button"
      onClick={handleGoogleAuth}
      className="cursor-pointer flex w-full items-center justify-center gap-3 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
      aria-label={`Google ile ${modeLabel} yap`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path
          fill="#FFC107"
          d="M43.611 20.083H42V20H24v8h11.303C33.655 32.657 29.243 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.84 1.154 7.955 3.045l5.657-5.657C34.046 6.053 29.27 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
        />
        <path
          fill="#FF3D00"
          d="M6.306 14.691l6.571 4.819C14.655 16.108 18.961 13 24 13c3.059 0 5.84 1.154 7.955 3.045l5.657-5.657C34.046 6.053 29.27 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
        />
        <path
          fill="#4CAF50"
          d="M24 44c5.168 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.147 35.091 26.715 36 24 36c-5.221 0-9.619-3.316-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
        />
        <path
          fill="#1976D2"
          d="M43.611 20.083H42V20H24v8h11.303a12.06 12.06 0 01-4.084 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
        />
      </svg>
      <span>Google ile devam et</span>
    </button>
  );
}
