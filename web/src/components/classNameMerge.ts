/**
 * Minimal class-name joiner (dependency-free replacement for clsx/tailwind-merge).
 * Joins truthy classes with spaces. Duplicate utilities are not de-duplicated —
 * callers should order variants intentionally (last wins in Tailwind).
 */
export function classNameMerge(classes: string[]): string {
  return classes.filter(Boolean).join(" ");
}
