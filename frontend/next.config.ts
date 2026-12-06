import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Extra hosts allowed to open the dev server (e.g. a phone on the LAN), comma separated.
  allowedDevOrigins: (process.env.ALLOWED_DEV_ORIGINS ?? "").split(",").filter(Boolean),
};

export default nextConfig;
