import { env, toApiUrl } from "@/lib/env";

export function getUserInitials(
  name: string | null | undefined,
  fallback = "US",
): string {
  const normalized = (name || "").trim();
  if (!normalized) {
    return fallback;
  }

  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
  }

  return normalized.slice(0, 2).toUpperCase();
}

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getUserAvatarStyle(seed: string | null | undefined): {
  background: string;
  color: string;
} {
  const safeSeed = (seed || "default-user-seed").trim() || "default-user-seed";
  const hash = hashSeed(safeSeed);
  const hue = hash % 360;
  const hue2 = (hue + 42) % 360;

  return {
    background: `linear-gradient(135deg, hsl(${hue} 72% 58%), hsl(${hue2} 68% 48%))`,
    color: "#ffffff",
  };
}

export function resolveAvatarUrl(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }

  const backendOrigin = (() => {
    try {
      return new URL(toApiUrl(env.apiUrl)).origin;
    } catch {
      return null;
    }
  })();

  const apiPrefix = (() => {
    const normalized = toApiUrl(env.apiUrl).trim();
    if (!normalized) {
      return "";
    }

    try {
      const pathname = new URL(normalized).pathname.replace(/\/+$/, "");
      return pathname === "/api" ? "/api" : "";
    } catch {
      const relativePath = normalized.replace(/\/+$/, "");
      return relativePath === "/api" ? "/api" : "";
    }
  })();

  const mapMediaPath = (path: string): string => {
    if (apiPrefix) {
      const proxiedPath = `${apiPrefix}${path}`;
      return backendOrigin ? `${backendOrigin}${proxiedPath}` : proxiedPath;
    }

    if (backendOrigin) {
      return `${backendOrigin}${path}`;
    }

    return `/api${path}`;
  };

  if (trimmed.startsWith("/api/media/")) {
    return backendOrigin ? `${backendOrigin}${trimmed}` : trimmed;
  }

  if (trimmed.startsWith("/media/")) {
    return mapMediaPath(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.startsWith("/api/media/")) {
      if (backendOrigin) {
        return `${backendOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }

    if (parsed.pathname.startsWith("/media/")) {
      const mapped = mapMediaPath(parsed.pathname);
      return `${mapped}${parsed.search}${parsed.hash}`;
    }

    return trimmed;
  } catch {
    return trimmed;
  }
}
