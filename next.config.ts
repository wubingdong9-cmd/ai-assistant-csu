import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  // 如果你有 typescript 錯誤，也可以順便加上這段
  typescript: {
    ignoreBuildErrors: true,
  },
}
};

export default nextConfig;
