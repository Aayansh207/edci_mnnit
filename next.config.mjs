/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  webpack(config) {
    // PDF.js ships these two assets as minified ES modules. Preserve import.meta
    // by telling Next's minifier to skip a second pass over them.
    config.module.rules.push({
      test: /[\\/]pdfjs-dist[\\/]legacy[\\/]build[\\/]pdf(?:\.worker)?\.min\.mjs$/,
      type: "asset/resource",
      generator: {
        filename(_pathData, assetInfo) {
          assetInfo.minimized = true;
          return "static/media/[name].[contenthash:8][ext]";
        },
      },
    });
    return config;
  },
};

export default nextConfig;
