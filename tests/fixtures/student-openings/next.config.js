const path = require("node:path");

// Only the two real Openings pages are mounted. Playwright supplies the student API.
module.exports = {
  experimental: { externalDir: true },
  webpack(config) {
    config.resolve.alias["@"] = path.resolve(__dirname, "../../../src");
    return config;
  },
};
