export const env = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "/api",
  wsUrl: process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000",
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "Pulse Community",
  googleAuthUrl:
    process.env.NEXT_PUBLIC_GOOGLE_AUTH_URL ?? "/api/v1/auth/google/login",
};

export function toWebSocketUrl(value: string): string {
  const hasWindow = typeof window !== "undefined";
  const isSecureContext = hasWindow && window.location.protocol === "https:";
  const currentOrigin = hasWindow ? window.location.origin : "http://localhost";

  const isPrivateHost = (hostname: string): boolean => {
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".local") ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(hostname)
    );
  };

  const getSecureOrigin = (pathName: string, search: string): string => {
    if (!hasWindow) {
      return `${isSecureContext ? "wss" : "ws"}://${value}`;
    }

    return `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}${pathName}${search}`;
  };

  const baseUrl = hasWindow ? window.location.href : currentOrigin;

  let parsed: URL;
  try {
    parsed = new URL(value, baseUrl);
  } catch {
    if (value.startsWith("ws://") || value.startsWith("wss://")) {
      return isSecureContext ? value.replace(/^ws:/, "wss:") : value;
    }

    if (value.startsWith("https://")) {
      return value.replace(/^https:/, "wss:");
    }

    if (value.startsWith("http://")) {
      return value.replace(/^http:/, isSecureContext ? "wss:" : "ws:");
    }

    return `${isSecureContext ? "wss" : "ws"}://${value}`;
  }

  if (parsed.protocol === "ws:" || parsed.protocol === "wss:") {
    if (isSecureContext && isPrivateHost(parsed.hostname)) {
      return getSecureOrigin(parsed.pathname, parsed.search);
    }

    parsed.protocol = isSecureContext ? "wss:" : "ws:";
    return parsed.toString();
  }

  if (parsed.protocol === "http:" || parsed.protocol === "https:") {
    if (isSecureContext && isPrivateHost(parsed.hostname)) {
      return getSecureOrigin(parsed.pathname, parsed.search);
    }

    parsed.protocol = isSecureContext ? "wss:" : "ws:";
    return parsed.toString();
  }

  if (parsed.pathname || parsed.search) {
    return getSecureOrigin(parsed.pathname, parsed.search);
  }

  // In local/dev backends without TLS, protocol-less hosts should use ws.
  return `${isSecureContext ? "wss" : "ws"}://${value}`;
}

export function toApiUrl(value: string): string {
  const hasWindow = typeof window !== "undefined";
  const isSecureContext = hasWindow && window.location.protocol === "https:";
  const currentOrigin = hasWindow ? window.location.origin : "http://localhost";

  const isPrivateHost = (hostname: string): boolean => {
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".local") ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(hostname)
    );
  };

  let parsed: URL;
  try {
    parsed = new URL(value, currentOrigin);
  } catch {
    return value;
  }

  if (isSecureContext && isPrivateHost(parsed.hostname)) {
    return `${window.location.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
  }

  if (parsed.protocol === "http:" || parsed.protocol === "https:") {
    parsed.protocol = isSecureContext ? "https:" : "http:";
    return parsed.toString();
  }

  return parsed.toString();
}
