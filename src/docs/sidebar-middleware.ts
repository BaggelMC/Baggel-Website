import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { DOCS_PROJECTS, projectForPath } from "./projects";

/**
 * Narrows the sidebar to the project of the current page.
 * The sidebar config has one top-level group per entry in DOCS_PROJECTS,
 * in the same order.
 */
export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const project = projectForPath(context.url.pathname);
  if (!project) return;

  const group = route.sidebar[DOCS_PROJECTS.indexOf(project)];
  if (group?.type !== "group") return;
  route.sidebar = group.entries;

  // Previous / next links were computed from the full sidebar:
  // don't let them lead into another project.
  const { prev, next } = route.pagination;
  const leaves = (href?: string) => href && projectForPath(href) !== project;
  if (leaves(prev?.href)) route.pagination.prev = undefined;
  if (leaves(next?.href)) route.pagination.next = undefined;
});
