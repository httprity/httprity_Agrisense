/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The persistent memory store and KB index are read/written at runtime from the
  // project root. Nothing here needs to be bundled specially, but we keep the
  // server external packages list explicit for clarity.
  experimental: {
    serverComponentsExternalPackages: [],
  },
};

export default nextConfig;
