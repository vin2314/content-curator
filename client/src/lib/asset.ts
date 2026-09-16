/** Prefix public assets for GitHub Pages base path. */
export function asset(path: string): string {
  const clean = path.replace(/^\//, "");
  return `${import.meta.env.BASE_URL}${clean}`;
}

export const isStaticDemo = import.meta.env.VITE_STATIC_DEMO === "true";
