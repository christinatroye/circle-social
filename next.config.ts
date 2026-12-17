import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  // /make shows the Host a Circle demo (public/make-demo). The old room maker stays in app/make.
  async redirects() {
    return [
      { source: "/first-moon", destination: "/wild-card", permanent: false },
      { source: "/first-moon/invite", destination: "/wild-card/invite", permanent: false },
    ];
  },
  async rewrites() {
    return { beforeFiles: [{ source: "/make", destination: "/make-demo/index.html" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
