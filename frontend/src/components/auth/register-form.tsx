"use client";

import { login, register } from "@/features/auth/auth-api";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { GoogleAuthButton } from "@/components/auth/google-auth-button";

export function RegisterForm() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await register({ username, email, password });
      const tokenPair = await login({ email, password });
      localStorage.setItem("accessToken", tokenPair.access_token);
      localStorage.setItem("refreshToken", tokenPair.refresh_token);
      router.push("/dashboard");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Kayit olusturulamadi";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm text-[var(--text-muted)]">
        Kullanici adi
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 outline-none ring-cyan-300/0 transition focus:ring-2"
        />
      </label>
      <label className="block text-sm text-[var(--text-muted)]">
        E-posta
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          type="email"
          className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 outline-none ring-cyan-300/0 transition focus:ring-2"
        />
      </label>
      <label className="block text-sm text-[var(--text-muted)]">
        Sifre
        <div className="relative mt-1">
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            type={showPassword ? "text" : "password"}
            className="w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 pr-10 outline-none ring-cyan-300/0 transition focus:ring-2"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-2 grid place-items-center text-[var(--text-muted)] hover:text-[var(--text-main)]"
            aria-label={showPassword ? "Sifreyi gizle" : "Sifreyi goster"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </label>
      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isSubmitting ? "Hesap olusturuluyor..." : "Hesap Olustur"}
      </button>

      <div className="relative py-1">
        <div className="h-px w-full bg-white/10" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[var(--bg-elevated)] px-2 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          veya
        </span>
      </div>

      <GoogleAuthButton mode="register" />
    </form>
  );
}
