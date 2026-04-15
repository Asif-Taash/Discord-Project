import { apiFetch } from "@/lib/api-client";

interface LoginPayload {
  email: string;
  password: string;
}

interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

interface TokenPair {
  access_token: string;
  refresh_token: string;
}

interface ForgotPasswordResponse {
  detail: string;
  reset_token?: string;
}

export interface CurrentUser {
  id: string;
  username: string;
  email: string;
  avatar_url?: string | null;
  banner_url?: string | null;
  accent_color?: string | null;
  is_active: boolean;
  created_at: string;
}

export function login(payload: LoginPayload) {
  return apiFetch<TokenPair>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function register(payload: RegisterPayload) {
  return apiFetch<{ id: string; username: string; email: string }>(
    "/auth/register",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function logout() {
  // Clear token from localStorage
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  return Promise.resolve();
}

export function forgotPassword(payload: { email: string }) {
  return apiFetch<ForgotPasswordResponse>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function resetPassword(payload: {
  token: string;
  new_password: string;
}) {
  return apiFetch<{ detail: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteMyAccount() {
  return apiFetch<{ detail: string }>("/users/me", {
    method: "DELETE",
  });
}

export function getCurrentUser() {
  return apiFetch<CurrentUser>("/users/me");
}

export function updateMyProfile(payload: {
  username?: string;
  avatar_url?: string | null;
  banner_url?: string | null;
  accent_color?: string | null;
}) {
  return apiFetch<CurrentUser>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function uploadMyAvatar(file: File) {
  const formData = new FormData();
  formData.append("file", file);

  return apiFetch<{ avatar_url: string }>("/users/me/avatar", {
    method: "POST",
    body: formData,
  });
}

export function changeMyPassword(payload: {
  current_password: string;
  new_password: string;
}) {
  return apiFetch<void>("/users/me/password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
