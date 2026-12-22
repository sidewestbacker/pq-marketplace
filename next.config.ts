import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    return [{ source: "/mint/v1/:path*", destination: "/v1/:path*" }];
  },
};

export default nextConfig;
