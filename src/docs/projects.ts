/**
 * Every project that has its own documentation.
 *
 * To add one:
 *   1. Put its pages in src/content/docs/<directory>/ (German: docs/de/<directory>/)
 *   2. Add an entry below, and its icon in components/docs/ProjectSwitcher.astro.
 *
 * This file is also read by astro.config.mjs, so keep asset imports out of it.
 */

export interface DocsProject {
  /** Folder inside src/content/docs/ */
  directory: string;
  /** First URL segment of its docs (the folder name, lowercased) */
  slug: string;
  label: string;
  description: { en: string; de: string };
}

export const DOCS_PROJECTS = [
  {
    directory: "Core",
    slug: "core",
    label: "BuildMC Core",
    description: { en: "SMP all-in-one plugin", de: "All-in-one SMP-Plugin" },
  },
  {
    directory: "SeedGuard",
    slug: "seedguard",
    label: "SeedGuard",
    description: { en: "World seed protection", de: "Schutz für den World-Seed" },
  },
] as const satisfies readonly DocsProject[];

export type DocsSlug = (typeof DOCS_PROJECTS)[number]["slug"];

/** Finds the project a docs pathname belongs to, with or without locale prefix. */
export const projectForPath = (pathname: string) => {
  const [first, second] = pathname.split("/").filter(Boolean);
  const segment = first === "de" ? second : first;
  return DOCS_PROJECTS.find((p) => p.slug === segment);
};
