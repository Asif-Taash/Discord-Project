import type { CurrentUser } from "@/features/auth/auth-api";

export const PROFILE_UPDATED_EVENT = "profile:updated";

export type ProfileUpdatedDetail = Pick<
  CurrentUser,
  "id" | "username" | "email" | "avatar_url" | "banner_url" | "accent_color"
>;

export function dispatchProfileUpdated(detail: ProfileUpdatedDetail) {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent<ProfileUpdatedDetail>(PROFILE_UPDATED_EVENT, { detail }),
  );
}

export function onProfileUpdated(
  callback: (detail: ProfileUpdatedDetail) => void,
) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<ProfileUpdatedDetail>;
    if (!customEvent.detail) {
      return;
    }
    callback(customEvent.detail);
  };

  window.addEventListener(PROFILE_UPDATED_EVENT, handler as EventListener);
  return () => {
    window.removeEventListener(PROFILE_UPDATED_EVENT, handler as EventListener);
  };
}
