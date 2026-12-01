import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  transpilePackages: ["@tgdrive/client", "@tgdrive/ui"],
  webpack: (config) => {
    // Shared packages under ../packages have no node_modules of their own; resolve their
    // imports (react, lucide-react, …) from web/node_modules so there is a single copy.
    config.resolve.modules = [
      ...(config.resolve.modules ?? ["node_modules"]),
      path.resolve(__dirname, "node_modules"),
    ];
    return config;
  },
};

export default nextConfig;
