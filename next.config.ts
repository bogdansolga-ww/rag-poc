import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  output: "standalone",
  reactCompiler: true,
  compiler: {
    removeConsole: isProd ? { exclude: ["error", "warn"] } : false,
  },
  experimental: {
    webpackBuildWorker: true,
    webpackMemoryOptimizations: true,
    serverMinification: true,
    serverSourceMaps: !isProd,
    turbopackMemoryLimit: 1024 * 1024 * 1024 * 4,
    turbopackSourceMaps: !isProd,
    turbopackMinify: true,
  },
};

export default nextConfig;
