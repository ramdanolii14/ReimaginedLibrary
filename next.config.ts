import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["busboy", "pg"],
  allowedDevOrigins: ["192.168.0.16"],
};

export default nextConfig;
