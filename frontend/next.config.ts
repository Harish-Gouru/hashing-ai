import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Production build: a small server with only the files it needs (for Docker).
  output: "standalone",
  // Check for file changes every second. Needed for Docker on Windows.
  watchOptions: { pollIntervalMs: 1000 },
  // Uploaded PDFs can be up to 5 MB. The default limit is 1 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // The small Next.js button (only while developing) must not cover the sidebar.
  devIndicators: { position: "bottom-right" },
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
