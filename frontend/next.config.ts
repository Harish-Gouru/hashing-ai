import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Check for file changes every second. Needed for Docker on Windows.
  watchOptions: { pollIntervalMs: 1000 },
  cacheComponents: true,
  partialPrefetching: true,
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
