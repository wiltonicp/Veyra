export function formatProgress(progress?: number): string {
  if (progress == null) return "Not started";
  return `${Math.round(progress * 100)}% watched`;
}
