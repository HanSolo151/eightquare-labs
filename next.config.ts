import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The developer badge would sit on top of the navigation in the demo.
  ...(process.env.DEMO_LOGIN === "1" ? { devIndicators: false as const } : {}),
  /* config options here */
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  outputFileTracingIncludes: {
    "/api/stockfish/*": [
      "./node_modules/stockfish/bin/stockfish-19-lite-single.js",
      "./node_modules/stockfish/bin/stockfish-19-lite-single.wasm",
    ],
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
