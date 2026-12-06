import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";
const rawBasePath = process.env.GITHUB_PAGES_BASE_PATH;
const basePath = isGithubPages
  ? rawBasePath === "root"
    ? ""
    : (rawBasePath ?? "/knowshan")
  : "";

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(isGithubPages
    ? {
        output: "export",
        basePath,
        assetPrefix: basePath,
        images: { unoptimized: true },
      }
    : {
        cacheComponents: true,
        partialPrefetching: true,
      }),
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_STATIC_MODE: isGithubPages ? "true" : "false",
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
