import type { NextConfig } from "next";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  output: "standalone",
  // Hide the dev-only "N" badge: in either bottom corner it covered app UI
  // (the sidebar user menu, or the sticky Save button). Errors still show.
  devIndicators: false,
  // The app's version (the desktop installer's), shown under the user in the sidebar.
  env: { NEXT_PUBLIC_APP_VERSION: packageJson.version },
};

export default nextConfig;
