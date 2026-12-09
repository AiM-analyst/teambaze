/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Per-instance build dir so parallel dev servers (different ports/roles)
  // never share .next.
  distDir: process.env.TB_DIST_DIR || ".next",
  // Workspace packages ship untranspiled TS; compile them here.
  transpilePackages: ["@teambaze/ui", "@teambaze/auth", "@teambaze/database", "@teambaze/notifications"],
  webpack: (config) => {
    // Database/auth packages use Node ESM-style `./x.js` imports pointing at
    // `./x.ts` sources (required for tsx/drizzle). Map them for webpack.
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js", ".jsx"],
    };
    return config;
  },
};

export default nextConfig;
