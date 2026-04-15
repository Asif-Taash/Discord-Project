"use client";

import {
  changeMyPassword,
  deleteMyAccount,
  getCurrentUser,
  uploadMyAvatar,
  updateMyProfile,
} from "@/features/auth/auth-api";
import {
  getUserAvatarStyle,
  getUserInitials,
  resolveAvatarUrl,
} from "@/lib/avatar";
import { dispatchProfileUpdated } from "@/lib/profile-events";
import { useAppStore } from "@/store/app-store";
import {
  ArrowLeft,
  Eye,
  KeyRound,
  LogOut,
  Shield,
  Trash2,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

export default function SettingsPage() {
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [isPasswordSaving, setIsPasswordSaving] = useState(false);
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [profile, setProfile] = useState<{
    username: string;
    email: string;
    avatar_url: string | null;
    banner_url: string | null;
    accent_color: string | null;
  } | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [avatarDraftUrl, setAvatarDraftUrl] = useState<string | null>(null);
  const [avatarDraftFile, setAvatarDraftFile] = useState<File | null>(null);
  const [currentPasswordInput, setCurrentPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();
  const setAuthUser = useAppStore((state) => state.setAuthUser);

  useEffect(() => {
    const loadProfile = async () => {
      setProfileError(null);
      try {
        const user = await getCurrentUser();
        const nextAccent = user.accent_color || "#5865f2";
        setProfile({
          username: user.username,
          email: user.email,
          avatar_url: user.avatar_url || null,
          banner_url: user.banner_url || null,
          accent_color: nextAccent,
        });
        setUsernameInput(user.username);
        setAvatarDraftUrl(user.avatar_url || null);
        setAvatarDraftFile(null);
        setAuthUser({
          id: user.id,
          username: user.username,
          avatarUrl: user.avatar_url || undefined,
        });
      } catch (error) {
        setProfileError(
          error instanceof Error ? error.message : "Profil bilgileri alinamadi",
        );
      }
    };

    void loadProfile();
  }, [setAuthUser]);

  useEffect(() => {
    return () => {
      if (avatarDraftUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(avatarDraftUrl);
      }
    };
  }, [avatarDraftUrl]);

  const logout = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    router.replace("/login");
  };

  const deleteAccount = async () => {
    const confirmed = window.confirm(
      "Hesabini kalici olarak silmek istiyor musun?",
    );
    if (!confirmed) return;

    setDeleteMessage(null);
    setIsDeleting(true);

    try {
      await deleteMyAccount();
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      router.replace("/login");
    } catch (error) {
      setDeleteMessage(
        error instanceof Error ? error.message : "Hesap silinemedi",
      );
      setIsDeleting(false);
    }
  };

  const onPickAvatar = () => {
    avatarInputRef.current?.click();
  };

  const handleAvatarFile = (file: File | null) => {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setProfileMessage("Lutfen bir resim dosyasi sec.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setProfileMessage("Avatar boyutu en fazla 5MB olabilir.");
      return;
    }

    if (avatarDraftUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(avatarDraftUrl);
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatarDraftUrl(previewUrl);
    setAvatarDraftFile(file);
    setProfileMessage(null);
  };

  const saveProfile = async () => {
    const nextUsername = usernameInput.trim();
    if (nextUsername.length < 3) {
      setProfileMessage("Kullanici adi en az 3 karakter olmali.");
      return;
    }

    setProfileMessage(null);
    setIsProfileSaving(true);
    try {
      let nextAvatarUrl = profile?.avatar_url || null;
      if (avatarDraftFile) {
        const uploadResult = await uploadMyAvatar(avatarDraftFile);
        nextAvatarUrl = uploadResult.avatar_url;
      }

      const updated = await updateMyProfile({
        username: nextUsername,
        avatar_url: nextAvatarUrl,
      });

      setProfile({
        username: updated.username,
        email: updated.email,
        avatar_url: updated.avatar_url || null,
        banner_url: updated.banner_url || null,
        accent_color: updated.accent_color || null,
      });
      setUsernameInput(updated.username);
      if (avatarDraftUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(avatarDraftUrl);
      }
      setAvatarDraftUrl(updated.avatar_url || null);
      setAvatarDraftFile(null);
      setAuthUser({
        id: updated.id,
        username: updated.username,
        avatarUrl: updated.avatar_url || undefined,
      });
      dispatchProfileUpdated({
        id: updated.id,
        username: updated.username,
        email: updated.email,
        avatar_url: updated.avatar_url || null,
        banner_url: updated.banner_url || null,
        accent_color: updated.accent_color || null,
      });
      setProfileMessage("Profil bilgileri guncellendi.");
    } catch (error) {
      setProfileMessage(
        error instanceof Error ? error.message : "Profil guncellenemedi",
      );
    } finally {
      setIsProfileSaving(false);
    }
  };

  const savePassword = async () => {
    if (newPasswordInput.length < 6) {
      setPasswordError("Yeni sifre en az 6 karakter olmali.");
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordError("Yeni sifreler birbiriyle eslesmiyor.");
      return;
    }

    setPasswordError(null);
    setPasswordMessage(null);
    setIsPasswordSaving(true);
    try {
      await changeMyPassword({
        current_password: currentPasswordInput,
        new_password: newPasswordInput,
      });
      setCurrentPasswordInput("");
      setNewPasswordInput("");
      setConfirmPasswordInput("");
      setPasswordMessage("Sifren basariyla guncellendi.");
      setIsPasswordDialogOpen(false);
    } catch (error) {
      setPasswordError(
        error instanceof Error ? error.message : "Sifre guncellenemedi",
      );
    } finally {
      setIsPasswordSaving(false);
    }
  };

  const previewStyle = useMemo(
    () => ({
      borderColor: profile?.accent_color || "#5865f2",
      boxShadow: `0 0 0 1px ${profile?.accent_color || "#5865f2"}33, 0 24px 80px rgba(0,0,0,0.45)`,
    }),
    [profile?.accent_color],
  );

  const bannerStyle = profile?.banner_url
    ? { backgroundImage: `url(${profile.banner_url})`, backgroundSize: "cover" }
    : {
        backgroundImage:
          "linear-gradient(135deg, rgba(88,101,242,0.95), rgba(27,147,255,0.78) 45%, rgba(34,197,94,0.58))",
      };

  const avatarDisplay = resolveAvatarUrl(avatarDraftUrl || profile?.avatar_url);

  return (
    <section className="min-h-screen bg-[radial-gradient(circle_at_top,_#0f2b46_0%,_#061224_45%,_#040b18_100%)] px-4 py-8 text-[var(--text-main)] sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <div
          className="overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(145deg,rgba(10,27,44,0.92),rgba(6,16,32,0.88))] shadow-[0_20px_70px_rgba(0,0,0,0.45)] backdrop-blur"
          style={previewStyle}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft size={16} />
              Geri
            </button>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-cyan-100">
              <Eye className="h-3.5 w-3.5" />
              Profile
            </span>
          </div>

          <div
            className="relative h-44 border-b border-white/10"
            style={bannerStyle}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
            <button
              type="button"
              onClick={onPickAvatar}
              title="Fotografi degistir"
              className="group absolute -bottom-12 left-5 h-24 w-24 min-h-24 min-w-24 max-h-24 max-w-24 shrink-0 aspect-square overflow-hidden rounded-3xl border-4 border-[var(--bg-main)] bg-slate-800 shadow-xl transition hover:brightness-110"
              style={
                profile?.accent_color
                  ? { boxShadow: `0 0 0 2px ${profile.accent_color}` }
                  : undefined
              }
            >
              {avatarDisplay ? (
                <img
                  src={avatarDisplay}
                  alt="Profil fotografi"
                  className="block h-full w-full object-cover"
                />
              ) : (
                <div
                  className="grid h-full w-full place-items-center text-2xl font-bold text-white"
                  style={getUserAvatarStyle(
                    profile?.username || usernameInput || "profile",
                  )}
                >
                  {getUserInitials(profile?.username || usernameInput || "PR")}
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 hidden items-end justify-center bg-black/35 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/90 group-hover:flex">
                Yukle
              </div>
            </button>
          </div>

          <div className="px-5 pb-5 pt-16">
            <div className="flex items-start gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  {profile?.username || "Kullanici"}
                </h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  {profile?.email || ""}
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[var(--bg-soft)]/80 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  Kullanici
                </p>
                <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-cyan-100">
                  <UserRound size={14} className="text-cyan-200" />
                  Kullanici adini duzenle
                </p>
                <input
                  value={usernameInput}
                  onChange={(event) => setUsernameInput(event.target.value)}
                  maxLength={32}
                  className="mt-3 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none focus:border-cyan-300/40"
                  placeholder="Kullanici adin"
                />
              </div>
              <div className="rounded-2xl border border-white/10 bg-[var(--bg-soft)]/80 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  Email
                </p>
                <p className="mt-2 truncate text-base font-semibold text-white">
                  {profile?.email || "-"}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  handleAvatarFile(event.target.files?.[0] ?? null);
                  event.currentTarget.value = "";
                }}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isProfileSaving}
                  onClick={() => void saveProfile()}
                  className="rounded-xl bg-cyan-400/85 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-cyan-400 disabled:opacity-60"
                >
                  {isProfileSaving ? "Kaydediliyor..." : "Profili Kaydet"}
                </button>
              </div>

              {profileMessage ? (
                <p className="mt-3 text-sm text-cyan-100">{profileMessage}</p>
              ) : null}
            </div>

            {profileError ? (
              <p className="mt-3 text-sm text-rose-200">{profileError}</p>
            ) : null}
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/10 bg-[linear-gradient(145deg,rgba(10,27,44,0.92),rgba(6,16,32,0.88))] p-6 shadow-[0_20px_70px_rgba(0,0,0,0.45)] backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-200">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-white">
                Sifre Degistir
              </h2>
              <p className="text-sm text-[var(--text-muted)]">
                Butona tiklayinca sifre degistirme penceresi acilir.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setIsPasswordDialogOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-400/85 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-emerald-400"
            >
              <KeyRound className="h-4 w-4" />
              Sifre Degistir
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-400 px-4 py-2 font-semibold text-slate-900 transition hover:brightness-110"
            >
              <LogOut size={16} />
              Cikis Yap
            </button>
            <button
              type="button"
              onClick={deleteAccount}
              disabled={isDeleting}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-300/40 bg-rose-500/20 px-4 py-2 font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <Trash2 size={16} />
              {isDeleting ? "Siliniyor..." : "Hesabi Kalici Olarak Sil"}
            </button>
          </div>

          {passwordMessage ? (
            <p className="mt-3 text-sm text-emerald-200">{passwordMessage}</p>
          ) : null}
          {passwordError ? (
            <p className="mt-3 text-sm text-rose-200">{passwordError}</p>
          ) : null}
          {deleteMessage ? (
            <p className="mt-3 text-sm text-rose-200">{deleteMessage}</p>
          ) : null}
        </div>
      </div>

      {isPasswordDialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[2rem] border border-white/10 bg-[linear-gradient(145deg,rgba(10,27,44,0.96),rgba(6,16,32,0.96))] p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold text-white">
                  Sifre Degistir
                </h3>
                <p className="text-sm text-[var(--text-muted)]">
                  Mevcut sifreni ve yeni sifreni gir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordDialogOpen(false)}
                className="rounded-full border border-white/10 bg-white/5 p-2 text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white"
                aria-label="Kapat"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-3">
              <label className="text-sm text-[var(--text-muted)]">
                Mevcut Sifre
                <input
                  type="password"
                  value={currentPasswordInput}
                  onChange={(event) =>
                    setCurrentPasswordInput(event.target.value)
                  }
                  className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>

              <label className="text-sm text-[var(--text-muted)]">
                Yeni Sifre
                <input
                  type="password"
                  value={newPasswordInput}
                  onChange={(event) => setNewPasswordInput(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>

              <label className="text-sm text-[var(--text-muted)]">
                Yeni Sifre (Tekrar)
                <input
                  type="password"
                  value={confirmPasswordInput}
                  onChange={(event) =>
                    setConfirmPasswordInput(event.target.value)
                  }
                  className="mt-2 w-full rounded-xl border border-white/10 bg-[var(--bg-soft)] px-3 py-2 text-sm text-white outline-none focus:border-cyan-300/40"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordDialogOpen(false)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-sm text-[var(--text-muted)] transition hover:bg-white/5 hover:text-white"
                >
                  Vazgec
                </button>
                <button
                  type="button"
                  disabled={isPasswordSaving}
                  onClick={() => void savePassword()}
                  className="rounded-xl bg-emerald-400/85 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {isPasswordSaving ? "Guncelleniyor..." : "Sifreyi Guncelle"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
