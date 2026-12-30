/**
 * Lifts a doc with the typed title above all docs that only contain the words,
 * and right below it the docs whose title starts with them.
 */
export function titleScore(title: unknown, query: string) {
  if (typeof title !== 'string') return 0;
  const typed = query.trim().toLowerCase();
  const name = title.trim().toLowerCase();
  if (!typed || !name.startsWith(typed)) return 0;
  return name === typed ? 2000 : 1000;
}
