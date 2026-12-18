import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The chat workspace reads the session cookie and Supabase data at request
  // time. Cache Components would require an extra streaming shell for it.
  cacheComponents: false,
  allowedDevOrigins: ["192.168.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
