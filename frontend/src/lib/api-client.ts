import { env, toApiUrl } from "@/lib/env";

interface TokenPair {
  access_token: string;
  refresh_token: string;
}

function buildHeaders(init?: RequestInit, token?: string | null): HeadersInit {
  const isFormDataBody =
    typeof FormData !== "undefined" && init?.body instanceof FormData;

  return {
    ...(isFormDataBody ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init?.headers ?? {}),
  };
}

async function performRequest(
  path: string,
  init?: RequestInit,
  token?: string | null,
): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const cache =
    init?.cache ??
    (method === "GET" || method === "HEAD" ? "no-store" : undefined);

  // API base is same-origin /api; request paths are normalized to /v1/*.
  const fullPath = path.startsWith("/api/")
    ? path.slice(4)
    : path.startsWith("/v1/")
      ? path
      : `/v1${path}`;

  return fetch(`${toApiUrl(env.apiUrl)}${fullPath}`, {
    ...init,
    cache,
    headers: buildHeaders(init, token),
  });
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") {
    return null;
  }

  const refreshToken = localStorage.getItem("refreshToken");
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await performRequest("/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      return null;
    }

    const tokenPair = (await response.json()) as TokenPair;
    localStorage.setItem("accessToken", tokenPair.access_token);
    localStorage.setItem("refreshToken", tokenPair.refresh_token);
    return tokenPair.access_token;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  let response: Response;
  try {
    response = await performRequest(path, init, token);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        `Ag/CORS hatasi: backend erisilemedi (${toApiUrl(env.apiUrl)})`,
      );
    }
    throw error;
  }

  if (response.status === 401 && !path.includes("/auth/refresh")) {
    const refreshedAccessToken = await tryRefreshAccessToken();
    if (refreshedAccessToken) {
      response = await performRequest(path, init, refreshedAccessToken);
    }
  }

  if (!response.ok) {
    const rawText = await response.text();
    let parsedDetail: string | null = null;

    try {
      const parsed = JSON.parse(rawText) as {
        detail?:
          | string
          | Array<{
              loc?: Array<string | number>;
              msg?: string;
              type?: string;
            }>;
      };

      if (typeof parsed.detail === "string") {
        parsedDetail = parsed.detail;
      } else if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
        const firstError = parsed.detail[0];
        const fieldPath = Array.isArray(firstError.loc)
          ? firstError.loc
              .filter((part) => part !== "body")
              .map((part) => String(part))
              .join(".")
          : "";
        const message = firstError.msg || "Validation error";
        parsedDetail = fieldPath ? `${fieldPath}: ${message}` : message;
      }
    } catch {
      // Keep fallback to rawText when response is not JSON.
    }

    if (parsedDetail) {
      throw new Error(parsedDetail);
    }

    throw new Error(rawText || `Request failed with status ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const responseText = await response.text();
  if (!responseText) {
    return undefined as T;
  }

  return JSON.parse(responseText) as T;
}
