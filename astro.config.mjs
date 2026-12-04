// @ts-check
import { defineConfig } from "astro/config";

import { imagetools } from "vite-imagetools";

import tailwindcss from "@tailwindcss/vite";

import sitemap from "@astrojs/sitemap";

import react from "@astrojs/react";

import starlight from "@astrojs/starlight";
import starlightLinksValidator from "starlight-links-validator";

import { fileURLToPath } from "node:url";

import { DOCS_PROJECTS } from "./src/docs/projects";

/** @param {string} p */
const fromRoot = (p) =>
  fileURLToPath(new URL(p, import.meta.url)).replace(/\\/g, "/");

// https://astro.build/config
export default defineConfig({
  output: "static",
  vite: {
    plugins: [imagetools(), tailwindcss()],
    resolve: {
      alias: {
        "@scripts": fromRoot("./src/scripts"),
        "@assets": fromRoot("./src/assets"),
      },
      dedupe: ["three"],
    },
  },

  site: "https://baggel.de",
  compressHTML: true,
  integrations: [
    sitemap(),
    react(),
    starlight({
      title: "Baggel",
      favicon: "favicon.ico",
      logo: {
        src: "./src/assets/logo.png",
      },
      customCss: ["./src/styles/docs-theme.css"],
      locales: {
        root: {
          label: "English",
          lang: "en",
        },
        de: {
          label: "Deutsch",
          lang: "de",
        },
      },
      defaultLocale: "root",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/BaggelMC",
        },
        {
          icon: "discord",
          label: "Discord",
          href: "https://discord.gg/p8wBMZXAfb",
        },
      ],

      // One sidebar group per project; docs/sidebar-middleware.ts then shows
      // only the group of the project that is being read.
      sidebar: DOCS_PROJECTS.map(({ label, directory }) => ({
        label,
        items: [{ autogenerate: { directory } }],
      })),
      routeMiddleware: "./src/docs/sidebar-middleware.ts",
      components: {
        Sidebar: "./src/components/docs/Sidebar.astro",
      },

      plugins: [starlightLinksValidator()],
    }),
  ],
});
