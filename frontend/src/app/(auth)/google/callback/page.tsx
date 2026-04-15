"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function GoogleCallbackLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] px-6 text-center text-[var(--text-main)]">
      <div>
        <p className="text-lg font-semibold">Google hesabi dogrulaniyor...</p>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Lutfen bekleyin, yonlendiriliyorsunuz.
        </p>
      </div>
    </div>
  );
}

function GoogleCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const accessToken = searchParams.get("access_token");
    const refreshToken = searchParams.get("refresh_token");

    if (!accessToken || !refreshToken) {
      router.replace("/login?error=google_giris_basarisiz");
      return;
    }

    localStorage.setItem("accessToken", accessToken);
    localStorage.setItem("refreshToken", refreshToken);
    router.replace("/dashboard");
  }, [router, searchParams]);

  return <GoogleCallbackLoading />;
}

export default function GoogleCallbackPage() {
  return (
    <Suspense fallback={<GoogleCallbackLoading />}>
      <GoogleCallbackContent />
    </Suspense>
  );
}
