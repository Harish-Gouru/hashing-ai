import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Check for file changes every second. Needed for Docker on Windows.
  watchOptions: { pollIntervalMs: 1000 },
  // Uploaded PDFs can be up to 5 MB. The default limit is 1 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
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
