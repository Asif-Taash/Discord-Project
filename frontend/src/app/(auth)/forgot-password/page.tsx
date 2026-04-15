"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { FormEvent, useState } from "react";

import { AuthLayout } from "@/components/auth/auth-layout";
import { forgotPassword, resetPassword } from "@/features/auth/auth-api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const submitForgot = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setIsRequesting(true);

    try {
      const response = await forgotPassword({ email });
      if (response.reset_token) {
        setToken(response.reset_token);
      }
      setMessage(response.detail);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Islem basarisiz");
    } finally {
      setIsRequesting(false);
    }
  };

  const submitReset = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setIsResetting(true);

    try {
      const response = await resetPassword({
        token,
        new_password: newPassword,
      });
      setMessage(response.detail);
      setNewPassword("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Sifre sifirlanamadi",
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <AuthLayout
      title="Sifremi Unuttum"
      subtitle="E-posta ile reset tokeni olustur ve yeni sifreni belirle."
    >
      <form onSubmit={submitForgot} className="space-y-4">
        <label className="block text-sm text-[var(--text-muted)]">
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 outline-none ring-cyan-300/0 transition focus:ring-2"
          />
        </label>
        <button
          type="submit"
          disabled={isRequesting}
          className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-300 px-4 py-2 font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isRequesting ? "Gonderiliyor..." : "Reset Token Olustur"}
        </button>
      </form>

      <form
        onSubmit={submitReset}
        className="mt-6 space-y-4 border-t border-white/10 pt-6"
      >
        <label className="block text-sm text-[var(--text-muted)]">
          Reset Token
          <input
            value={token}
            onChange={(event) => setToken(event.target.value)}
            required
            className="mt-1 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 outline-none ring-cyan-300/0 transition focus:ring-2"
          />
        </label>
        <label className="block text-sm text-[var(--text-muted)]">
          Yeni Sifre
          <div className="relative mt-1">
            <input
              type={showPassword ? "text" : "password"}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              className="w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 pr-10 outline-none ring-cyan-300/0 transition focus:ring-2"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute inset-y-0 right-2 grid place-items-center text-[var(--text-muted)] hover:text-[var(--text-main)]"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>
        <button
          type="submit"
          disabled={isResetting}
          className="w-full rounded-xl bg-cyan-300 px-4 py-2 font-semibold text-slate-900 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isResetting ? "Guncelleniyor..." : "Sifreyi Sifirla"}
        </button>
      </form>

      {message ? <p className="mt-4 text-sm text-cyan-200">{message}</p> : null}

      <p className="mt-4 text-xs text-[var(--text-muted)]">
        <Link href="/login" className="text-cyan-300 hover:text-cyan-200">
          Giris sayfasina don
        </Link>
      </p>
    </AuthLayout>
  );
}
