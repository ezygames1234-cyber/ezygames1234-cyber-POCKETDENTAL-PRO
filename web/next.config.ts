import type { NextConfig } from "next";

const desktopStandaloneBuild = process.env.POCKETDENTAL_DESKTOP_BUILD === "1";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(desktopStandaloneBuild ? { output: "standalone" as const } : {}),
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
