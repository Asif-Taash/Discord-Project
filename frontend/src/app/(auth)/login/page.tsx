import Link from "next/link";

import { AuthLayout } from "@/components/auth/auth-layout";
import { LoginForm } from "@/components/auth/login-form";

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  google_iptal: "Google giris islemi iptal edildi.",
  google_eksik_parametre: "Google girisinde eksik parametre alindi.",
  google_giris_basarisiz: "Google ile giris sirasinda bir hata olustu.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const errorKey = resolvedSearchParams.error || "";
  const googleError = GOOGLE_ERROR_MESSAGES[errorKey];

  return (
    <AuthLayout
      title="Hos geldin"
      subtitle="Hesabina guvenli bir sekilde giris yaparak devam et."
    >
      {googleError ? (
        <p className="mb-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {googleError}
        </p>
      ) : null}
      <LoginForm />
      <p className="mt-4 text-xs text-[var(--text-muted)]">
        Hesabin yok mu?{" "}
        <Link href="/register" className="text-cyan-300 hover:text-cyan-200">
          Hemen olustur
        </Link>
      </p>
    </AuthLayout>
  );
}
