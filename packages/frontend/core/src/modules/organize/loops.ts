/**
 * Atlas: two devices can move folders into each other. No walk from the top
 * level reaches such a loop, so one of its folders counts as a top-level one.
 * Returns that folder, the same on every device, for a node in or below a
 * loop; null when the way up ends.
 */
export function findLoopHead(
  id: string,
  parentOf: (id: string) => string | null | undefined
): string | null {
  const path: string[] = [];
  let current: string | null | undefined = id;
  while (current) {
    const start = path.indexOf(current);
    if (start >= 0) return path.slice(start).sort()[0];
    path.push(current);
    current = parentOf(current);
  }
  return null;
}
