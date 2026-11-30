import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pages are rendered per request: the root layout reads the visitor's
  // language (proxy header / cookie / Accept-Language) to set <html lang>
  // and pick the dictionary, so there is no flash of the wrong language.
};

export default nextConfig;
