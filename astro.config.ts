import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { SITE } from "./src/config";

// SITE_URL (set in your host's environment) overrides `url` in src/config.ts.
export default defineConfig({
  site: process.env.SITE_URL ?? SITE.url,
  integrations: [sitemap({ filter: (page) => !page.includes("/playlist") })],
});
