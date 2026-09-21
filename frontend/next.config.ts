import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const DEV_BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8080/api/v1";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async rewrites() {
    if (!isDev) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${DEV_BACKEND_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;
