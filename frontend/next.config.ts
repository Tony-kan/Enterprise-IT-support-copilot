import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Temporary, so the start page and the default incident can change later.
    return [
      { source: "/", destination: "/chat", permanent: false },
      // The workspace opens on the technician's first incident (sample data).
      { source: "/workspace", destination: "/workspace/INC-48213", permanent: false },
    ];
  },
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
