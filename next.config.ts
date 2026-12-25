import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Type errors must fail the build — CI runs `tsc --noEmit` as the gate,
  // and swallowing errors here would let broken code reach production.
  typescript: {
    ignoreBuildErrors: false,
  },
  // Strict mode surfaces double-render and effect-cleanup bugs in dev.
  reactStrictMode: true,
  allowedDevOrigins: ["*.space-z.ai"],
};

export default nextConfig;
