import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/racing",
        destination: "/",
        permanent: true,
      },
      {
        source: "/analyze",
        destination: "/racing/analyze",
        permanent: true,
      },
      {
        source: "/reports/backtest",
        destination: "/racing/reports",
        permanent: true,
      },
      {
        source: "/settings/v38",
        destination: "/racing/settings",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
